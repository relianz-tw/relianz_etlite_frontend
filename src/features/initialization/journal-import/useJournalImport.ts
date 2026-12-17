'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankAccountRecord } from '@/features/settings/data';
import { analyzeVoucher } from './analyze';
import { matchBankAccount } from './checks';
import { buildMockImport } from './mockData';
import { IMPORT_STAGES, PARSE_STAGES, runMockProgress, type ProgressState } from './progress';
import { PENDING_OPTION_ID, type AnalyzedVoucher, type ColumnRole, type JournalImportDraft, type VoucherFix, type VoucherKind } from './types';

export type ImportStage = 'upload' | 'review' | 'confirm';
export type AsyncStatus = 'idle' | 'busy' | 'done' | 'error';

/** 篩掉開帳基準日以前的傳票：那段期間已包含在期初餘額裡，再匯入會重複計算；缺日期的先留著，讓它顯示成問題 */
function isInPeriod(voucher: AnalyzedVoucher, baseDate: string): boolean {
  return voucher.date === '' || voucher.date >= baseDate;
}

/** 缺漏比例超過這個值就建議使用者重新取得檔案，而不是逐張略過 */
const HIGH_ISSUE_RATE = 0.1;

/**
 * 日記帳匯入的流程狀態與衍生數字。
 * TODO: 目前資料全由 mockData 產生，後端匯入 API 上線後，辨識／確認匯入改打 API，
 * 且各項合計與問題清單改用後端回傳（前端不自行加總），這裡只保留畫面互動狀態。
 */
interface UseJournalImportOptions {
  /** 開帳基準日（YYYY-MM-DD），營運狀況步驟必填 */
  baseDate: string;
  /** 公司設立日（YYYY-MM-DD），沒填為空字串 */
  openDate: string;
  /** 上一步建立的銀行帳戶，用來對應原檔的銀行存款科目 */
  bankAccounts: BankAccountRecord[];
  /** 草稿裡已存的進度（來自精靈 state，換裝置、重新整理都在） */
  saved: JournalImportDraft;
  /** 進度有變動就寫回精靈 state，由精靈的自動儲存送進草稿 API */
  save: (patch: Partial<JournalImportDraft>) => void;
}

