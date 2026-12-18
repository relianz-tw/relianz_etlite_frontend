'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SubjectOption } from '@/components/ui/SubjectSelect';
import { analyzeVoucher } from './analyze';
import { findMappingProblems, resolveFieldMapping } from './checks';
import { buildMockImport } from './mockData';
import { IMPORT_STAGES, PARSE_STAGES, runMockProgress, type ProgressState } from './progress';
import type { AnalyzedVoucher, JournalImportDraft, SystemField, VoucherFix, VoucherKind } from './types';

export type ImportStage = 'upload' | 'review' | 'confirm';
export type AsyncStatus = 'idle' | 'busy' | 'done' | 'error';

/** 篩掉開帳基準日以前的傳票：那段期間已包含在期初餘額裡，再匯入會重複計算；缺日期的先留著，讓它顯示成問題 */
function isInPeriod(voucher: AnalyzedVoucher, baseDate: string): boolean {
  return voucher.date === '' || voucher.date >= baseDate;
}

/** 缺漏比例超過這個值就建議使用者重新取得檔案，而不是逐張補資料 */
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
  /** 草稿裡已存的進度（來自精靈 state，換裝置、重新整理都在） */
  saved: JournalImportDraft;
  /** 進度有變動就寫回精靈 state，由精靈的自動儲存送進草稿 API */
  save: (patch: Partial<JournalImportDraft>) => void;
}

export function useJournalImport({ baseDate, openDate, saved, save }: UseJournalImportOptions) {
  // 使用者的選擇都直接存在草稿裡：fieldMapping（欄位對應）、subjectChoices（手動選的科目，key 為原檔科目代號），
  // 沒改過的部分一律用系統辨識／推薦的結果
  const { stage, file, fieldMapping, subjectChoices, fixes } = saved;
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

  /** 實際生效的欄位對應（系統欄位 → 檔案表頭）：使用者改過的優先，沒改的用系統辨識 */
  const mapping = useMemo(() => resolveFieldMapping(parsed?.columns ?? [], fieldMapping), [parsed, fieldMapping]);
  const mappingProblems = useMemo(() => findMappingProblems(mapping), [mapping]);
  const columnsResolved = mappingProblems.missing.length === 0 && mappingProblems.duplicated.size === 0;

  // 有問題的傳票不能略過，必須逐張補齊後才算處理完
  const issues = useMemo(() => inPeriod.filter(v => v.issue), [inPeriod]);
  const importable = useMemo(() => inPeriod.filter(v => !v.issue), [inPeriod]);

  /** 原檔每個科目要對應到哪個系統科目：先看使用者選的，再看系統推薦；picked 表示使用者手動選過（沒選過且有推薦時畫面標示為系統帶入） */
  const subjectRows = useMemo(
    () =>
      (parsed?.subjects ?? []).map(subject => {
        const chosen = subjectChoices[subject.code];
        return { subject, value: chosen ?? subject.suggestion, picked: chosen !== undefined };
      }),
    [parsed, subjectChoices],
  );
  const unmappedSubjectCount = subjectRows.filter(row => !row.value).length;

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
      save({ file: null, stage: 'upload', fieldMapping: {}, fixes: {}, subjectChoices: {} });
      cancelProgress.current = runMockProgress(PARSE_STAGES, setProgress, () => {
        save({ file: { name: picked.name, size: picked.size } });
        setUploading(false);
        setProgress(null);
      });
    },
    [save],
  );

  const removeFile = useCallback(() => {
    save({ file: null, stage: 'upload', fieldMapping: {}, fixes: {}, subjectChoices: {} });
  }, [save]);

  /** 指定系統欄位對應到哪個檔案欄位（空字串 = 不對應） */
  const chooseField = useCallback((field: SystemField, header: string) => save({ fieldMapping: { ...fieldMapping, [field]: header } }), [save, fieldMapping]);

  const fixVoucher = useCallback((id: string, fix: VoucherFix) => save({ fixes: { ...fixes, [id]: fix } }), [save, fixes]);
  const restoreFixed = useCallback(() => save({ fixes: {} }), [save]);

  const chooseSubject = useCallback((fileCode: string, subject: SubjectOption) => save({ subjectChoices: { ...subjectChoices, [fileCode]: subject } }), [save, subjectChoices]);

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
    fieldMapping,
    mapping,
    mappingProblems,
    columnsResolved,
    chooseField,
    inPeriodCount: inPeriod.length,
    outOfPeriodCount,
    issues,
    fixVoucher,
    restoreFixed,
    fixedCount: Object.keys(fixes).length,
    baseDate,
    openDate,
    highIssueRate: inPeriod.length > 0 && issues.length / inPeriod.length > HIGH_ISSUE_RATE,
    importable,
    countByKind,
    subjectRows,
    unmappedSubjectCount,
    chooseSubject,
    importStatus,
    progress,
    confirmImport,
  };
}

export type JournalImportController = ReturnType<typeof useJournalImport>;
