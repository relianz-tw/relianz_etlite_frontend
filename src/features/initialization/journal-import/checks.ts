import type { DetectedColumn, FieldMapping, SystemField } from './types';

/** 系統端的匯入欄位（顯示順序即畫面順序）；required 的欄位沒對應就無法匯入 */
export const SYSTEM_FIELDS: { id: SystemField; label: string; required: boolean; hint: string }[] = [
  { id: 'voucherNo', label: '傳票號碼', required: true, hint: '同一號碼的明細屬於同一張傳票' },
  { id: 'date', label: '傳票日期', required: true, hint: '交易發生日' },
  { id: 'subject', label: '會計科目', required: true, hint: '科目代號或名稱' },
  { id: 'drcr', label: '借／貸方向', required: true, hint: '判斷這列是借方還是貸方' },
  { id: 'amount', label: '金額', required: true, hint: '這列明細的金額' },
  { id: 'summary', label: '摘要', required: false, hint: '交易說明，例如發票號碼與品名' },
  { id: 'counterparty', label: '往來對象代號', required: false, hint: '客戶或供應商代號' },
  { id: 'taxAmount', label: '稅額', required: false, hint: '這列明細的稅額' },
  { id: 'voucherType', label: '傳票種類', required: false, hint: '原系統的傳票分類碼' },
];

/** 系統辨識的預設對應：每個系統欄位對到被辨識為該用途的檔案欄位（同用途有多欄時取第一欄） */
function detectedMapping(columns: DetectedColumn[]): FieldMapping {
  const mapping: FieldMapping = {};
  columns.forEach(column => {
    if (column.role && column.role !== 'ignore' && mapping[column.role] === undefined) mapping[column.role] = column.header;
  });
  return mapping;
}

/** 實際生效的欄位對應：使用者改過的優先，沒改過的用系統辨識結果；每個系統欄位都有值（空字串 = 不對應） */
export function resolveFieldMapping(columns: DetectedColumn[], overrides: FieldMapping): Record<SystemField, string> {
  const detected = detectedMapping(columns);
  const result = {} as Record<SystemField, string>;
  SYSTEM_FIELDS.forEach(({ id }) => {
    result[id] = overrides[id] ?? detected[id] ?? '';
  });
  return result;
}

/** 欄位對應的問題：必填沒對應的系統欄位，以及被重複對應的檔案欄位（一個檔案欄位只能對到一個系統欄位） */
export function findMappingProblems(mapping: Record<SystemField, string>) {
  const missing = SYSTEM_FIELDS.filter(f => f.required && !mapping[f.id]).map(f => f.id);
  const usedBy = new Map<string, SystemField[]>();
  SYSTEM_FIELDS.forEach(({ id }) => {
    const header = mapping[id];
    if (header) usedBy.set(header, [...(usedBy.get(header) ?? []), id]);
  });
  const duplicated = new Set<SystemField>();
  usedBy.forEach(ids => {
    if (ids.length > 1) ids.forEach(id => duplicated.add(id));
  });
  return { missing, duplicated };
}

/** 傳票日期（YYYY-MM-DD）涵蓋的民國年，小到大 */
export function rocYearsOf(dates: string[]): number[] {
  const years = new Set<number>();
  dates.forEach(date => {
    const year = Number(date.slice(0, 4));
    if (year) years.add(year - 1911);
  });
  return [...years].sort((a, b) => a - b);
}
