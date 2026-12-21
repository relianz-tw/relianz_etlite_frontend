/**
 * 開帳精靈「日記帳匯入」API（/ael/initialization/journal-import）。
 * 後端以「批次」為單位保存原檔、傳票、欄位對應、補正與科目選擇，每次操作即時落盤，
 * 修改一律帶 baseVersion（樂觀鎖），衝突回 0409。慢操作（detect／analyze／recognize／confirm／retry）
 * 回 202＋jobId，進度請見 @/api/journalImportEvents。公司一律以 companyUuid 識別。
 */
import { apiFetch, buildQuery } from './client';
import { COMPANY_UUID } from './config';

const BASE = '/ael/initialization/journal-import';

/** 版本衝突錯誤碼：ApiError.data 帶伺服器目前的 version、savedAt */
export const JOURNAL_CONFLICT_CODE = '0409';
/** 找不到批次（已被取代或不存在） */
export const JOURNAL_NOT_FOUND_CODE = '0701';
/** 批次狀態不符目前動作（data.status 為目前狀態） */
export const JOURNAL_WRONG_STATUS_CODE = '0709';

export type BatchStatus = 'UPLOADED' | 'COLUMNS_DETECTED' | 'MAPPED' | 'ANALYZED' | 'IMPORTED' | 'SUPERSEDED';

/** 欄位對應用的系統欄位 id；清單由後端提供（見 getColumns），前端不寫死 */
export type JournalSystemField = string;

export interface JournalFieldDef {
  /** 即 PUT mapping 的 key */
  id: JournalSystemField;
  label: string;
  hint: string;
  required: boolean;
}

/** 系統欄位清單（陣列順序即畫面順序）與擇一規則 */
export interface JournalFieldSchema {
  fields: JournalFieldDef[];
  /** 每組是一種寫法：恰好一組要對應完整，其他組完全不能對應 */
  requiredOneOf: JournalSystemField[][];
}

export interface JournalColumn {
  /** 欄位序（從 0） */
  index: number;
  header: string;
  samples: string[];
  /** 系統判斷的標準欄位；判斷不出來為 null */
  detectedField: JournalSystemField | null;
}

/** 標準欄位 → 來源欄表頭名稱（columns[].header 原字串）；未對應的欄位沒有鍵 */
export type JournalMapping = Partial<Record<JournalSystemField, string>>;

export interface JournalBatch {
  batchId: string;
  companyUuid: string;
  fileName: string;
  sha256: string;
  sizeBytes: number;
  uploadedAt: string;
  status: BatchStatus;
  version: number;
  savedAt: string;
  /** 進行中任務 id；沒有為空字串 */
  activeJobId: string;
  frozen: boolean;
  columns: JournalColumn[] | null;
  mapping: JournalMapping | null;
  /** 開帳日、設立日（YYYY-MM-DD） */
  openingDate: string;
  establishDate: string;
  /** 已分析時帶摘要，未分析為 null */
  summary: JournalSummary | null;
}

export interface ReconciliationAccount {
  bankAccountUuid: string;
  accountName: string;
  opening: number;
  net: number;
  expected: number;
  /** 不可比時為 null */
  actual: number | null;
  difference: number | null;
  passed: boolean | null;
}

export interface JournalSummary {
  version: number;
  savedAt: string;
  total: number;
  posted: number;
  balance: { balanced: number; unbalanced: number; difference: number };
  issueCount: number;
  /** 問題碼 → 張數 */
  issues: Record<string, number>;
  duplicateInvoices: number;
  period: {
    earliest: string;
    latest: string;
    /** 涵蓋的西元年 */
    years: string[];
    openingDate: string;
    includesOpeningYear: boolean;
    /** 基準日（含）以後、會匯入的張數 */
    importable: number;
    beforeOpening: number;
  };
  kinds: { sales: number; purchase: number; bank: number; other: number };
  subjects: { total: number; mapped: number; unmapped: number; unsure: number };
  reconciliation: {
    asOf: string;
    accounts: ReconciliationAccount[];
    bankDeposits: { expected: number; actual: number | null; difference: number | null; passed: boolean | null };
    allMapped: boolean;
  };
}

export type VoucherKindCode = 'sales' | 'purchase' | 'bank' | 'other';

