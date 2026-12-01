import { CIT_PAGE_ORDER, getDefaultFormYear, getFormItem, isFormApplicable } from './formList';
import type { OrgType, ReportData, SettlementReportId } from '../state/initializationReducer';

/** 西元年換算民國年的差值 */
const ROC_YEAR_OFFSET = 1911;

/** 營業稅雙月期別的起始月（1-2、3-4、5-6、7-8、9-10、11-12 月） */
const PHASES = [1, 3, 5, 7, 9, 11];

export type VatFormCode = 'VAT_401' | 'VAT_403';

/**
 * 步驟 4 的一個頁面。營所稅各表的 key 即 formCode；營業稅依期別一期一頁，key 為 `VAT:115-3`（民國年-期別起始月），
 * 每一期使用者擇一填 401 或 403（見 state.vatChoices），兩種申報書的資料各自存在 `VAT_401:115-3`／`VAT_403:115-3`。
 */
export interface ReportPageSpec {
  key: string;
  /** 營所稅為該表 formCode；營業稅期別頁僅為占位的 VAT_401，實際用哪一種看 state.vatChoices（使用者擇一，預設 401） */
  formCode: SettlementReportId;
  /** 該頁 metadata 年度：營業稅為期別所屬民國年，營所稅為預設年度（辨識後以 state.reportYears 為準） */
  taxYear: number;
  /** 僅營業稅期別頁有 */
  period?: { rocYear: number; phase: number };
  required: boolean;
  /**
   * 不是要核對的文件，而是一張說明頁。目前只有 vatIntro（營業稅開始頁，排在第一期之前）。
   * 它排在步驟內而不是另開一個 STEP，因為營業稅各期都住在 currentReportIndex 裡，
   * 另開步驟會讓 stepRank（step × 1000 + reportIndex）的大小順序反過來，maxVisited 就不準了。
   * 所有「逐頁資料」的推導（備齊清單、送出、未填提醒）都要先用 isIntroPage 把它排除。
   */
  kind?: 'vatIntro';
}

/** 營業稅開始頁的頁面 key */
export const VAT_INTRO_KEY = 'VAT_INTRO';

/** 這一頁是說明頁而不是要填的文件 */
export function isIntroPage(spec: ReportPageSpec | undefined): boolean {
  return spec?.kind !== undefined;
}

export interface VatPeriod {
  rocYear: number;
  phase: number;
  required: boolean;
}

/** 營業稅期別頁的 key */
export function getVatPageKey(rocYear: number, phase: number): string {
  return `VAT:${rocYear}-${phase}`;
}

/** 某一期選定的申報書（401 或 403）實際存放資料的 state.reports key */
export function getVatReportKey(formCode: VatFormCode, period: { rocYear: number; phase: number }): string {
  return `${formCode}:${period.rocYear}-${period.phase}`;
}

/** 解析一頁實際使用的申報書與資料 key：營業稅期別頁依使用者選擇的 401／403（預設 401）；其餘頁固定 */
export function resolveReportPage(spec: ReportPageSpec, vatChoices: Record<string, VatFormCode>): { formCode: SettlementReportId; reportKey: string } {
  if (!spec.period) return { formCode: spec.formCode, reportKey: spec.key };
  const formCode = vatChoices[spec.key] ?? 'VAT_401';
  return { formCode, reportKey: getVatReportKey(formCode, spec.period) };
}

/** 頁面的顯示名稱（確認頁未填清單用）：營所稅為文件名稱，營業稅為「401・民國…期別」 */
export function getPageLabel(spec: ReportPageSpec, vatChoices: Record<string, VatFormCode>): string {
  const { formCode } = resolveReportPage(spec, vatChoices);
  if (spec.period) return `${formCode === 'VAT_403' ? '403' : '401'}・${formatPeriodLabel(spec.period.rocYear, spec.period.phase)}`;
  return getFormItem(formCode).title;
}

/** 「民國 115 年 03–04 月」 */
export function formatPeriodLabel(rocYear: number, phase: number): string {
  return `民國 ${rocYear} 年 ${String(phase).padStart(2, '0')}–${String(phase + 1).padStart(2, '0')} 月`;
}

/**
 * 依開帳年度、開帳基準日與進入日，算出要逐期上傳的 401 期別：
 * - 起點是開帳基準日「所在的那一期」（含），基準日之前已結束的期別不需要；
 * - 終點是進入日之前「已結束」的最後一期，進行中與尚未開始的不出現；
 * - 開帳年度內的期別必填，之後年度的選填；
 * - 尚未選開帳基準日（空字串）時不列任何期別。
 */
