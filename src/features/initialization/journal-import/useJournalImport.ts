'use client';

import {
  acknowledgeSimilar as acknowledgeSimilarApi,
  analyzeBatch,
  chooseSubject as chooseSubjectApi,
  chooseSubjects as chooseSubjectsApi,
  confirmBatch,
  detectColumns,
  DUPLICATE_BATCH_MAX,
  fixVoucher as fixVoucherApi,
  getBatch,
  getColumns,
  getJob,
  getSummary,
  JOURNAL_BATCH_EXISTS_CODE,
  JOURNAL_CONFLICT_CODE,
  JOURNAL_DUPLICATE_CODES,
  JOURNAL_NOT_FOUND_CODE,
  JOURNAL_OVERWRITE_STALE_CODE,
  JOURNAL_WRONG_STATUS_CODE,
  recognizeSubjects,
  resolveDuplicateVouchers,
  restoreAllVouchers,
  restoreVoucher as restoreVoucherApi,
  retryConfirm as retryConfirmApi,
  saveMapping,
  setDuplicateAction as setDuplicateActionApi,
  supersedeBatch,
  uploadJournalFile,
  type JournalBatch,
  type JournalColumn,
  type JournalFieldSchema,
  type JournalJob,
  type JournalMapping,
  type JournalSummary,
  type SubjectChoice,
  type VoucherFixBody,
  type JobKind,
  type DuplicateAction,
  type DuplicateResolution,
  type OpenBatchRef,
} from '@/api/journalImport';
import { initialProgress, watchJob, type JobProgress } from '@/api/journalImportEvents';
import { ApiError, getFriendlyErrorMessage } from '@/lib/errors';
import { formatYyyymmddRoc } from '@/lib/utils';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultFieldGroups, detectedMapping, EMPTY_FIELD_SCHEMA, findMappingProblems, toDuplicateWording, type FieldMappingState, orderAmountStyles } from './checks';
import type { JournalImportDraft } from './types';
import { fetchAllVouchers, useIssueVouchers } from './useIssueVouchers';

export type ImportStage = 'upload' | 'review' | 'confirm';
export type AsyncStatus = 'idle' | 'busy' | 'done' | 'error';

/** 處理中的工作種類，決定進度卡片的標題 */
export type WorkingKind = 'upload' | JobKind;

export const WORKING_TITLES: Record<WorkingKind, string> = {
  upload: '正在上傳檔案',
  detect: '正在辨識欄位',
  analyze: '正在分析日記帳',
  recognize: '正在辨識會計科目',
  confirm: '正在匯入帳簿',
  retry: '正在繼續匯入',
};

/** 缺漏比例超過這個值就建議使用者重新取得檔案，而不是逐張補資料 */
const HIGH_ISSUE_RATE = 0.1;

/** 欄位對應改完後多久才送後端（避免連續切換下拉時一直送） */
const MAPPING_SAVE_DELAY_MS = 700;

const CONFLICT_MESSAGE = '資料已在其他地方更新，已重新載入最新內容，請再操作一次。';

const OPENING_DATE_CHANGED_MESSAGE = '開帳基準日已變更，請按「下一步：檢查結果」重新分析日記帳。先前補正的傳票、科目對應與重複傳票的處理都需要重新設定。';
const BATCH_RESUMED_MESSAGE = '這家公司有一份還沒匯完的日記帳，已為您接回，剛才選的檔案沒有上傳。要改用新檔案，請重新選擇一次。';
const BATCH_NOT_CLOSED_MESSAGE = '上一份日記帳已經匯完，但系統還沒結案，目前不能再上傳新的檔案，請聯絡客服協助。';

/** 確認匯入的結果張數（由後端回傳） */
export interface ImportResult {
  posted: number;
  skipped: number;
}