export interface JournalVoucherLine {
  rowNo?: number;
  lineNo?: string;
  /** 原檔科目代號 */
  subject: string;
  subjectName?: string;
  summary?: string;
  /** 1 借、2 貸 */
  drcr: '1' | '2';
  amount: number;
  rawAmount?: string;
  taxAmount?: string;
  counterparty?: string;
  certificateType?: string;
}

/** 進銷項發票補正資料；欄位對應補正 API 的 invoice */
export interface JournalInvoice {
  invoiceNum?: string;
  /** YYYYMMDD */
  invoiceDate?: string;
  voucherKind?: number;
  deductible?: boolean | null;
  remark?: string;
  summary?: string;
  counterpartyTaxId?: string;
  isReturnGoods?: boolean;
  importTaxNumber?: string;
  others?: number;
  unreportedReason?: string;
  alphabeticLetter?: string;
  invoiceBookUuid?: string;
  counterpartyName?: string;
  counterpartyType?: number;
  counterpartyUuid?: string;
  netAmount?: number;
  taxAmount?: number;
  taxFreeAmount?: number;
}

export interface JournalVoucher {
  voucherKey: string;
  voucherNo: string;
  voucherType?: string;
  fiscalYear?: string;
  /** YYYY-MM-DD；缺日期為空字串 */
  date: string;
  kind: VoucherKindCode;
  lines: JournalVoucherLine[];
  invoice: JournalInvoice | null;
  debitTotal: number;
  creditTotal: number;
  /** 問題碼清單（可同時多個） */
  issues: string[];
  /** 發票缺漏或不符的欄位（invoice 的 key）；沒有缺漏是 [] */
  missingInvoiceFields?: string[];
  importable: boolean;
  modified: boolean;
  posted: boolean;
}

export interface VoucherPage {
  version: number;
  page: number;
  pageSize: number;
  total: number;
  items: JournalVoucher[];
}

export interface SubjectChoice {
  officialAccountingSubjectId: number;
  subjectCode: string;
  name: string;
  companyAccountingSubjectUuid?: string;
  /** 銀行子科目帶銀行帳戶 uuid；非銀行可空 */
  bankAccountUuid?: string;
}

export type RecognizeStatus = 'PENDING' | 'DONE' | 'FAILED';

export interface JournalSubjectRow {
  fileCode: string;
  fileName: string | null;
  isBank: boolean;
  usageCount: number;
  /** 借方、貸方明細列數（借貸方向無效的列兩邊都不計）與摘要範例，讓使用者看懂科目代號 */
  debitCount?: number;
  creditCount?: number;
  sampleSummaries?: string[];
  suggestion: SubjectChoice | null;
  unsure: boolean;
  recognizeStatus: RecognizeStatus;
  chosen: SubjectChoice | null;
  /** 已選但已失效（例如銀行帳戶被停用），需要重選 */
  chosenInvalid: boolean;
}

export interface SubjectPage {
  version: number;
  savedAt: string;
  page: number;
  pageSize: number;
  total: number;
  items: JournalSubjectRow[];
}

export type JobKind = 'detect' | 'analyze' | 'recognize' | 'confirm' | 'retry';
export type JobStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';

export interface JournalJob {
  jobId: string;
  batchId: string;
  kind: JobKind;
  status: JobStatus;
  version: number;
  savedAt: string;
  lastEventId: number;
  queuePosition: number;
  /** 以下四個欄位後端未定義固定格式，畫面只做寬鬆讀取 */
  stage?: Record<string, unknown> | null;
  progress?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
  error?: Record<string, unknown> | null;
}

/** 修改類 API 的共通回應 */
export interface BatchWriteResult {
  batchId: string;
  version: number;
  savedAt: string;
  status: BatchStatus;
  /** 補正／還原單張傳票時帶最新傳票；其餘為 null */
  voucher: JournalVoucher | null;
}

// ─── 上傳 ───────────────────────────────────────────────

/** 分段上傳的每段大小（後端固定 8 MiB） */
export const UPLOAD_PART_SIZE = 8 * 1024 * 1024;

export function uploadBatch(file: File): Promise<JournalBatch> {
  const formData = new FormData();
  formData.append('companyUuid', COMPANY_UUID);
  formData.append('file', file);
  return apiFetch<JournalBatch>(`${BASE}/batches`, { method: 'POST', body: formData });
}