export function useJournalImport({ baseDate, openDate, bankAccounts, saved, save }: UseJournalImportOptions) {
  // 使用者的選擇都直接存在草稿裡：columnChoices（欄位用途，key 為原檔表頭）、answers（科目問題，key 為科目代號）、
  // bankChoices（手動選的銀行帳戶，key 為原檔銀行存款科目代號；沒選過的用自動比對）
  const { stage, file, columnChoices, answers, bankChoices, fixes } = saved;
  const skipped = useMemo(() => new Set(saved.skipped), [saved.skipped]);
  const [uploading, setUploading] = useState(false);
  const parseStatus: AsyncStatus = uploading ? 'busy' : file ? 'done' : 'idle';
  // mock 階段傳票由檔名與大小重建；正式版改成用批次 id 向後端取
  const parsed = useMemo(() => (file ? buildMockImport(file.name, file.size) : null), [file]);
  /** 辨識或匯入進行中的階段進度；null 表示沒有在跑 */
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const cancelProgress = useRef<() => void>();
  useEffect(() => () => cancelProgress.current?.(), []);
  const setStage = useCallback((next: ImportStage) => save({ stage: next }), [save]);
  const [importStatus, setImportStatus] = useState<AsyncStatus>('idle');

  const analyzed = useMemo<AnalyzedVoucher[]>(
    () =>
      (parsed?.vouchers ?? []).map(v => {
        const id = `${v.voucherNo}|${v.date}`;
        return { ...analyzeVoucher({ ...v, ...fixes[id] }, openDate), id };
      }),
    [parsed, openDate, fixes],
  );
  const inPeriod = useMemo(() => analyzed.filter(v => isInPeriod(v, baseDate)), [analyzed, baseDate]);
  const outOfPeriodCount = analyzed.length - inPeriod.length;

  const unsureColumns = useMemo(() => (parsed ? parsed.columns.filter(c => c.role === null) : []), [parsed]);
  const columnsResolved = unsureColumns.every(c => columnChoices[c.header]);

  const issues = useMemo(() => inPeriod.filter(v => v.issue), [inPeriod]);
  const unresolvedIssues = useMemo(() => issues.filter(v => !skipped.has(v.id)), [issues, skipped]);
  const importable = useMemo(() => inPeriod.filter(v => !v.issue), [inPeriod]);

  const pendingQuestions = useMemo(() => (parsed ? parsed.questions.filter(q => !answers[q.subjectCode]) : []), [parsed, answers]);

  /** 原檔每個銀行存款科目要歸到哪個銀行帳戶：先看使用者選的，再看自動比對；auto 表示是系統比對出來且使用者沒改過 */
  const bankRows = useMemo(
    () =>
      (parsed?.bankSubjects ?? []).map(subject => {
        const chosenId = bankChoices[subject.code];
        const auto = chosenId === undefined ? matchBankAccount(subject.name, bankAccounts) : null;
        const account = chosenId !== undefined ? (bankAccounts.find(a => a.id === chosenId) ?? null) : auto;
        return { subject, account, auto: auto !== null };
      }),
    [parsed, bankChoices, bankAccounts],
  );
  const unmappedBankCount = bankRows.filter(row => !row.account).length;

  const countByKind = useMemo(() => {
    const counts: Record<VoucherKind, number> = { sales: 0, purchase: 0, bank: 0, other: 0 };
    importable.forEach(v => {
      counts[v.kind] += 1;
    });
    return counts;
  }, [importable]);

  const uploadFile = useCallback(
    (picked: File) => {
      setUploading(true);
      setImportStatus('idle');
      // 換檔就清掉舊檔的所有選擇
      save({ file: null, stage: 'upload', columnChoices: {}, skipped: [], fixes: {}, answers: {}, bankChoices: {} });
      cancelProgress.current = runMockProgress(PARSE_STAGES, setProgress, () => {
        save({ file: { name: picked.name, size: picked.size } });
        setUploading(false);
        setProgress(null);
      });
    },
    [save],
  );

  const removeFile = useCallback(() => {
    save({ file: null, stage: 'upload', columnChoices: {}, skipped: [], fixes: {}, answers: {}, bankChoices: {} });
  }, [save]);

  const chooseBankAccount = useCallback((subjectCode: string, accountId: string) => save({ bankChoices: { ...bankChoices, [subjectCode]: accountId } }), [save, bankChoices]);

  const chooseColumn = useCallback((header: string, role: ColumnRole) => save({ columnChoices: { ...columnChoices, [header]: role } }), [save, columnChoices]);

  const skipVoucher = useCallback((id: string) => save({ skipped: [...saved.skipped, id] }), [save, saved.skipped]);
  const skipAllIssues = useCallback(() => save({ skipped: issues.map(v => v.id) }), [save, issues]);
  const fixVoucher = useCallback((id: string, fix: VoucherFix) => save({ fixes: { ...fixes, [id]: fix } }), [save, fixes]);
  const restoreFixed = useCallback(() => save({ fixes: {} }), [save]);
  const restoreSkipped = useCallback(() => save({ skipped: [] }), [save]);

  const answerQuestion = useCallback((subjectCode: string, optionId: string) => save({ answers: { ...answers, [subjectCode]: optionId } }), [save, answers]);
  /** 全部採用系統建議：沒有建議的題目歸入待分類，不卡住 */
  const acceptAllSuggestions = useCallback(() => {
    if (!parsed) return;
    const next = { ...answers };
    parsed.questions.forEach(q => {
      if (!next[q.subjectCode]) next[q.subjectCode] = q.options.find(o => o.suggested)?.id ?? PENDING_OPTION_ID;
    });
    save({ answers: next });
  }, [parsed, answers, save]);

  /** 回傳 Promise，完成後由呼叫端決定要不要前往下一個精靈步驟 */
  const confirmImport = useCallback(() => {
    setImportStatus('busy');
    return new Promise<void>(resolve => {
      cancelProgress.current = runMockProgress(IMPORT_STAGES, setProgress, () => {
        setImportStatus('done');
        setProgress(null);
        resolve();
      });
    });
  }, []);

  return {
    stage,
    setStage,
    parseStatus,
    parsed,
    uploadFile,
    removeFile,
    unsureColumns,
    columnChoices,
    columnsResolved,
    chooseColumn,
    inPeriodCount: inPeriod.length,
    outOfPeriodCount,
    issues,
    unresolvedIssues,
    skipped,
    skipVoucher,
    skipAllIssues,
    restoreSkipped,
    fixVoucher,
    restoreFixed,
    fixedCount: Object.keys(fixes).length,
    baseDate,
    openDate,
    highIssueRate: inPeriod.length > 0 && issues.length / inPeriod.length > HIGH_ISSUE_RATE,
    importable,
    countByKind,
    bankRows,
    unmappedBankCount,
    chooseBankAccount,
    answers,
    pendingQuestions,
    answerQuestion,
    acceptAllSuggestions,
    importStatus,
    progress,
    confirmImport,
  };
}

export type JournalImportController = ReturnType<typeof useJournalImport>;
