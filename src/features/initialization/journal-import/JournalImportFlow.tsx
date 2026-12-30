'use client';

import { cn } from '@/lib/utils';
import { Check, TriangleAlert } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ConfirmStep } from './components/ConfirmStep';
import { ReviewStep } from './components/ReviewStep';
import { StageProgress } from './components/StageProgress';
import { UploadStep } from './components/UploadStep';
import { WORKING_TITLES, type ImportStage, type JournalImportController } from './useJournalImport';

const STAGES: { id: ImportStage; label: string; title: string; description: string }[] = [
  {
    id: 'upload',
    label: '上傳與辨識',
    title: '匯入歷年日記帳',
    description: '若已有會計師事務所提供的歷年日記帳，可直接上傳，免逐筆重新輸入。系統會自動辨識內容並分類，您只需確認少數項目。沒有日記帳可跳過此步驟。',
  },
  {
    id: 'review',
    label: '檢查結果',
    title: '檢查匯入結果',
    description: '以下僅列出需要您處理的項目，其餘不需逐筆檢查。這裡的選擇在確認前都不會寫入帳簿。',
  },
  {
    id: 'confirm',
    label: '確認匯入',
    title: '確認匯入內容',
    description: '以下為系統分類後的結果，可展開檢視明細，確認無誤後即可匯入。',
  },
];

/** 開帳精靈的第三步只預覽，等確認開帳才寫入 */
const DEFERRED_CONFIRM = { label: '匯入預覽', title: '預覽匯入內容', description: '以下為系統分類後的結果，可展開檢視明細。傳票會在下一個步驟「確認開帳」後才寫入帳簿。' };

/** 子步驟指示：只顯示目前在三步中的哪一步，不提供點選跳轉（每步都依賴上一步的結果） */
export function StageIndicator({ current, deferred = false }: { current: number; deferred?: boolean }) {
  return (
    <ol className='flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-surface-off-white px-4 py-3 text-[13px]'>
      {STAGES.map((stage, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={stage.id} className='flex items-center gap-3'>
            <span className={cn('flex items-center gap-2', active ? 'font-semibold text-brand-blue' : done ? 'text-neutral-dark' : 'text-neutral-mid')}>
              <span
                aria-hidden='true'
                className={cn(
                  'flex h-[22px] w-[22px] items-center justify-center rounded-full border text-xs',
                  active && 'border-brand-blue bg-brand-blue text-white',
                  done && 'border-semantic-success-muted bg-semantic-success-muted text-semantic-success-dark',
                  !active && !done && 'border-neutral-blue-gray/60',
                )}
              >
                {done ? <Check size={12} /> : index + 1}
              </span>
              {deferred && stage.id === 'confirm' ? DEFERRED_CONFIRM.label : stage.label}
            </span>
            {index < STAGES.length - 1 && <span aria-hidden='true' className='h-px w-8 bg-neutral-blue-gray/40' />}
          </li>
        );
      })}
    </ol>
  );
}

interface ImportNavigationOptions {
  /** 在第一步按「上一頁」 */
  onExit: () => void;
  /** 全部匯入成功 */
  onDone: () => void;
  /** 還沒上傳檔案時的提示 */
  uploadHint: string;
}

