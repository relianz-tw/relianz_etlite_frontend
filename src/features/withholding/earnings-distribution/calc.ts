import type { AmountUnit, CompanyInfo, DetailRow, DistributionRecord, GroupDraft, GroupKey, Person } from './types';

/** 法定盈餘公積提列比率（以盈餘金額計算） */
export const RESERVE_RATE = 0.1;
/** 所得稅法第 66 條之 9：未分配盈餘加徵稅率 */
export const UNDISTRIBUTED_TAX_RATE = 0.05;

export const GROUP_ROLE: Record<GroupKey, string> = {
  directors: '董事',
  supervisors: '監察人',
  shareholders: '股東',
  parent: '母公司',
  employees: '員工',
};

export const GROUP_ORDER: GroupKey[] = ['directors', 'supervisors', 'shareholders', 'parent', 'employees'];

export function emptyGroup(): GroupDraft {
  return { enabled: false, split: 'auto', unit: 'amount', total: 0, amounts: {}, picked: [] };
}

/** 單位換算：百分比以「盈餘金額」為基準 */
export function toAmount(unit: AmountUnit, value: number, earnings: number): number {
  return unit === 'percent' ? Math.round((earnings * value) / 100) : value;
}

/** 依持股比例拆分總額；最後一人補差額，確保各人加總恰等於總額 */
export function splitByShare(total: number, people: Person[]): number[] {
  const shareSum = people.reduce((sum, p) => sum + (p.sharePercent ?? 0), 0);
  if (shareSum <= 0) return people.map(() => 0);
  let used = 0;
  return people.map((p, i) => {
    if (i === people.length - 1) return total - used;
    const part = Math.round((total * (p.sharePercent ?? 0)) / shareSum);
    used += part;
    return part;
  });
}

/** 群組的名單：員工只取已選的人 */
export function groupPeople(key: GroupKey, company: CompanyInfo, draft: GroupDraft): Person[] {
  switch (key) {
    case 'directors':
      return company.directors;
    case 'supervisors':
      return company.supervisors;
    case 'shareholders':
      return company.shareholders;
    case 'parent':
      return [company.parent];
    case 'employees':
      return company.employees.filter(e => draft.picked.includes(e.id));
  }
}

/** 董事、股東且持股皆為 0（開帳未填）時，無法按持股自動分配 */
export function canAutoSplit(key: GroupKey, company: CompanyInfo): boolean {
  if (key !== 'directors' && key !== 'shareholders') return false;
  const list = key === 'directors' ? company.directors : company.shareholders;
  return list.some(p => (p.sharePercent ?? 0) > 0);
}

/** 單一群組展開成逐人金額 */
export function groupRows(key: GroupKey, company: CompanyInfo, draft: GroupDraft): DetailRow[] {
  const people = groupPeople(key, company, draft);
  const auto = draft.split === 'auto' && (key === 'directors' || key === 'shareholders');
  const autoAmounts = auto ? splitByShare(toAmount(key === 'directors' ? draft.unit : 'amount', draft.total, company.earnings), people) : [];
  return people.map((p, i) => ({
    groupKey: key,
    role: GROUP_ROLE[key],
    personId: p.id,
    name: p.name,
    note: p.note,
    amount: auto ? autoAmounts[i] : toAmount(key === 'supervisors' ? draft.unit : 'amount', draft.amounts[p.id] ?? 0, company.earnings),
  }));
}

/** 全部已加入群組的逐人明細（保留盈餘時為空） */
export function buildDetails(company: CompanyInfo, record: DistributionRecord): DetailRow[] {
  if (record.mode !== 'distribute') return [];
  return GROUP_ORDER.filter(k => record.groups[k].enabled).flatMap(k => groupRows(k, company, record.groups[k]));
}

export interface Totals {
  reserve: number;
  distributable: number;
  allocated: number;
  /** 仍可分配餘額；負數代表超額 */
  remaining: number;
  /** 未分配部分（視為保留）的加徵稅額試算 */
  leftoverTax: number;
}

export function computeTotals(company: CompanyInfo, details: DetailRow[]): Totals {
  const reserve = Math.round(company.earnings * RESERVE_RATE);
  const distributable = company.earnings - reserve;
  const allocated = details.reduce((sum, d) => sum + d.amount, 0);
  const remaining = distributable - allocated;
  return { reserve, distributable, allocated, remaining, leftoverTax: Math.round(Math.max(remaining, 0) * UNDISTRIBUTED_TAX_RATE) };
}

/** 內容簽章：用來判斷分配內容有沒有被改過（改過則簽名作廢） */
export function contentKey(record: DistributionRecord): string {
  return JSON.stringify({ mode: record.mode, groups: record.groups });
}

/** 金額顯示：NT$ 1,234,567 */
export function fmtNt(n: number): string {
  return `NT$ ${Math.round(n).toLocaleString('en-US')}`;
}
