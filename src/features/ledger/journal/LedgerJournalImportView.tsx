'use client';

import { getBasicSetting } from '@/api/basicSettings';
import Button, { buttonClassName } from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import { ImportStageContent, StageIndicator, useImportNavigation } from '@/features/initialization/journal-import/JournalImportFlow';
import { EMPTY_JOURNAL_IMPORT_DRAFT, type JournalImportDraft } from '@/features/initialization/journal-import/types';
import { useJournalImport } from '@/features/initialization/journal-import/useJournalImport';
import BankAccountCreateDialog from '@/features/settings/components/BankAccountCreateDialog';
import { normalizeDateToIso } from '@/lib/utils';
import { ChevronLeft, ChevronRight, CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { resumeImportProgress, saveImportProgress } from './importProgress';

const JOURNAL_PATH = '/ledger/journal';
/** 第一步的共用文案是給開帳精靈的（可跳過），日記帳頁用自己的 */
const UPLOAD_HEADING = { title: '匯入日記帳', description: '上傳日記帳檔案，系統會自動辨識內容並分類。如果有傳票和帳簿重複，會在下一步請您確認。' };

/** 日記帳匯入頁：流程與開帳精靈共用（見 JournalImportFlow），這裡只管帳簿頁外殼與進度儲存 */
export default function LedgerJournalImportView() {
  // 掛載後才查得到進度；查到之前不掛流程，避免先閃出第一步
  const [saved, setSaved] = useState<JournalImportDraft | null>(null);
  useEffect(() => {
    let cancelled = false;
    resumeImportProgress().then(progress => {
      if (!cancelled) setSaved(progress);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback((patch: Partial<JournalImportDraft>) => setSaved(prev => ({ ...(prev ?? EMPTY_JOURNAL_IMPORT_DRAFT), ...patch })), []);
  useEffect(() => {
    if (saved) saveImportProgress(saved);
  }, [saved]);

  return (
    <div className='min-h-screen bg-surface-off-white'>
      <div className='mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pt-4 nav:px-7 nav:pt-7'>{saved ? <ImportFlow saved={saved} save={save} /> : <p role='status' className='text-sm text-neutral-mid'>載入中…</p>}</div>
    </div>
  );
}

function ImportFlow({ saved, save }: { saved: JournalImportDraft; save: (patch: Partial<JournalImportDraft>) => void }) {
  const router = useRouter();
  const controller = useJournalImport({ saved, save });
  const { batch, importResult } = controller;
  const [addingBankAccount, setAddingBankAccount] = useState(false);
  const [openingDate, setOpeningDate] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    // 只用來顯示，讀不到就不顯示，不擋匯入
    getBasicSetting()
      .then(({ openingDate: value }) => {
        if (!cancelled) setOpeningDate(value ? normalizeDateToIso(value) : '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const { stageIndex, current, nav } = useImportNavigation(controller, {
    onExit: () => router.push(JOURNAL_PATH),
    onDone: () => window.scrollTo({ top: 0 }),
    uploadHint: '請先上傳日記帳檔案',
  });

  const heading = controller.stage === 'upload' ? UPLOAD_HEADING : current;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stageIndex]);

  // 匯完就清掉進度，下次進來從頭開始；離開期間在背景匯完的，回來也會走到這裡
  const imported = batch?.status === 'IMPORTED';
  useEffect(() => {
    if (imported) saveImportProgress(EMPTY_JOURNAL_IMPORT_DRAFT);
  }, [imported]);

  if (imported) {
    return (
      <SectionCard className='items-center py-12 text-center'>
        <CircleCheck size={40} className='text-semantic-success' aria-hidden='true' />
        <h1 className='text-xl font-bold text-neutral-dark'>日記帳匯入完成</h1>
        {importResult && (
          <p className='text-sm text-neutral-dark'>
            已匯入 {importResult.posted.toLocaleString()} 張傳票
            {importResult.skipped > 0 && `，${importResult.skipped.toLocaleString()} 張依您的選擇沒有匯入`}
          </p>
        )}
        <Link href={JOURNAL_PATH} className={buttonClassName('primary')}>
          查看日記帳
        </Link>
      </SectionCard>
    );
  }

  return (
    <>
      <SectionCard className='gap-4 nav:p-6'>
        <div className='flex flex-col gap-1.5'>
          <span className='text-xs font-semibold text-brand-blue'>日記帳匯入</span>
          <h1 className='text-xl font-bold text-neutral-dark nav:text-2xl'>{heading.title}</h1>
        </div>
        <p className='text-sm leading-relaxed text-neutral-mid'>{heading.description}</p>
        <StageIndicator current={stageIndex} />
      </SectionCard>

      <ImportStageContent
        controller={controller}
        openingDate={openingDate}
        onAddBankAccount={() => setAddingBankAccount(true)}
        addBankAccountHint='新增後，就能在銀行存款底下選到這個帳戶。'
      />
      {addingBankAccount && (
        <BankAccountCreateDialog
          onClose={() => setAddingBankAccount(false)}
          onCreated={() => {
            setAddingBankAccount(false);
            void controller.refreshSubjects();
          }}
        />
      )}

      {/* 操作列貼在畫面底部，檢查清單很長時不用捲到底才按得到 */}
      <div className='sticky bottom-0 z-30 -mx-4 mt-auto flex flex-col gap-2 border-t border-neutral-blue-gray/30 bg-white px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 nav:-mx-7 nav:flex-row nav:items-center nav:justify-end nav:gap-4 nav:px-7'>
        {nav.hint && <p className='text-xs text-semantic-error nav:text-right'>{nav.hint}</p>}
        <div className='flex gap-3'>
          {nav.onPrev && (
            <Button variant='ghost' icon={ChevronLeft} onClick={nav.onPrev}>
              上一頁
            </Button>
          )}
          <Button icon={ChevronRight} iconPosition='right' onClick={nav.onNext} disabled={nav.nextDisabled} className='flex-1 nav:flex-none'>
            {nav.nextLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
