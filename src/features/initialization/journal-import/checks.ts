import type { JournalColumn, JournalFieldSchema, JournalSystemField } from '@/api/journalImport';

/** 欄位對應：系統欄位 → 檔案欄位 index（字串），沒有鍵或空字串表示不對應 */
export type FieldMappingState = Record<JournalSystemField, string>;

export const EMPTY_FIELD_SCHEMA: JournalFieldSchema = { fields: [], requiredOneOf: [] };

/** 系統辨識的預設對應：每個系統欄位對到被辨識為該用途的檔案欄位（同用途有多欄時取第一欄） */
export function detectedMapping(columns: JournalColumn[], { requiredOneOf }: JournalFieldSchema): FieldMappingState {
  const mapping: FieldMappingState = {};
  columns.forEach(column => {
    if (column.detectedField && !mapping[column.detectedField]) mapping[column.detectedField] = String(column.index);
  });
  // 擇一的寫法被辨識出超過一組時只帶入一組（後端不接受並存）：取第一個完整的組
  const complete = requiredOneOf.find(group => group.every(id => mapping[id]));
  if (complete) {
    requiredOneOf.forEach(group => {
      if (group !== complete) group.forEach(id => delete mapping[id]);
    });
  }
  return mapping;
}

/** 欄位對應的問題：必填沒對應、擇一寫法都不完整或多組混用，以及被重複對應的檔案欄位（一個檔案欄位只能對到一個系統欄位） */
export function findMappingProblems(mapping: FieldMappingState, { fields, requiredOneOf }: JournalFieldSchema) {
  const missing = fields.filter(f => f.required && !mapping[f.id]).map(f => f.id);
  const oneOfIncomplete = requiredOneOf.length > 0 && !requiredOneOf.some(group => group.every(id => mapping[id]));
  const oneOfConflict = requiredOneOf.filter(group => group.some(id => mapping[id])).length > 1;
  const usedBy = new Map<string, JournalSystemField[]>();
  fields.forEach(({ id }) => {
    const index = mapping[id];
    if (index) usedBy.set(index, [...(usedBy.get(index) ?? []), id]);
  });
  const duplicated = new Set<JournalSystemField>();
  usedBy.forEach(ids => {
    if (ids.length > 1) ids.forEach(id => duplicated.add(id));
  });
  const resolved = fields.length > 0 && missing.length === 0 && !oneOfIncomplete && !oneOfConflict && duplicated.size === 0;
  return { missing, oneOfIncomplete, oneOfConflict, duplicated, resolved };
}

/** 擇一寫法的文字，例如「借／貸方向＋金額」或「借方金額＋貸方金額」 */
export function oneOfText({ fields, requiredOneOf }: JournalFieldSchema): string {
  const label = (id: JournalSystemField) => fields.find(f => f.id === id)?.label ?? id;
  return requiredOneOf.map(group => `「${group.map(label).join('＋')}」`).join('或');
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
  INVALID_INVOICE: '發票資料格式不符',
  VOUCHER_NO_TOO_LONG: '傳票號碼太長',
  DUPLICATE_VOUCHER_NO: '傳票號碼重複',
  VOUCHER_ALREADY_IMPORTED: '傳票已匯入過',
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
