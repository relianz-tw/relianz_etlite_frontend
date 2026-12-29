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

/** 看起來是「借或貸」的方向欄：先看表頭與系統辨識，再看範例（有的檔案用 1、2 代表借貸） */
const isDirectionColumn = ({ header, samples, detectedField }: JournalColumn): boolean => {
  if (/金額|amount/i.test(header)) return false;
  if (detectedField === 'drcr' || /借.*貸|方向|dr.*cr/i.test(header)) return true;
  const values = samples.map(s => s.trim()).filter(Boolean);
  return values.length > 0 && values.every(value => /^(借|貸|借方|貸方|dr?|cr?|debit|credit|[12])\.?$/i.test(value));
};

/** 借貸金額的欄位是哪一種；看不出來回傳 null */
function amountFieldOf(column: JournalColumn): JournalSystemField | null {
  if (isDirectionColumn(column)) return 'drcr';
  if (/貸|credit/i.test(column.header)) return 'creditAmount';
  if (/借|debit/i.test(column.header)) return 'debitAmount';
  const { detectedField } = column;
  return detectedField && ['amount', 'debitAmount', 'creditAmount'].includes(detectedField) ? detectedField : null;
}

/** 借貸金額的兩種寫法，陣列順序就是畫面上由前到後的順序 */
const AMOUNT_PAIRS: JournalSystemField[][] = [
  ['debitAmount', 'creditAmount'],
  ['drcr', 'amount'],
];
const pairOf = (field: JournalSystemField) => AMOUNT_PAIRS.find(pair => pair.includes(field)) ?? AMOUNT_PAIRS[0];

/**
 * 把一個檔案欄位放進「借貸金額」，由內容決定是哪一種寫法，使用者不必先選。
 * 已經放滿又放入另一種寫法的欄位時整組換掉，另一半有辨識到就一起帶入。
 */
function placeAmount(mapping: FieldMappingState, columns: JournalColumn[], column: JournalColumn): FieldMappingState {
  const ids = AMOUNT_PAIRS.flat();
  const current = columnsIn(mapping, ids, columns);
  const field = amountFieldOf(column);
  const next = { ...mapping };
  if (current.length >= 2) {
    const currentPair = pairOf(ids.find(id => mapping[id]) as JournalSystemField);
    if (!field || currentPair.includes(field)) return { ...next, [field ?? currentPair[1]]: String(column.index) };
    ids.forEach(id => delete next[id]);
    const partner = pairOf(field).find(id => id !== field) as JournalSystemField;
    const found = columns.find(c => c.index !== column.index && c.detectedField === partner && !Object.values(next).includes(String(c.index)));
    return { ...next, [field]: String(column.index), ...(found && { [partner]: String(found.index) }) };
  }
  ids.forEach(id => delete next[id]);
  if (current.length === 0) return { ...next, [field ?? 'amount']: String(column.index) };
  const placed = [current[0], column];
  const direction = placed.find(isDirectionColumn);
  const reversed = direction ? direction === column : amountFieldOf(placed[0]) === 'creditAmount' || amountFieldOf(placed[1]) === 'debitAmount';
  const ordered = reversed ? [placed[1], placed[0]] : placed;
  const pair = direction ? ['drcr', 'amount'] : ['debitAmount', 'creditAmount'];
  return { ...next, [pair[0]]: String(ordered[0].index), [pair[1]]: String(ordered[1].index) };
}

/** 借貸金額還缺哪一個欄位；還沒放或已完整回傳 null */
export function missingAmountField(mapping: FieldMappingState): JournalSystemField | null {
  const field = AMOUNT_PAIRS.flat().find(id => mapping[id]);
  return (field && pairOf(field).find(id => !mapping[id])) || null;
}

/** 可以放兩張的格子，畫面上由前到後的順序；順序就是用途，例如傳票日期固定是「年度＋日期」 */
export const orderSlot = (ids: JournalSystemField[]): JournalSystemField[] => {
  if (ids.includes('drcr')) return AMOUNT_PAIRS.flat();
  return ids.includes('fiscalYear') ? ['fiscalYear', ...ids.filter(id => id !== 'fiscalYear')] : ids;
};

/** 依內容判斷這個檔案欄位適合一格裡的哪個位置；看不出來回傳 null */
function guessField(ids: JournalSystemField[], column: JournalColumn): JournalSystemField | null {
  if (ids.length < 2) return ids[0];
  if (ids.includes('fiscalYear')) return isYearColumn(column) ? 'fiscalYear' : 'date';
  if (ids.includes('subjectName')) return isCodeColumn(column) ? 'subject' : null;
  return null;
}

/** 某一格目前放了哪些檔案欄位，由前到後 */
export const columnsIn = (mapping: FieldMappingState, ids: JournalSystemField[], columns: JournalColumn[]): JournalColumn[] =>
  ids.flatMap(id => columns.filter(c => String(c.index) === mapping[id]));

/** 把檔案欄位從原本的位置拿掉；會計科目只剩名稱時改當主要欄位 */
export function removeColumn(mapping: FieldMappingState, index: number): FieldMappingState {
  const next = Object.fromEntries(Object.entries(mapping).filter(([, value]) => value !== String(index)));
  if (!next.subject && next.subjectName) {
    next.subject = next.subjectName;
    delete next.subjectName;
  }
  return next;
}

/** 把檔案欄位放進一格並自動排好前後；同一個位置已經有的會被換掉，回到未對應 */
export function placeColumn(mapping: FieldMappingState, columns: JournalColumn[], index: number, target: JournalSystemField[]): FieldMappingState {
  const column = columns.find(c => c.index === index);
  if (!column || target.some(id => mapping[id] === String(index))) return mapping;
  const next = removeColumn(mapping, index);
  if (target.includes('drcr')) return placeAmount(next, columns, column);
  const free = target.find(id => !next[id]);
  const field = guessField(target, column) ?? free ?? target[target.length - 1];
  const occupant = columns.find(c => String(c.index) === next[field]);
  // 代號後放時，先放的名稱讓到後面；其他情況同位置只能有一張
  if (occupant && free && field === 'subject' && !isCodeColumn(occupant)) next[free] = String(occupant.index);
  next[field] = String(index);
  return next;
}

/** 對調一格裡兩張的前後順序 */
export function swapColumns(mapping: FieldMappingState, ids: JournalSystemField[]): FieldMappingState {
  const [first, second] = ids.filter(id => mapping[id]);
  return second ? { ...mapping, [first]: mapping[second], [second]: mapping[first] } : mapping;
}

/** 兩張的內容看起來都比較適合對方的位置（例如日期排在年度前面） */
export function looksReversed(ids: JournalSystemField[], placed: JournalColumn[]): boolean {
  if (placed.length !== 2) return false;
  const [first, second] = placed;
  if (ids.includes('drcr')) return (!isDirectionColumn(first) && isDirectionColumn(second)) || (amountFieldOf(first) === 'creditAmount' && amountFieldOf(second) === 'debitAmount');
  if (ids.includes('subjectName')) return !isCodeColumn(first) && isCodeColumn(second);
  return guessField(ids, first) === ids[1] && guessField(ids, second) === ids[0];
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
