/** 日記帳匯入的資料型別。目前資料來自 mockData.ts，後端匯入 API 上線後改由 hook 取得，型別維持不動 */

/** 檔案中的一列明細：金額一律為正，借貸方向由 side 表示（對應樣本檔的「借/貸」欄：1 借、2 貸） */
export interface JournalLine {
  subjectCode: string;
  summary: string;
  side: 'debit' | 'credit';
  amount: number;
}

export interface ImportVoucher {
  /** 傳票號碼（原檔），同一號碼的明細屬於同一張傳票 */
  voucherNo: string;
  /** YYYY-MM-DD；原檔缺日期時為空字串 */
  date: string;
  lines: JournalLine[];
}

/** 系統分類：決定匯入後寫到哪裡 */
export type VoucherKind = 'sales' | 'purchase' | 'bank' | 'other';

export type VoucherIssue = { kind: 'unbalanced'; diff: number } | { kind: 'missingDate' } | { kind: 'beforeOpen' };

/** 使用者手動補過的傳票內容 */
export type VoucherFix = Pick<ImportVoucher, 'date' | 'lines'>;

export interface AnalyzedVoucher extends ImportVoucher {
  /** 原檔的「傳票號碼|日期」，補資料後日期改變也不變；傳票號碼跨年度會重複，不能單獨當 key */
  id: string;
  kind: VoucherKind;
  debitTotal: number;
  creditTotal: number;
  issue: VoucherIssue | null;
}

/** 檔案欄位在系統裡的用途；ignore 表示不匯入 */
export type ColumnRole = 'voucherNo' | 'date' | 'subject' | 'summary' | 'drcr' | 'amount' | 'counterparty' | 'taxAmount' | 'voucherType' | 'ignore';

export interface DetectedColumn {
  /** 原檔表頭 */
  header: string;
  samples: string[];
  /** 系統辨識出的用途；null 表示無法判斷，需使用者指定 */
  role: ColumnRole | null;
}

/** 系統沒把握的科目：用白話題讓使用者選用途，永遠有「待分類」可選，不會卡住 */
export interface SubjectQuestion {
  subjectCode: string;
  /** 原檔科目的白話名稱 */
  subjectName: string;
  options: SubjectQuestionOption[];
}

export interface SubjectQuestionOption {
  id: string;
  label: string;
  /** 對應到的系統科目說明，例如「對應科目：交際費」 */
  hint: string;
  /** 系統建議的選項 */
  suggested?: boolean;
}

/** 「待分類」選項的固定 id：使用者不確定時選它，匯入後歸入待分類科目，之後可再調整 */
export const PENDING_OPTION_ID = 'pending';

/** 原檔的銀行存款子科目，如 111201「銀行存款 國泰內科 營運用」 */
export interface BankSubject {
  code: string;
  name: string;
}

/**
 * 存進開帳草稿的日記帳匯入進度：只放「檔案參照＋使用者的選擇」，不放傳票本身。
 * 傳票（可能數十萬列）塞進草稿會讓每次自動儲存都送整包、還有 sessionStorage 5MB 上限；
 * 正式版傳票由後端匯入批次暫存，草稿只記批次參照。mock 階段用檔名與大小重建同一份假資料。
 * TODO: 後端匯入 API 上線後，file 改存批次 id。
 */
export interface JournalImportDraft {
  stage: 'upload' | 'review' | 'confirm';
  file: { name: string; size: number } | null;
  columnChoices: Record<string, ColumnRole>;
  /** 略過的傳票（AnalyzedVoucher.id） */
  skipped: string[];
  /** 手動補資料的結果，key 為 AnalyzedVoucher.id */
  fixes: Record<string, VoucherFix>;
  answers: Record<string, string>;
  bankChoices: Record<string, string>;
}

export const EMPTY_JOURNAL_IMPORT_DRAFT: JournalImportDraft = {
  stage: 'upload',
  file: null,
  columnChoices: {},
  skipped: [],
  fixes: {},
  answers: {},
  bankChoices: {},
};

export interface ParsedImport {
  fileName: string;
  fileSizeLabel: string;
  columns: DetectedColumn[];
  vouchers: ImportVoucher[];
  questions: SubjectQuestion[];
  /** 已由系統自動對應的科目數（不含待確認） */
  autoMappedSubjectCount: number;
  /** 原檔裡的銀行存款科目（需新建子科目，名稱沿用原檔），要對應到開帳時建立的銀行帳戶 */
  bankSubjects: BankSubject[];
}
