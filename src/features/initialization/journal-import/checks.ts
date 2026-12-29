import type { JournalColumn, JournalFieldDef, JournalFieldGroup, JournalFieldSchema, JournalSystemField, JournalVoucher } from '@/api/journalImport';

/** 欄位對應：系統欄位 → 檔案欄位 index（字串），沒有鍵或空字串表示不對應 */
export type FieldMappingState = Record<JournalSystemField, string>;

export const EMPTY_FIELD_SCHEMA: JournalFieldSchema = { fields: [], requiredOneOf: [], groups: [] };

/** 系統辨識的預設對應：每個系統欄位對到被辨識為該用途的檔案欄位（同用途有多欄時取第一欄） */
export function detectedMapping(columns: JournalColumn[], { requiredOneOf }: JournalFieldSchema): FieldMappingState {
  const mapping: FieldMappingState = {};
  columns.forEach(column => {
    if (column.detectedField && !mapping[column.detectedField]) mapping[column.detectedField] = String(column.index);
  });
  // 擇一的寫法只帶入一組（後端不接受並存）：先取完整的，都不完整就取有辨識到的
  const chosen = requiredOneOf.find(group => group.every(id => mapping[id])) ?? requiredOneOf.find(group => group.some(id => mapping[id]));
  if (chosen) {
    requiredOneOf.forEach(group => {
      if (group !== chosen) group.forEach(id => delete mapping[id]);
    });
  }
  return mapping;
}

/** 看起來是單獨的「年度」欄：先看表頭，表頭看不出來再看範例是不是都像年份 */
function isYearColumn({ header, samples }: JournalColumn): boolean {
  if (/日|月|date/i.test(header)) return false;
  if (/年|year/i.test(header)) return true;
  const values = samples.map(s => s.trim()).filter(Boolean);
  return (
    values.length > 0 &&
    values.every(value => {
      const year = /^(?:民國)?([1-9]\d{1,3})年?$/.exec(value)?.[1];
      return year !== undefined && ((Number(year) >= 50 && Number(year) <= 200) || (Number(year) >= 1950 && Number(year) <= 2100));
    })
  );
}

/** 看起來是科目代號：範例都是數字（可含 - 與 .） */
const isCodeColumn = ({ samples }: JournalColumn): boolean => {
  const values = samples.map(s => s.trim()).filter(Boolean);
  return values.length > 0 && values.every(value => /^\d[\d.-]*$/.test(value));
};

/** 同一格放一或兩個檔案欄位時，決定各自是哪個系統欄位；分不出來時先放的是主要欄位 */
function assignInGroup(ids: JournalSystemField[], placed: JournalColumn[]): FieldMappingState {
  const [main, extra] = ids;
  if (extra === 'fiscalYear') {
    const year = placed.find(isYearColumn);
    // 兩欄都不是年度時，後放的取代先放的
    const date = placed.filter(c => c !== year).at(-1);
    return { ...(date && { [main]: String(date.index) }), ...(year && { [extra]: String(year.index) }) };
  }
  const ordered = extra === 'subjectName' && placed.length === 2 && !isCodeColumn(placed[0]) && isCodeColumn(placed[1]) ? [placed[1], placed[0]] : placed;
  return Object.fromEntries(ordered.map((column, i) => [ids[i], String(column.index)]));
}

/** 重新決定一格裡放了哪些欄位 */
function withGroup(mapping: FieldMappingState, ids: JournalSystemField[], placed: JournalColumn[]): FieldMappingState {
  const next = { ...mapping };
  ids.forEach(id => delete next[id]);
  return { ...next, ...assignInGroup(ids, placed) };
}

/** 某一格目前放了哪些檔案欄位，主要欄位在前 */
export const columnsIn = (mapping: FieldMappingState, ids: JournalSystemField[], columns: JournalColumn[]): JournalColumn[] =>
  ids.flatMap(id => columns.filter(c => String(c.index) === mapping[id]));

/** 把檔案欄位從原本的位置拿掉；同一格還有另一欄時由它遞補 */
export function removeColumn(mapping: FieldMappingState, slots: JournalSystemField[][], columns: JournalColumn[], index: number): FieldMappingState {
  const slot = slots.find(ids => ids.some(id => mapping[id] === String(index)));
  if (!slot) return mapping;
  return withGroup(mapping, slot, columnsIn(mapping, slot, columns).filter(c => c.index !== index));
}