interface UseJournalImportOptions {
  /** 已存的進度（精靈來自草稿 state，日記帳頁來自瀏覽器） */
  saved: JournalImportDraft;
  /** 進度有變動就寫回，由呼叫端決定存在哪裡 */
  save: (patch: Partial<JournalImportDraft>) => void;
  /**
   * 開帳精靈專用，日記帳頁不傳。精靈在「確認開帳」前都還能改年度，所以這裡只準備好匯入內容，
   * 傳票等到確認開帳才寫進帳簿。
   */
  wizard?: {
    /** 目前選的開帳基準日（YYYY-MM-DD） */
    openingDate: string;
    /** 後端分析時只讀公司已存的開帳日，所以分析前先存一次 */
    saveOpening: () => Promise<void>;
  };
}

/** 已分析的批次用的是別的開帳基準日，要重新分析；已寫入一部分的不能重來，維持原樣 */
const isOpeningDateStale = (batch: JournalBatch, openingDate?: string) => Boolean(openingDate) && batch.status === 'ANALYZED' && !batch.frozen && batch.openingDate !== openingDate;

/** 後端用表頭名稱記對應，畫面用欄位 index；讀回與送出時在這裡互轉 */
function toMappingState(mapping: JournalMapping | null | undefined, columns: JournalColumn[]): FieldMappingState {
  const state: FieldMappingState = {};
  Object.entries(mapping ?? {}).forEach(([field, header]) => {
    const column = columns.find(c => c.header === header);
    if (column) state[field] = String(column.index);
  });
  return state;
}

/** 送後端的對應：只送有對應、且在後端清單內的欄位（後端不接受清單以外的 key） */
function toMappingBody(state: FieldMappingState, { fields }: JournalFieldSchema, columns: JournalColumn[]): JournalMapping {
  const body: JournalMapping = {};
  fields.forEach(({ id }) => {
    const column = columns.find(c => String(c.index) === state[id]);
    if (column) body[id] = column.header;
  });
  return body;
}

/**
 * 日記帳匯入的流程狀態。批次（原檔、傳票、對應、補正、科目選擇）都在後端，
 * 這裡只保留畫面互動狀態與後端回傳的摘要；合計與問題清單一律用後端的，前端不自行加總。
 * 所有會修改批次的操作都排進同一條佇列依序送出，避免自己打自己造成版本衝突。
 */
