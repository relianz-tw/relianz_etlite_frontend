'use client';

import { StepPageHeader } from '@/components/initialization/StepPageHeader';
import Button from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { useBankAccounts } from '@/features/settings/useBankAccounts';
import { useInitialization } from '../state/InitializationContext';
import { ConfirmStep } from './components/ConfirmStep';
import { StageProgress } from './components/StageProgress';
import { ReviewStep } from './components/ReviewStep';
import { UploadStep } from './components/UploadStep';
import type { JournalImportDraft } from './types';
import { useJournalImport, type ImportStage } from './useJournalImport';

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
    description: '以下僅列出需要您處理的項目，其餘不需逐筆檢查。這裡的選擇在確認匯入前都不會寫入帳簿。',
  },
  {
    id: 'confirm',
    label: '確認匯入',
    title: '確認匯入內容',
    description: '以下為系統分類後的結果，可展開檢視明細，確認無誤後即可匯入。',
  },
];

/** 子步驟指示：只顯示目前在三步中的哪一步，不提供點選跳轉（每步都依賴上一步的結果） */
function StageIndicator({ current }: { current: number }) {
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
              {stage.label}
            </span>
            {index < STAGES.length - 1 && <span aria-hidden='true' className='h-px w-8 bg-neutral-blue-gray/40' />}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 開帳精靈「日記帳匯入」（可整步跳過）。
 * 三步：上傳與辨識 → 檢查結果 → 確認匯入；目前資料全為假資料（見 mockData.ts），後端匯入 API 上線後再串接。
 */
export function JournalImportPage() {
  const { state, dispatch } = useInitialization();
  // 開帳基準日在「營運狀況」步驟必填，走到這一步一定有值
  const baseDate = state.openingBalance.baseDate;
  const { accounts: bankAccounts } = useBankAccounts();
  const save = useCallback((patch: Partial<JournalImportDraft>) => dispatch({ type: 'SET_JOURNAL_IMPORT', payload: patch }), [dispatch]);
  const controller = useJournalImport({ baseDate, openDate: state.company.openDate, bankAccounts, saved: state.journalImport, save });
  const { stage, setStage, parseStatus, parsed, columnsResolved, inPeriodCount, unresolvedIssues, pendingQuestions, unmappedBankCount, importStatus, confirmImport } = controller;

  // 子步驟切換時捲回頂部（外層的 initialization-client 只在精靈步驟變動時處理）
  useEffect(() => {
    const scroller = document.getElementById('initialization-scroll');
    if (scroller) scroller.scrollTop = 0;
  }, [stage]);

  const stageIndex = STAGES.findIndex(s => s.id === stage);
  const current = STAGES[stageIndex];
  const importing = importStatus === 'busy';

  const goPrev = () => {
    if (stage === 'upload') dispatch({ type: 'PREV_STEP' });
    else setStage(stage === 'confirm' ? 'review' : 'upload');
  };

  const goNext = () => {
    if (stage === 'upload') setStage('review');
    else if (stage === 'review') setStage('confirm');
    else void confirmImport().then(() => dispatch({ type: 'NEXT_STEP' }));
  };

  // 各步驟停用「下一步」的原因，同時當成提示文字
  const blockedHint = (): string | undefined => {
    if (stage === 'upload') {
      if (parseStatus === 'busy') return '辨識中，請稍候';
      if (!parsed) return '請先上傳日記帳檔案，沒有日記帳可按右上角「跳過此步驟」';
      if (!columnsResolved) return '請先指定上方標示的欄位用途';
      if (inPeriodCount === 0) return '檔案內沒有開帳基準日之後的資料，沒有可匯入的內容';
    }
    if (stage === 'review') {
      const todo = (unresolvedIssues.length > 0 ? 1 : 0) + (pendingQuestions.length > 0 ? 1 : 0) + (unmappedBankCount > 0 ? 1 : 0);
      if (todo > 0) return `尚有 ${todo} 項待處理`;
    }
    return undefined;
  };
  const hint = blockedHint();

  return (
    <>
      <StepPageHeader
        kicker='日記帳匯入'
        title={current.title}
        badges={['客戶填寫', '可跳過']}
        titleAction={
          <Button variant='ghost' size='sm' onClick={() => dispatch({ type: 'NEXT_STEP' })} disabled={importing}>
            跳過此步驟
          </Button>
        }
        nav={{
          onPrev: importing ? undefined : goPrev,
          onNext: goNext,
          nextLabel: stage === 'confirm' ? (importing ? '匯入中…' : '確認匯入') : stage === 'upload' ? '下一步：檢查結果' : '下一步：確認匯入',
          nextDisabled: Boolean(hint) || importing,
          hint,
        }}
      >
        <p className='text-sm leading-relaxed text-neutral-mid'>{current.description}</p>
        <StageIndicator current={stageIndex} />
      </StepPageHeader>

      {controller.progress && <StageProgress title={importing ? '正在匯入帳簿' : '正在辨識檔案'} progress={controller.progress} />}
      {stage === 'upload' && <UploadStep controller={controller} baseDate={baseDate} openYear={state.openYear} />}
      {stage === 'review' && <ReviewStep controller={controller} bankAccounts={bankAccounts} onAddBankAccount={() => dispatch({ type: 'PREV_STEP' })} />}
      {stage === 'confirm' && <ConfirmStep controller={controller} />}
    </>
  );
}
