import type { SubjectOption } from '@/components/ui/SubjectSelect';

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

/** 系統端的匯入欄位：使用者要把檔案的哪一欄對應到這裡 */
export type SystemField = 'voucherNo' | 'date' | 'subject' | 'summary' | 'drcr' | 'amount' | 'counterparty' | 'taxAmount' | 'voucherType';

/** 檔案欄位辨識出的用途；ignore 表示系統判斷這欄不需要匯入 */
export type ColumnRole = SystemField | 'ignore';

export interface DetectedColumn {
  /** 原檔表頭 */
  header: string;
  samples: string[];
  /** 系統辨識出的用途；null 表示無法判斷 */
  role: ColumnRole | null;
}

/** 欄位對應：系統欄位 → 檔案表頭（空字串表示不對應）。只存使用者改過的，沒改的用系統辨識結果 */
export type FieldMapping = Partial<Record<SystemField, string>>;

/** 原檔用到的一個會計科目（含銀行存款子科目），要對應到系統的會計科目 */
export interface FileSubject {
  /** 原檔科目代號 */
  code: string;
  /** 原檔科目名稱 */
  name: string;
  /** 是否為銀行存款科目：要對應到上一步建立銀行帳戶時長出的「銀行存款」子科目 */
  isBank: boolean;
  /** 系統推薦的對應科目；null 表示沒有推薦，需使用者自行選擇 */
  suggestion: SubjectOption | null;
  /** 系統對推薦沒把握，畫面上標示「請確認」 */
  unsure: boolean;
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
  fieldMapping: FieldMapping;
  /** 手動補資料的結果，key 為 AnalyzedVoucher.id */
  fixes: Record<string, VoucherFix>;
  /** 使用者手動選的對應科目，key 為原檔科目代號；沒選過的用系統推薦 */
  subjectChoices: Record<string, SubjectOption>;
}

export const EMPTY_JOURNAL_IMPORT_DRAFT: JournalImportDraft = {
  stage: 'upload',
  file: null,
  fieldMapping: {},
  fixes: {},
  subjectChoices: {},
};

export interface ParsedImport {
  fileName: string;
  fileSizeLabel: string;
  columns: DetectedColumn[];
  vouchers: ImportVoucher[];
  /** 原檔用到的所有科目（含銀行存款），全部都要對應到系統科目 */
  subjects: FileSubject[];
}