interface UploadSession {
  uploadId: string;
  partSizeBytes: number;
  partCount: number;
  uploadedParts: number[] | null;
}

/** 計算整檔 SHA-256（十六進位小寫）；大檔會花一點時間，但分段上傳必填 */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export function startPartUpload(params: { fileName: string; sizeBytes: number; sha256: string }): Promise<UploadSession> {
  return apiFetch<UploadSession>(`${BASE}/uploads`, { method: 'POST', body: JSON.stringify({ companyUuid: COMPANY_UUID, ...params }) });
}

export function uploadPart(uploadId: string, index: number, body: Blob): Promise<{ index: number }> {
  return apiFetch<{ index: number }>(`${BASE}/uploads/${encodeURIComponent(uploadId)}/parts/${index}${buildQuery({ companyUuid: COMPANY_UUID })}`, {
    method: 'PUT',
    body,
    headers: { 'Content-Type': 'application/octet-stream' },
  });
}

export function completePartUpload(uploadId: string): Promise<JournalBatch> {
  return apiFetch<JournalBatch>(`${BASE}/uploads/${encodeURIComponent(uploadId)}/complete${buildQuery({ companyUuid: COMPANY_UUID })}`, { method: 'POST' });
}

export function cancelPartUpload(uploadId: string): Promise<null> {
  return apiFetch<null>(`${BASE}/uploads/${encodeURIComponent(uploadId)}${buildQuery({ companyUuid: COMPANY_UUID })}`, { method: 'DELETE' });
}

/** 依檔案大小自動選擇一次上傳或分段上傳；onProgress 回報分段完成比例（0–1） */
export async function uploadJournalFile(file: File, onProgress?: (ratio: number) => void): Promise<JournalBatch> {
  if (file.size <= UPLOAD_PART_SIZE) return uploadBatch(file);
  const session = await startPartUpload({ fileName: file.name, sizeBytes: file.size, sha256: await sha256Hex(file) });
  try {
    const done = new Set(session.uploadedParts ?? []);
    for (let index = 0; index < session.partCount; index += 1) {
      if (!done.has(index)) {
        await uploadPart(session.uploadId, index, file.slice(index * session.partSizeBytes, (index + 1) * session.partSizeBytes));
      }
      onProgress?.((index + 1) / session.partCount);
    }
    return await completePartUpload(session.uploadId);
  } catch (error) {
    // 失敗就清掉暫存，讓使用者重新上傳；清除失敗不影響原本的錯誤
    await cancelPartUpload(session.uploadId).catch(() => undefined);
    throw error;
  }
}

// ─── 批次 ───────────────────────────────────────────────

export function getBatch(batchId: string): Promise<JournalBatch> {
  return apiFetch<JournalBatch>(`${BASE}/batches/${encodeURIComponent(batchId)}${buildQuery({ companyUuid: COMPANY_UUID })}`);
}

/** 換檔／重設：批次標為 SUPERSEDED，原檔後端保留 */
export function supersedeBatch(batchId: string, baseVersion: number): Promise<BatchWriteResult> {
  return apiFetch<BatchWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}${buildQuery({ companyUuid: COMPANY_UUID, baseVersion })}`, { method: 'DELETE' });
}

// ─── 任務（202） ─────────────────────────────────────────

function startJob(batchId: string, action: string, baseVersion: number, extra?: Record<string, unknown>): Promise<JournalJob> {
  return apiFetch<JournalJob>(`${BASE}/batches/${encodeURIComponent(batchId)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, baseVersion, ...extra }),
  });
}

export const detectColumns = (batchId: string, baseVersion: number) => startJob(batchId, 'detect', baseVersion);
export const analyzeBatch = (batchId: string, baseVersion: number) => startJob(batchId, 'analyze', baseVersion);
export const recognizeSubjects = (batchId: string, baseVersion: number, fileCodes?: string[]) => startJob(batchId, 'subjects/recognize', baseVersion, fileCodes ? { fileCodes } : undefined);
export const confirmBatch = (batchId: string, baseVersion: number) => startJob(batchId, 'confirm', baseVersion);
export const retryConfirm = (batchId: string, baseVersion: number) => startJob(batchId, 'confirm/retry', baseVersion);

