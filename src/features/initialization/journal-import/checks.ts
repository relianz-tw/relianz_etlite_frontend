import type { JournalColumn, JournalSystemField } from '@/api/journalImport';

/** 金額有兩種寫法：「借／貸方向＋金額」或「借方金額＋貸方金額」兩欄，只能擇一：一組對應完整、另一組完全不對應 */
type FieldGroup = 'amount';

/** 系統端的匯入欄位（顯示順序即畫面順序）；required 的欄位沒對應就無法匯入 */
export const SYSTEM_FIELDS: { id: JournalSystemField; label: string; required: boolean; group?: FieldGroup; hint: string }[] = [
  { id: 'voucherNo', label: '傳票號碼', required: true, hint: '同一號碼的明細屬於同一張傳票' },
  { id: 'date', label: '傳票日期', required: true, hint: '交易發生日' },
  { id: 'subject', label: '會計科目', required: true, hint: '科目代號或名稱' },
  { id: 'drcr', label: '借／貸方向', required: false, group: 'amount', hint: '與「金額」搭配：判斷這列是借方還是貸方' },
  { id: 'amount', label: '金額', required: false, group: 'amount', hint: '與「借／貸方向」搭配：這列明細的金額' },
  { id: 'debitAmount', label: '借方金額', required: false, group: 'amount', hint: '檔案把借、貸分成兩欄時使用，與「貸方金額」搭配' },
  { id: 'creditAmount', label: '貸方金額', required: false, group: 'amount', hint: '檔案把借、貸分成兩欄時使用，與「借方金額」搭配' },
  { id: 'summary', label: '摘要', required: false, hint: '交易說明，例如發票號碼與品名' },
  { id: 'subjectName', label: '科目名稱', required: false, hint: '有科目名稱可提高科目辨識的準確度' },
  { id: 'counterparty', label: '往來對象代號', required: false, hint: '客戶或供應商代號' },
  { id: 'taxAmount', label: '稅額', required: false, hint: '這列明細的稅額' },
  { id: 'voucherType', label: '傳票種類', required: false, hint: '原系統的傳票分類碼' },
  { id: 'fiscalYear', label: '年度', required: false, hint: '傳票號碼跨年度會重複，有年度可分辨同號傳票' },
  { id: 'lineNo', label: '序號', required: false, hint: '同一張傳票的明細順序' },
  { id: 'certificateType', label: '憑證類別', required: false, hint: '可協助判斷銷項、進項' },
];

/** 欄位對應：系統欄位 → 檔案欄位 index（字串），空字串表示不對應 */
export type FieldMappingState = Record<JournalSystemField, string>;

export const EMPTY_FIELD_MAPPING = Object.fromEntries(SYSTEM_FIELDS.map(f => [f.id, ''])) as FieldMappingState;

/** 系統辨識的預設對應：每個系統欄位對到被辨識為該用途的檔案欄位（同用途有多欄時取第一欄） */
export function detectedMapping(columns: JournalColumn[]): FieldMappingState {
  const mapping = { ...EMPTY_FIELD_MAPPING };
  columns.forEach(column => {
    if (column.detectedField && mapping[column.detectedField] === '') mapping[column.detectedField] = String(column.index);
  });
  // 兩種金額寫法同時被辨識出來時只帶入一組（後端不接受兩組並存）：優先用完整的那組
  if (mapping.drcr && mapping.amount) {
    mapping.debitAmount = '';
    mapping.creditAmount = '';
  } else if (mapping.debitAmount && mapping.creditAmount) {
    mapping.drcr = '';
    mapping.amount = '';
  }
  return mapping;
}

/** 欄位對應的問題：必填沒對應、金額兩種寫法都不完整或兩種混用，以及被重複對應的檔案欄位（一個檔案欄位只能對到一個系統欄位） */
export function findMappingProblems(mapping: FieldMappingState) {
  const missing = SYSTEM_FIELDS.filter(f => f.required && !mapping[f.id]).map(f => f.id);
  const amountIncomplete = !((mapping.drcr && mapping.amount) || (mapping.debitAmount && mapping.creditAmount));
  const amountConflict = Boolean((mapping.drcr || mapping.amount) && (mapping.debitAmount || mapping.creditAmount));
  const usedBy = new Map<string, JournalSystemField[]>();
  SYSTEM_FIELDS.forEach(({ id }) => {
    const index = mapping[id];
    if (index) usedBy.set(index, [...(usedBy.get(index) ?? []), id]);
  });
  const duplicated = new Set<JournalSystemField>();
  usedBy.forEach(ids => {
    if (ids.length > 1) ids.forEach(id => duplicated.add(id));
  });
  return { missing, amountIncomplete, amountConflict, duplicated };
}

/** 後端問題碼 → 畫面文字；一張傳票可能同時有多個 */
const ISSUE_LABELS: Record<string, string> = {
  UNBALANCED: '借貸不平衡',
  MISSING_DATE: '缺少日期',
  INVALID_DATE: '日期格式錯誤',
  BEFORE_OPEN_DATE: '早於設立日',
  DATE_CONFLICT: '同張傳票日期不一致',
  INVALID_AMOUNT: '金額錯誤',
  INVALID_DRCR: '借貸方向錯誤',
  DUPLICATE_LINE: '明細重複',
  UNKNOWN_SUBJECT: '缺少科目',
  MISSING_VOUCHER_NO: '缺少傳票號碼',
  EMPTY_LINES: '沒有明細',
  INCOMPLETE_INVOICE: '發票資料不完整',
  DUPLICATE_INVOICE: '發票已存在於系統',
};

export const issueLabel = (code: string): string => ISSUE_LABELS[code] ?? '資料有問題';

/** 民國年：傳票日期（YYYY-MM-DD 年份字串）轉民國年數字，小到大 */
export function rocYearsOf(years: string[]): number[] {
  return years
    .map(year => Number(year) - 1911)
    .filter(year => year > 0)
    .sort((a, b) => a - b);
}