/** 三步流程的標題、上一頁／下一步與停用原因；開帳精靈和日記帳頁共用，各自決定外殼 */
export function useImportNavigation(controller: JournalImportController, { onExit, onDone, uploadHint }: ImportNavigationOptions) {
  const { stage, setStage, restoring, parseStatus, columns, columnsResolved, issues, importableCount, unmappedSubjectCount, importStatus, working, analyze, confirmImport } = controller;
  const stageIndex = STAGES.findIndex(s => s.id === stage);
  // 上傳、分析、匯入進行中：不能離開這一步，也不能再按下一步
  const busy = working !== null || restoring;
  const frozen = controller.batch?.frozen ?? false;

  const goPrev = () => {
    if (stage === 'upload') onExit();
    else setStage(stage === 'confirm' ? 'review' : 'upload');
  };

  const goNext = () => {
    if (stage === 'upload') void analyze().then(ok => ok && setStage('review'));
    else if (stage === 'review') setStage('confirm');
    else if (controller.deferred) onDone();
    else void confirmImport().then(ok => ok && onDone());
  };

  // 各步驟停用「下一步」的原因，同時當成提示文字
  const blockedHint = (): string | undefined => {
    if (restoring) return '讀取上次的進度中，請稍候';
    if (stage === 'upload') {
      if (parseStatus === 'busy' || working !== null) return '處理中，請稍候';
      if (columns.length === 0) return uploadHint;
      if (!columnsResolved) return '請先完成欄位對應：每個系統欄位都要對應，且同一個檔案欄位不能對應到兩處';
      return undefined;
    }
    if (controller.batch?.status === 'IMPORTED') return undefined;
    if (importableCount === 0) return '檔案內沒有開帳基準日之後的資料，沒有可匯入的內容';
    if (issues.error) return '讀取待處理的傳票失敗，請重新整理頁面再試';
    if (issues.loading || !issues.loaded) return '檢查傳票中，請稍候';
    // 已寫入一部分、待接續的批次只剩重複能處理，其他項目不能改，不拿來擋
    if (frozen) return issues.duplicateCount > 0 ? '尚有 1 項待處理：重複傳票需決定' : undefined;
    const todo = [
      issues.duplicateCount > 0 && '重複傳票需決定',
      issues.toFix.length > 0 && '問題傳票需補齊',
      unmappedSubjectCount > 0 && '科目需對應',
    ].filter(Boolean);
    return todo.length > 0 ? `尚有 ${todo.length} 項待處理：${todo.join('、')}` : undefined;
  };
  const hint = blockedHint();

  return {
    stageIndex,
    current: controller.deferred && stage === 'confirm' ? { ...STAGES[stageIndex], ...DEFERRED_CONFIRM } : STAGES[stageIndex],
    busy,
    nav: {
      // 已寫入一部分就不能換檔或改欄位對應，不給回第一步
      onPrev: busy || (frozen && stage === 'review') ? undefined : goPrev,
      onNext: goNext,
      nextLabel: stage === 'upload' ? '下一步：檢查結果' : stage === 'review' ? `下一步：${controller.confirmStageLabel}` : controller.deferred ? '下一頁' : importStatus === 'busy' ? '匯入中…' : '確認匯入',
      nextDisabled: Boolean(hint) || busy,
      hint,
    },
  };
}

interface ImportStageContentProps {
  controller: JournalImportController;
  onAddBankAccount: () => void;
  addBankAccountHint: string;
  /** 目前的開帳基準日（YYYY-MM-DD）；空字串表示還沒設定，undefined 表示讀不到、不顯示 */
  openingDate?: string;
}

/** 目前這一步的內容，含錯誤訊息與處理進度 */
export function ImportStageContent({ controller, onAddBankAccount, addBankAccountHint, openingDate }: ImportStageContentProps) {
  const { stage, summary, error, working, progress } = controller;

  // 按鈕在頁面底部、錯誤框在上方，出錯時捲過去讓使用者看得到
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  return (
    <>
      {error && (
        <div ref={errorRef} role='alert' className='flex items-start gap-2 rounded-md border border-semantic-error/40 bg-semantic-error/10 p-3 text-semantic-error'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span className='text-[13px] leading-relaxed'>{error}</span>
        </div>
      )}
      {progress && working && <StageProgress open title={WORKING_TITLES[working]} progress={progress} />}
      {stage === 'upload' && <UploadStep controller={controller} openingDate={openingDate} />}
      {stage === 'review' && summary && <ReviewStep controller={controller} onAddBankAccount={onAddBankAccount} addBankAccountHint={addBankAccountHint} />}
      {stage === 'confirm' && summary && <ConfirmStep controller={controller} />}
    </>
  );
}