export function getJob(jobId: string): Promise<JournalJob> {
  return apiFetch<JournalJob>(`${BASE}/jobs/${encodeURIComponent(jobId)}${buildQuery({ companyUuid: COMPANY_UUID })}`);
}

export function cancelJob(jobId: string): Promise<JournalJob> {
  return apiFetch<JournalJob>(`${BASE}/jobs/${encodeURIComponent(jobId)}/cancel${buildQuery({ companyUuid: COMPANY_UUID })}`, { method: 'POST' });
}

// ─── 欄位、對應、摘要 ─────────────────────────────────────

export function getColumns(batchId: string): Promise<JournalFieldSchema & { columns: JournalColumn[]; version: number; savedAt: string }> {
  return apiFetch(`${BASE}/batches/${encodeURIComponent(batchId)}/columns${buildQuery({ companyUuid: COMPANY_UUID })}`);
}

export function saveMapping(batchId: string, baseVersion: number, mapping: JournalMapping): Promise<BatchWriteResult> {
  return apiFetch<BatchWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/mapping`, {
    method: 'PUT',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, baseVersion, mapping }),
  });
}

export function getSummary(batchId: string): Promise<JournalSummary> {
  return apiFetch<JournalSummary>(`${BASE}/batches/${encodeURIComponent(batchId)}/summary${buildQuery({ companyUuid: COMPANY_UUID })}`);
}

// ─── 傳票 ───────────────────────────────────────────────

export interface VoucherQuery {
  filter?: 'issues' | 'importable';
  kind?: VoucherKindCode;
  q?: string;
  page?: number;
  pageSize?: number;
}

export function listVouchers(batchId: string, query: VoucherQuery): Promise<VoucherPage> {
  return apiFetch<VoucherPage>(`${BASE}/batches/${encodeURIComponent(batchId)}/vouchers${buildQuery({ companyUuid: COMPANY_UUID, ...query })}`);
}

export interface VoucherFixBody {
  voucherNo?: string;
  date: string;
  lines: JournalVoucherLine[];
  invoice?: JournalInvoice;
}

export function fixVoucher(batchId: string, voucherKey: string, baseVersion: number, body: VoucherFixBody): Promise<BatchWriteResult> {
  return apiFetch<BatchWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/vouchers/${encodeURIComponent(voucherKey)}`, {
    method: 'PUT',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, baseVersion, ...body }),
  });
}

export function restoreVoucher(batchId: string, voucherKey: string, baseVersion: number): Promise<BatchWriteResult> {
  return apiFetch<BatchWriteResult>(
    `${BASE}/batches/${encodeURIComponent(batchId)}/vouchers/${encodeURIComponent(voucherKey)}/fix${buildQuery({ companyUuid: COMPANY_UUID, baseVersion })}`,
    { method: 'DELETE' },
  );
}

export function restoreAllVouchers(batchId: string, baseVersion: number): Promise<BatchWriteResult> {
  return apiFetch<BatchWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/fixes${buildQuery({ companyUuid: COMPANY_UUID, baseVersion })}`, { method: 'DELETE' });
}

// ─── 科目對應 ─────────────────────────────────────────────

export function listSubjects(batchId: string, query: { q?: string; page?: number; pageSize?: number }): Promise<SubjectPage> {
  return apiFetch<SubjectPage>(`${BASE}/batches/${encodeURIComponent(batchId)}/subjects${buildQuery({ companyUuid: COMPANY_UUID, ...query })}`);
}

export interface SubjectWriteResult {
  version: number;
  savedAt: string;
  updated: number;
}

export function chooseSubject(batchId: string, fileCode: string, baseVersion: number, choice: SubjectChoice): Promise<SubjectWriteResult> {
  return apiFetch<SubjectWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/subjects/${encodeURIComponent(fileCode)}`, {
    method: 'PUT',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, baseVersion, ...choice }),
  });
}

/** 批次儲存：給「全部採用系統建議」用 */
export function chooseSubjects(batchId: string, baseVersion: number, subjects: Array<SubjectChoice & { fileCode: string }>): Promise<SubjectWriteResult> {
  return apiFetch<SubjectWriteResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/subjects`, {
    method: 'PUT',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, baseVersion, subjects }),
  });
}