/** 把檔案欄位放進一格；格子滿了就換掉最後一個，被換掉的回到未對應 */
export function placeColumn(mapping: FieldMappingState, slots: JournalSystemField[][], columns: JournalColumn[], index: number, target: JournalSystemField[]): FieldMappingState {
  const column = columns.find(c => c.index === index);
  if (!column || target.some(id => mapping[id] === String(index))) return mapping;
  const cleared = removeColumn(mapping, slots, columns, index);
  return withGroup(cleared, target, [...columnsIn(cleared, target, columns).slice(0, target.length - 1), column]);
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

/** 後端還沒提供分組時的替代：借貸金額的幾個欄位放同一列，其他各自一列 */
export function defaultFieldGroups(fields: JournalFieldDef[], requiredOneOf: JournalSystemField[][]): JournalFieldGroup[] {
  const amountIds = requiredOneOf.flat();
  const groups: JournalFieldGroup[] = [];
  fields.forEach(({ id, label, hint }) => {
    if (!amountIds.includes(id)) groups.push({ id, label, hint, fields: [id] });
    else if (id === amountIds.find(a => fields.some(f => f.id === a))) groups.push({ id: 'amount', label: '借貸金額', hint: '每列明細的借方或貸方金額', fields: amountIds });
  });
  return groups;
}

/** 借貸金額的兩種寫法，「借方金額＋貸方金額」最直覺，排在前面當預設 */
export const orderAmountStyles = (requiredOneOf: JournalSystemField[][]): JournalSystemField[][] =>
  [...requiredOneOf].sort((a, b) => Number(a.includes('drcr')) - Number(b.includes('drcr')));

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
  DUPLICATE_VOUCHER_NO: '檔案內號碼重複',
  VOUCHER_ALREADY_IMPORTED: '帳簿已有同號傳票',
  SIMILAR_ENTRY: '疑似重複',
  DUPLICATE_INVOICE: '發票已存在於系統',
};

export const issueLabel = (code: string): string => ISSUE_LABELS[code] ?? '資料有問題';

/** 重複的種類，依處理順序排列 */
export const DUPLICATE_GROUPS = ['inFile', 'inLedger', 'similar'] as const;
export type DuplicateGroup = (typeof DUPLICATE_GROUPS)[number];

/** 這張傳票屬於哪一類重複；同時符合多類時只算最優先的一類，沒有重複回傳 null */
export function duplicateGroupOf({ issues }: JournalVoucher): DuplicateGroup | null {
  if (issues.includes('DUPLICATE_VOUCHER_NO')) return 'inFile';
  if (issues.includes('VOUCHER_ALREADY_IMPORTED')) return 'inLedger';
  if (issues.includes('SIMILAR_ENTRY')) return 'similar';
  return null;
}

/**
 * 進項用同一張發票覆寫：後端允許入帳（舊發票會一併作廢），但問題清單仍會列出「發票已存在」。
 * 使用者沒有東西可改，不能當成待處理；真有衝突時後端在確認匯入會再擋。
 */
export function isResolvedOverwrite({ dupAction, kind, issues }: JournalVoucher): boolean {
  return dupAction === 'overwrite' && kind === 'purchase' && issues.every(code => code === 'DUPLICATE_INVOICE');
}

/** 後端重複相關訊息會提到畫面上沒有的「略過」「仍要匯入」，換成畫面上的說法 */
export function toDuplicateWording(message: string): string {
  return message
    .replace('略過、仍要匯入或覆寫', '改號碼、覆寫或不匯入')
    .replace(/改號碼、略過或(仍要匯入|覆寫)/, '改成新的發票號碼，或不匯入這張')
    .replace(/略過/g, '不匯入');
}

/** 民國年：傳票日期（YYYY-MM-DD 年份字串）轉民國年數字，小到大 */
export function rocYearsOf(years: string[]): number[] {
  return years
    .map(year => Number(year) - 1911)
    .filter(year => year > 0)
    .sort((a, b) => a - b);
}