export function buildVatPeriods(openYear: number, baseDate: string, today: Date): VatPeriod[] {
  if (!baseDate) return [];
  const base = new Date(`${baseDate}T00:00:00`);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const periods: VatPeriod[] = [];
  for (let rocYear = openYear; rocYear <= t.getFullYear() - ROC_YEAR_OFFSET; rocYear++) {
    const gregorianYear = rocYear + ROC_YEAR_OFFSET;
    for (const phase of PHASES) {
      // new Date(y, m, 0) 是「第 m 個月（1-based）的最後一天」，期別第二個月為 phase + 1，故這裡取到該期結束日
      const end = new Date(gregorianYear, phase + 1, 0);
      // 結束日早於基準日 → 基準日之前的期別；今天尚未超過結束日 → 進行中或未開始
      if (end < base || t <= end) continue;
      periods.push({ rocYear, phase, required: rocYear === openYear });
    }
  }
  return periods;
}

/**
 * 步驟 4 要逐頁核對的所有頁面，順序：營所稅各表 → 營業稅開始頁 → 營業稅各期（由舊到新，每期擇一填 401 或 403）。
 * 沒有任何營業稅期別時（未滿一年、尚未選開帳基準日）連開始頁也不放。
 */
export function buildReportPages({ openYear, baseDate, today, orgType = null, establishYear = null }: { openYear: number; baseDate: string; today: Date; orgType?: OrgType; establishYear?: number | null }): ReportPageSpec[] {
  const cit: ReportPageSpec[] = CIT_PAGE_ORDER.filter(formCode => isFormApplicable(formCode, orgType, { openYear, establishYear })).map(formCode => ({
    key: formCode,
    formCode,
    taxYear: getDefaultFormYear(formCode, openYear),
    required: false,
  }));

  const vat: ReportPageSpec[] = buildVatPeriods(openYear, baseDate, today).map(p => ({
    key: getVatPageKey(p.rocYear, p.phase),
    formCode: 'VAT_401',
    taxYear: p.rocYear,
    period: { rocYear: p.rocYear, phase: p.phase },
    required: p.required,
  }));
  if (vat.length === 0) return cit;

  const vatIntro: ReportPageSpec = { key: VAT_INTRO_KEY, formCode: 'VAT_401', taxYear: openYear, required: false, kind: 'vatIntro' };
  return [...cit, vatIntro, ...vat];
}

/** 依年度分組描述期別，如「民國 114 年 1–2、3–4 月；民國 115 年 1–2 月」 */
export function describePeriods(specs: ReportPageSpec[]): string {
  const byYear = new Map<number, string[]>();
  for (const spec of specs) {
    if (!spec.period) continue;
    const list = byYear.get(spec.period.rocYear) ?? [];
    // 月份補零，與文件頁的期別標示（formatPeriodLabel）一致
    list.push(`${String(spec.period.phase).padStart(2, '0')}–${String(spec.period.phase + 1).padStart(2, '0')}`);
    byYear.set(spec.period.rocYear, list);
  }
  return Array.from(byYear, ([year, list]) => `民國 ${year} 年 ${list.join('、')} 月`).join('；');
}

/**
 * 某份資料是否「有資料」：除了自動帶入或跨文件同步的 HDR_ 識別欄位外，有任何非空且非 0 的欄位值，或有明細列。
 * 必填頁用它判斷能不能前進（上傳辨識成功或手填皆算）；reportKey 為實際存放資料的 key（見 resolveReportPage）。
 *
 * options 用來放寬判準，兩個都不給時行為與原本完全相同：
 * - ignoreFieldKeys：額外不列入計算的欄位（如開帳流程自動勾選的組織種類）
 * - ignoreAiFilled：連 aiFilled 的欄位與明細列也不算（文件備齊清單用，見 requiredDocs 的 hasOwnData）
 */
export function isPageFilled(
  reports: Record<string, ReportData>,
  reportKey: string,
  options: { ignoreFieldKeys?: string[]; ignoreAiFilled?: boolean } = {},
): boolean {
  const report = reports[reportKey];
  if (!report) return false;
  const { ignoreFieldKeys = [], ignoreAiFilled = false } = options;
  const counts = (field: ReportData['fields'][string]) => field.value !== '' && field.value !== 0 && !(ignoreAiFilled && field.aiFilled);
  // 表格預設會有一列空白列，整列都沒填不算有資料
  if (report.rows.some(row => Object.entries(row).some(([key, field]) => !key.startsWith('__') && counts(field)))) return true;
  return Object.entries(report.fields).some(([key, field]) => !key.startsWith('HDR_') && !ignoreFieldKeys.includes(key) && counts(field));
}