export function useJournalImport({ saved, save, wizard }: UseJournalImportOptions) {
  const openingDate = wizard?.openingDate;
  const saveOpeningRef = useRef(wizard?.saveOpening);
  saveOpeningRef.current = wizard?.saveOpening;
  /** 真正寫入帳簿的那顆按鈕 */
  const confirmLabel = wizard ? '確認開帳' : '確認匯入';
  const { stage, batchId: savedBatchId } = saved;
  const [batch, setBatchState] = useState<JournalBatch | null>(null);
  const batchRef = useRef<JournalBatch | null>(null);
  const [summary, setSummary] = useState<JournalSummary | null>(null);
  const [mapping, setMapping] = useState<FieldMappingState>({});
  /** 系統欄位清單與擇一規則，由後端提供 */
  const [fieldSchema, setFieldSchema] = useState<JournalFieldSchema>(EMPTY_FIELD_SCHEMA);
  /** 使用者改過、還沒送到後端的欄位對應 */
  const mappingDirty = useRef(false);
  const [restoring, setRestoring] = useState(Boolean(savedBatchId));
  const [working, setWorking] = useState<WorkingKind | null>(null);
  const [progress, setProgress] = useState<JobProgress | null>(null);
  const [error, setError] = useState('');
  /** 清單（傳票、科目）有變動就加一，讓畫面上的清單重新向後端取 */
  const [listStamp, setListStamp] = useState(0);
  const [confirmFailed, setConfirmFailed] = useState(false);
  /** 上傳被擋、改接回的原批次；剛選的檔案沒有上傳，上傳區要跟著清掉檔名 */
  const [resumedBatchId, setResumedBatchId] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const abortRef = useRef<AbortController>();
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const mappingTimer = useRef<number>();

  useEffect(() => {
    abortRef.current = new AbortController();
    const abort = abortRef.current;
    return () => {
      abort.abort();
      window.clearTimeout(mappingTimer.current);
    };
  }, []);

  const setBatch = useCallback((next: JournalBatch | null) => {
    batchRef.current = next;
    setBatchState(next);
  }, []);

  const bumpList = useCallback(() => setListStamp(n => n + 1), []);

  /** 後端寫入後回傳的新版本號，套回本地批次 */
  const applyWrite = useCallback(
    (result: { version: number; savedAt: string; status?: JournalBatch['status'] }) => {
      const current = batchRef.current;
      if (!current) return;
      setBatch({ ...current, version: result.version, savedAt: result.savedAt, status: result.status ?? current.status });
    },
    [setBatch],
  );

  /** 重新向後端取批次，同步欄位對應與摘要（衝突、任務結束後使用） */
  const reloadBatch = useCallback(
    async (id: string): Promise<JournalBatch | null> => {
      const fresh = await getBatch(id);
      setBatch(fresh);
      setSummary(fresh.status === 'ANALYZED' || fresh.status === 'IMPORTED' ? fresh.summary : null);
      let schema = EMPTY_FIELD_SCHEMA;
      if (fresh.columns?.length) {
        const { fields = [], groups, ...rest } = await getColumns(id);
        const requiredOneOf = orderAmountStyles(rest.requiredOneOf ?? []);
        if (fields.length === 0) setError('讀不到系統欄位清單，請稍後重新整理再試。');
        schema = { fields, requiredOneOf, groups: groups?.length ? groups : defaultFieldGroups(fields, requiredOneOf) };
        setFieldSchema(schema);
      }
      if (!mappingDirty.current) {
        const fromServer = toMappingState(fresh.mapping, fresh.columns ?? []);
        const hasServerMapping = Object.values(fromServer).some(Boolean);
        setMapping(hasServerMapping ? fromServer : detectedMapping(fresh.columns ?? [], schema));
      }
      bumpList();
      return fresh;
    },
    [bumpList, setBatch],
  );

  /** 修改批次的操作一律走這裡：排隊依序執行，帶最新版本號；版本衝突時重新載入並提示 */
  const mutate = useCallback(
    <R extends { version: number; savedAt: string; status?: JournalBatch['status'] }>(run: (batchId: string, version: number) => Promise<R>): Promise<R> => {
      const job = async (): Promise<R> => {
        const current = batchRef.current;
        if (!current) throw new Error('尚未上傳檔案');
        try {
          const result = await run(current.batchId, current.version);
          applyWrite(result);
          return result;
        } catch (e) {
          if (e instanceof ApiError && e.errorCode === JOURNAL_CONFLICT_CODE) {
            await reloadBatch(current.batchId).catch(() => undefined);
            throw new ApiError(e.errorCode, CONFLICT_MESSAGE, e.status, e.data);
          }
          // 批次狀態與畫面步驟對不上：重新載入並導回對應步驟，訊息沿用後端的
          if (e instanceof ApiError && e.errorCode === JOURNAL_WRONG_STATUS_CODE) {
            const fresh = await reloadBatch(current.batchId).catch(() => null);
            if (fresh?.status === 'SUPERSEDED') {
              setBatch(null);
              save({ batchId: null, stage: 'upload' });
            } else if (fresh && fresh.status !== 'ANALYZED' && fresh.status !== 'IMPORTED') {
              save({ stage: 'upload' });
            }
          }
          throw e;
        }
      };
      const next = queueRef.current.then(job, job);
      queueRef.current = next.catch(() => undefined);
      return next;
    },
    [applyWrite, reloadBatch, save, setBatch],
  );

  const refreshSummary = useCallback(async () => {
    const current = batchRef.current;
    if (!current) return;
    try {
      setSummary(await getSummary(current.batchId));
    } catch {
      // 摘要取不到時保留舊的，下一次操作會再更新
    }
  }, []);

  /** 啟動後端任務並追蹤到結束；結束後重新載入批次。失敗 throw（message 為白話中文） */
  const runJob = useCallback(
    async (job: JournalJob, kind: WorkingKind) => {
      setWorking(kind);
      setProgress(initialProgress(job.kind));
      // 任務啟動會改變批次版本，先把本地版本對齊，避免之後的寫入帶舊版本
      try {
        return await watchJob(job, { onProgress: setProgress, onPartial: bumpList, signal: abortRef.current?.signal });
      } finally {
        setWorking(null);
        setProgress(null);
        const id = batchRef.current?.batchId ?? job.batchId;
        await reloadBatch(id).catch(() => undefined);
      }
    },
    [bumpList, reloadBatch],
  );

  /** 把任務錯誤轉成畫面訊息；使用者離開頁面造成的中止不算錯誤 */
  const toMessage = (e: unknown) => (e instanceof DOMException && e.name === 'AbortError' ? '' : toDuplicateWording(getFriendlyErrorMessage(e)));

  // ─── 還原：換裝置或重新整理回來 ───────────────────────────────
  const restoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!savedBatchId || restoredFor.current === savedBatchId || batchRef.current?.batchId === savedBatchId) {
      if (!savedBatchId) setRestoring(false);
      return;
    }
    restoredFor.current = savedBatchId;
    (async () => {
      try {
        const fresh = await reloadBatch(savedBatchId);
        if (!fresh || fresh.status === 'SUPERSEDED') {
          setBatch(null);
          save({ batchId: null, stage: 'upload' });
          return;
        }
        if (fresh.activeJobId) {
          // 離開頁面時任務還在跑：接回去看進度
          const job = await getJob(fresh.activeJobId);
          if (job.status === 'QUEUED' || job.status === 'RUNNING') await runJob(job, job.kind);
        } else if (fresh.status === 'UPLOADED' && !(fresh.columns?.length)) {
          // 上傳完成但還沒辨識欄位就離開了
          const job = await detectColumns(fresh.batchId, fresh.version);
          await runJob(job, 'detect');
        }
        const latest = batchRef.current;
        if (latest && latest.status !== 'ANALYZED' && latest.status !== 'IMPORTED' && stage !== 'upload') save({ stage: 'upload' });
        // 分析完才回頭改開帳年度：舊結果不能沿用，退回第一步重新分析
        if (latest && stage !== 'upload' && isOpeningDateStale(latest, openingDate)) {
          save({ stage: 'upload' });
          setError(OPENING_DATE_CHANGED_MESSAGE);
        }
      } catch (e) {
        if (e instanceof ApiError && e.errorCode === JOURNAL_NOT_FOUND_CODE) {
          setBatch(null);
          save({ batchId: null, stage: 'upload' });
        } else {
          setError(toMessage(e));
        }
      } finally {
        setRestoring(false);
      }
    })();
    // 只在草稿帶來的 batchId 改變時還原一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedBatchId]);

  // ─── 上傳與辨識欄位 ─────────────────────────────────────────

  const resetLocal = useCallback(() => {
    window.clearTimeout(mappingTimer.current);
    mappingDirty.current = false;
    setBatch(null);
    setSummary(null);
    setMapping({});
    setFieldSchema(EMPTY_FIELD_SCHEMA);
    setConfirmFailed(false);
    bumpList();
  }, [bumpList, setBatch]);

  /** 把目前批次標成作廢（換檔／移除），原檔後端保留；失敗不擋後續動作 */
  const supersedeCurrent = useCallback(async () => {
    const current = batchRef.current;
    if (!current || current.status === 'IMPORTED') return;
    await mutate((id, version) => supersedeBatch(id, version)).catch(() => undefined);
  }, [mutate]);

  const uploadFile = useCallback(
    async (picked: File) => {
      setError('');
      setResumedBatchId(null);
      await supersedeCurrent();
      resetLocal();
      save({ batchId: null, stage: 'upload' });
      setWorking('upload');
      setProgress({ ...initialProgress('detect'), stages: ['上傳檔案'], overallPercent: 0 });
      try {
        const uploaded = await uploadJournalFile(picked, ratio => setProgress(p => (p ? { ...p, stagePercent: Math.floor(ratio * 100), overallPercent: Math.floor(ratio * 100) } : p)));
        setBatch(uploaded);
        restoredFor.current = uploaded.batchId;
        save({ batchId: uploaded.batchId, stage: 'upload' });
        const job = await detectColumns(uploaded.batchId, uploaded.version);
        await runJob(job, 'detect');
      } catch (e) {
        setWorking(null);
        setProgress(null);
        if (!(e instanceof ApiError) || e.errorCode !== JOURNAL_BATCH_EXISTS_CODE) {
          setError(toMessage(e));
          return;
        }
        const open = e.data as OpenBatchRef | undefined;
        if (!open?.batchId || open.status === 'IMPORTED') {
          setError(open?.batchId ? BATCH_NOT_CLOSED_MESSAGE : toMessage(e));
          return;
        }
        // 換裝置或清掉瀏覽器資料後進度不在本機：改存原批次編號，由上面的還原流程接回
        setError(BATCH_RESUMED_MESSAGE);
        restoredFor.current = null;
        setResumedBatchId(open.batchId);
        setRestoring(true);
        save({ batchId: open.batchId, stage: 'upload' });
      }
    },
    [resetLocal, runJob, save, setBatch, supersedeCurrent],
  );

  /** 刪除目前的檔案；失敗時顯示原因並回傳 false */
  const removeFile = useCallback(async (): Promise<boolean> => {
    setError('');
    const current = batchRef.current;
    if (current && current.status !== 'IMPORTED') {
      try {
        await mutate((id, version) => supersedeBatch(id, version));
      } catch (e) {
        setError(toMessage(e));
        return false;
      }
    }
    resetLocal();
    save({ batchId: null, stage: 'upload' });
    return true;
  }, [mutate, resetLocal, save]);

  // ─── 欄位對應 ───────────────────────────────────────────────

  const columns = batch?.columns ?? [];
  const mappingProblems = useMemo(() => findMappingProblems(mapping, fieldSchema), [mapping, fieldSchema]);
  const columnsResolved = columns.length > 0 && mappingProblems.resolved;

  /** 把目前的欄位對應送後端（必填都對應好才送，後端也會驗證）；對應變動後端會讓分析結果失效 */
  const persistMapping = useCallback(async (force = false) => {
    if (!force && !mappingDirty.current) return;
    const body = toMappingBody(mapping, fieldSchema, batchRef.current?.columns ?? []);
    try {
      await mutate((id, version) => saveMapping(id, version, body));
      mappingDirty.current = false;
      setSummary(null);
    } catch (e) {
      setError(toMessage(e));
      throw e;
    }
  }, [fieldSchema, mapping, mutate]);

  const persistRef = useRef(persistMapping);
  persistRef.current = persistMapping;

  /** 更改欄位對應；全部合規後稍等一下自動存到後端 */
  const changeMapping = useCallback(
    (update: (prev: FieldMappingState) => FieldMappingState) => {
      mappingDirty.current = true;
      setMapping(update);
      window.clearTimeout(mappingTimer.current);
      mappingTimer.current = window.setTimeout(() => {
        if (findMappingProblems(mappingStateRef.current, fieldSchemaRef.current).resolved) persistRef.current().catch(() => undefined);
      }, MAPPING_SAVE_DELAY_MS);
    },
    [],
  );
  const mappingStateRef = useRef(mapping);
  mappingStateRef.current = mapping;
  const fieldSchemaRef = useRef(fieldSchema);
  fieldSchemaRef.current = fieldSchema;

  /**
   * 「下一步：檢查結果」：每次啟動分析前一定先送欄位對應（使用者沒改、只用系統辨識結果時，後端也還沒存過）；
   * 已分析過且沒改對應、開帳基準日也沒變就直接前進。回傳是否成功
   */
  const analyzing = useRef(false);
  const analyze = useCallback(async (): Promise<boolean> => {
    // 存開帳日與欄位對應時畫面還沒進入處理中，避免連按送兩次
    if (analyzing.current) return false;
    analyzing.current = true;
    setError('');
    window.clearTimeout(mappingTimer.current);
    try {
      const before = batchRef.current;
      if (saveOpeningRef.current && before && before.status !== 'IMPORTED' && !before.frozen) {
        try {
          await saveOpeningRef.current();
        } catch (e) {
          setError(`開帳基準日儲存失敗，尚未開始分析。${getFriendlyErrorMessage(e, '請稍後再試')}`);
          return false;
        }
      }
      if (before?.status !== 'ANALYZED' || mappingDirty.current || isOpeningDateStale(before, openingDate)) {
        await persistMapping(true);
        const current = batchRef.current;
        if (!current) return false;
        const job = await analyzeBatch(current.batchId, current.version);
        await runJob(job, 'analyze');
      }
      const latest = batchRef.current;
      if (latest?.status !== 'ANALYZED') return false;
      await refreshSummary();
      return true;
    } catch (e) {
      setError(toMessage(e));
      return false;
    } finally {
      analyzing.current = false;
    }
  }, [openingDate, persistMapping, refreshSummary, runJob]);

  // ─── 傳票補正 ───────────────────────────────────────────────

  /** 儲存補正；成功回傳 null，失敗回傳訊息（彈窗內顯示） */
  const fixVoucher = useCallback(
    async (voucherKey: string, body: VoucherFixBody): Promise<string | null> => {
      try {
        await mutate((id, version) => fixVoucherApi(id, voucherKey, version, body));
        bumpList();
        await refreshSummary();
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate, refreshSummary],
  );

  const restoreVoucher = useCallback(
    async (voucherKey: string): Promise<string | null> => {
      try {
        await mutate((id, version) => restoreVoucherApi(id, voucherKey, version));
        bumpList();
        await refreshSummary();
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate, refreshSummary],
  );

  const restoreAllFixed = useCallback(async (): Promise<string | null> => {
    try {
      await mutate((id, version) => restoreAllVouchers(id, version));
      bumpList();
      await refreshSummary();
      return null;
    } catch (e) {
      return toMessage(e);
    }
  }, [bumpList, mutate, refreshSummary]);

  // ─── 重複傳票 ───────────────────────────────────────────────

  /** 不匯入、覆寫或取消選擇；成功回傳 null，失敗回傳訊息 */
  const setDuplicateAction = useCallback(
    async (voucherKey: string, action: DuplicateAction): Promise<string | null> => {
      try {
        await mutate((id, version) => setDuplicateActionApi(id, voucherKey, version, action));
        bumpList();
        setError('');
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate],
  );

  const acknowledgeSimilar = useCallback(
    async (voucherKey: string, acknowledged: boolean): Promise<string | null> => {
      try {
        await mutate((id, version) => acknowledgeSimilarApi(id, voucherKey, version, acknowledged));
        bumpList();
        setError('');
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate],
  );

  /** 一鍵處理多張重複傳票，回傳失敗的傳票與原因；超過後端單次上限就分批送，整批失敗（斷線、版本衝突）則停止 */
  const resolveDuplicates = useCallback(
    async (voucherKeys: string[], resolution: DuplicateResolution): Promise<Record<string, string>> => {
      const failures: Record<string, string> = {};
      setError('');
      try {
        for (let i = 0; i < voucherKeys.length; i += DUPLICATE_BATCH_MAX) {
          const chunk = voucherKeys.slice(i, i + DUPLICATE_BATCH_MAX);
          const { results } = await mutate((id, version) => resolveDuplicateVouchers(id, version, chunk, resolution));
          results.forEach(({ voucherKey, ok, message }) => {
            if (!ok) failures[voucherKey] = toDuplicateWording(message);
          });
        }
      } catch (e) {
        setError(`一鍵處理沒有完成：${toMessage(e)}`);
      }
      bumpList();
      return failures;
    },
    [bumpList, mutate],
  );

  // ─── 科目對應 ───────────────────────────────────────────────

  const chooseSubject = useCallback(
    async (fileCode: string, choice: SubjectChoice): Promise<string | null> => {
      try {
        await mutate((id, version) => chooseSubjectApi(id, fileCode, version, choice));
        bumpList();
        await refreshSummary();
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate, refreshSummary],
  );

  /** 子科目改名、停用或啟用後，重新讀取科目對應與未對應數 */
  const refreshSubjects = useCallback(async () => {
    bumpList();
    await refreshSummary();
  }, [bumpList, refreshSummary]);

  /** 全部採用系統建議：由呼叫端組出要送的清單（只含有建議、使用者還沒選的科目） */
  const acceptSuggestions = useCallback(
    async (subjects: Array<SubjectChoice & { fileCode: string }>): Promise<string | null> => {
      try {
        await mutate((id, version) => chooseSubjectsApi(id, version, subjects));
        bumpList();
        await refreshSummary();
        return null;
      } catch (e) {
        return toMessage(e);
      }
    },
    [bumpList, mutate, refreshSummary],
  );

  /** 重新辨識指定科目（不帶就由後端決定，通常是失敗的那些）；辨識中每批完成會先刷新清單 */
  const recognize = useCallback(
    async (fileCodes?: string[]) => {
      setError('');
      const current = batchRef.current;
      if (!current) return;
      try {
        const job = await recognizeSubjects(current.batchId, current.version, fileCodes);
        await runJob(job, 'recognize');
        await refreshSummary();
      } catch (e) {
        setError(toMessage(e));
      }
    },
    [refreshSummary, runJob],
  );

  /** 帳簿有變動的覆寫不會出現在待處理清單，先取消原本的選擇，讓使用者看過最新的同號交易再決定 */
  const releaseStaleOverwrites = useCallback(
    async (batchId: string) => {
      const stale = (await fetchAllVouchers(batchId, 'importable')).filter(v => v.overwriteStale).map(v => v.voucherKey);
      for (let i = 0; i < stale.length; i += DUPLICATE_BATCH_MAX) {
        const chunk = stale.slice(i, i + DUPLICATE_BATCH_MAX);
        await mutate((id, version) => resolveDuplicateVouchers(id, version, chunk, 'clear'));
      }
      bumpList();
    },
    [bumpList, mutate],
  );

  // ─── 確認匯入 ───────────────────────────────────────────────

  /** 確認匯入（或部分失敗後續跑）；全部成功才回傳 true，由呼叫端決定前往下一個精靈步驟 */
  const confirmImport = useCallback(async (): Promise<boolean> => {
    setError('');
    const current = batchRef.current;
    if (!current) return false;
    if (current.status === 'IMPORTED') return true;
    try {
      // frozen 代表已寫入一部分，後端只接受接續；重新整理後 confirmFailed 會不見，所以兩個都要看
      const retrying = confirmFailed || current.frozen;
      const job = retrying ? await retryConfirmApi(current.batchId, current.version) : await confirmBatch(current.batchId, current.version);
      const { result } = await runJob(job, retrying ? 'retry' : 'confirm');
      if (typeof result?.posted === 'number' && typeof result.skipped === 'number') setImportResult({ posted: result.posted, skipped: result.skipped });
      // 任務結束但批次沒變成已匯入時也要講，不能按了沒反應
      const imported = batchRef.current?.status === 'IMPORTED';
      setConfirmFailed(!imported);
      if (!imported) setError(`匯入沒有全部完成，請再按一次「${confirmLabel}」接續未完成的部分。`);
      return imported;
    } catch (e) {
      setError(toMessage(e));
      const stale = e instanceof ApiError && e.errorCode === JOURNAL_OVERWRITE_STALE_CODE;
      if (stale || (e instanceof ApiError && JOURNAL_DUPLICATE_CODES.includes(e.errorCode))) {
        await reloadBatch(current.batchId).catch(() => undefined);
        // 確認時才發現還有重複（例如分析後帳簿又有新交易）：帶回檢查頁處理；已寫入一部分的，剩下的也還能改
        try {
          if (stale) await releaseStaleOverwrites(current.batchId);
          save({ stage: 'review' });
        } catch (releaseError) {
          setError(toMessage(releaseError));
        }
        return false;
      }
      setConfirmFailed(true);
      return false;
    }
  }, [confirmFailed, confirmLabel, releaseStaleOverwrites, reloadBatch, runJob, save]);

  const importStatus: AsyncStatus = batch?.status === 'IMPORTED' ? 'done' : working === 'confirm' || working === 'retry' ? 'busy' : confirmFailed ? 'error' : 'idle';
  const parseStatus: AsyncStatus = working === 'upload' || working === 'detect' ? 'busy' : batch ? 'done' : 'idle';

  const setStage = useCallback((next: ImportStage) => save({ stage: next }), [save]);

  // 待處理的傳票以清單為準：摘要只有張數，分不出重複的種類，也沒扣掉已選覆寫的進項
  const issues = useIssueVouchers(batch && summary && batch.status === 'ANALYZED' ? batch.batchId : null, listStamp);
  const importableCount = summary?.period.importable ?? 0;

  /** 傳票已依別的開帳基準日寫入帳簿（含只寫入一部分）：已寫入的不會跟著改，換基準日會讓帳簿重複或缺少傳票 */
  const openingDateConflict = Boolean(wizard && batch && (batch.status === 'IMPORTED' || batch.frozen) && batch.openingDate !== wizard.openingDate);

  /** 傳票要等確認開帳才寫入；能不能確認、不能的原因（日記帳頁用不到） */
  const wizardBlock = ((): string | null => {
    if (!wizard || !savedBatchId) return null;
    if (restoring || (batch?.status === 'ANALYZED' && !issues.loaded && !issues.error)) return '讀取日記帳的處理進度中，請稍候。';
    if (!batch) return '讀不到日記帳的處理進度，請重新整理頁面再試。';
    if (openingDateConflict) {
      return `日記帳已依開帳基準日民國 ${formatYyyymmddRoc(batch.openingDate)} 寫入帳簿，無法再變更。請回到「營運狀況」改回原本的年度。`;
    }
    if (batch.status === 'IMPORTED') return null;
    const settled = !issues.error && issues.loaded && issues.duplicateCount === 0 && (batch.frozen || (issues.toFix.length === 0 && (summary?.subjects.unmapped ?? 0) === 0));
    if (batch.status === 'ANALYZED' && stage === 'confirm' && settled && !isOpeningDateStale(batch, wizard.openingDate)) return null;
    return '日記帳尚未處理完成，請回到「日記帳」完成檢查；不需要匯入時，請在該步驟按「跳過此步驟」。';
  })();

  return {
    /** 傳票留到確認開帳才寫入 */
    deferred: Boolean(wizard),
    confirmLabel,
    /** 第三步的名稱：精靈只是預覽，日記帳頁是真的匯入 */
    confirmStageLabel: wizard ? '匯入預覽' : '確認匯入',
    wizardBlock,
    openingDateConflict,
    stage,
    setStage,
    restoring,
    batch,
    summary,
    listStamp,
    parseStatus,
    uploadFile,
    resumedBatchId,
    removeFile,
    columns,
    mapping,
    fieldSchema,
    mappingProblems,
    columnsResolved,
    changeMapping,
    analyze,
    error,
    clearError: () => setError(''),
    working,
    progress,
    fixVoucher,
    restoreVoucher,
    restoreAllFixed,
    setDuplicateAction,
    acknowledgeSimilar,
    resolveDuplicates,
    issues,
    importableCount,
    highIssueRate: importableCount > 0 && issues.toFix.length / importableCount > HIGH_ISSUE_RATE,
    chooseSubject,
    refreshSubjects,
    acceptSuggestions,
    recognize,
    unmappedSubjectCount: summary?.subjects.unmapped ?? 0,
    importStatus,
    confirmFailed,
    confirmImport,
    importResult,
  };
}

export type JournalImportController = ReturnType<typeof useJournalImport>;
