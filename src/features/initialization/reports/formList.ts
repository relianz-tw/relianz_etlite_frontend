import type { OrgType, SettlementReportId } from '../state/initializationReducer';

/** 西元年換算民國年的差值 */
const ROC_YEAR_OFFSET = 1911;

export interface FormListItem {
  /** metadata API 的文件編號（1–13、17、18；14–16 為登記文件，見 registrationForm.ts） */
  formNo: number;
  formCode: SettlementReportId;
  title: string;
  /** 營業稅（401／403）以開帳年為 metadata 年度，營所稅則為開帳年 -1 */
  taxType: 'cit' | 'vat';
  /** 沒有該項目時可略過，供「請先備齊文件」清單標註「（如有）」 */
  optional?: boolean;
}

/** 15 份開帳文件，順序即 formNo；封面（formNo 1）併入步驟 3，其餘為步驟 4 逐頁核對（營所稅各表依 formNo 排，營業稅 401／403 依期別展開） */
export const FORM_LIST: FormListItem[] = [
  { formNo: 1, formCode: 'CIT_COVER', title: '營利事業所得稅結算申報書封面', taxType: 'cit' },
  { formNo: 2, formCode: 'CIT_INCOME_TAX', title: '損益及稅額計算表', taxType: 'cit' },
  { formNo: 3, formCode: 'CIT_AMT', title: '營利事業所得基本稅額申報表', taxType: 'cit' },
  { formNo: 4, formCode: 'CIT_BALANCE_SHEET', title: '資產負債表', taxType: 'cit' },
  { formNo: 5, formCode: 'CIT_INVESTORS', title: '營利事業投資人明細及分配盈餘表', taxType: 'cit' },
  { formNo: 6, formCode: 'CIT_UE', title: '未分配盈餘申報書', taxType: 'cit' },
  { formNo: 7, formCode: 'CIT_WH_RECON', title: '各類給付扣繳、股利憑單金額與申報金額調節表', taxType: 'cit', optional: true },
  { formNo: 8, formCode: 'CIT_PROPERTY', title: '財產目錄', taxType: 'cit', optional: true },
  { formNo: 9, formCode: 'CIT_SHAREHOLDERS', title: '股東名簿', taxType: 'cit' },
  { formNo: 10, formCode: 'CIT_UNAMORTIZED', title: '未攤銷費用明細表', taxType: 'cit', optional: true },
  { formNo: 11, formCode: 'VAT_401', title: '營業人銷售額與稅額申報書（401）', taxType: 'vat' },
  { formNo: 12, formCode: 'VAT_403', title: '營業人銷售額與稅額申報書（403）', taxType: 'vat' },
  { formNo: 13, formCode: 'CIT_WH_RETURN', title: '各類所得扣繳暨免扣繳憑單申報書', taxType: 'cit', optional: true },
  { formNo: 17, formCode: 'CIT_DIVIDEND_RETURN', title: '股利憑單申報書', taxType: 'cit', optional: true },
  { formNo: 18, formCode: 'CIT_SHARE_TRANSFER', title: '股份轉讓通報表', taxType: 'cit', optional: true },
];

export function getFormItem(formCode: SettlementReportId): FormListItem {
  const item = FORM_LIST.find(f => f.formCode === formCode);
  if (!item) throw new Error(`FORM_LIST 找不到 formCode：${formCode}`);
  return item;
}

/**
 * 目前可開帳的年度（民國年）。5/31 前仍算去年、6/1 起算今年
 * （例：2026-10-13 → 2026，即民國 115 年；2026-03-01 → 2025，即民國 114 年）
 */
export function getCurrentOpenYear(now: Date = new Date()): number {
  const isAfterJune = now.getMonth() >= 5; // getMonth() 5 = 6 月
  return (isAfterJune ? now.getFullYear() : now.getFullYear() - 1) - ROC_YEAR_OFFSET;
}

/**
 * 開帳年度可選項目（民國年）：
 * 6/1–12/31 只能開今年；1/1–5/31 去年的申報期尚未結束，可選去年或今年。
 */
export function getOpenYearOptions(now: Date = new Date()): number[] {
  const current = getCurrentOpenYear(now);
  const isAfterJune = now.getMonth() >= 5;
  return isAfterJune ? [current] : [current, current + 1];
}

/** 測試用：有模擬日期（YYYY-MM-DD）時以它代替系統日期，否則用系統當下時間 */
export function resolveToday(simulatedDate: string | null): Date {
  return simulatedDate ? new Date(`${simulatedDate}T00:00:00`) : new Date();
}

/** 民國年轉西元年，供畫面顯示「2026 年（民國 115）」 */
export function toGregorianYear(rocYear: number): number {
  return rocYear + ROC_YEAR_OFFSET;
}

/** 西元年轉民國年（如文件上的核准設立日期換成設立年度） */
export function toRocYear(gregorianYear: number): number {
  return gregorianYear - ROC_YEAR_OFFSET;
}

/** 尚未辨識時某表預設撈的 metadata 年度：營所稅為開帳年 -1（前一年度結算），營業稅 401／403 為開帳年 */
export function getDefaultFormYear(formCode: SettlementReportId, openYear: number): number {
  return getFormItem(formCode).taxType === 'vat' ? openYear : openYear - 1;
}

/**
 * 步驟 4 的營所稅各表順序（封面已併入步驟 3、401／403 依期別另外展開，故皆排除）。
 * 完整的逐頁清單見 reports/reportPages.ts buildReportPages。
 */
export const CIT_PAGE_ORDER: SettlementReportId[] = FORM_LIST.filter(f => f.taxType === 'cit' && f.formCode !== 'CIT_COVER').map(f => f.formCode);

/** 組織型態顯示名稱（步驟 2 選項、確認頁共用） */
export const ORG_TYPE_LABEL: Record<Exclude<OrgType, null>, string> = {
  share: '股份有限公司',
  limited: '有限公司',
  sole: '獨資商號',
  partnership: '合夥商號',
};

/**
 * 組織型態 → 損益表 ORG_KIND 組的欄位代碼。
 * 這幾格是開帳流程依公司名稱推出組織型態後自動勾的，不是使用者在損益表上填的，
 * 判斷「這份文件有沒有資料」時要排除（見 requiredDocs 的 hasOwnData）。
 */
export const ORG_TYPE_FIELD: Record<Exclude<OrgType, null>, string> = {
  share: 'ORG_1_SHARE',
  limited: 'ORG_2_LIMITED',
  sole: 'ORG_6_SOLE',
  partnership: 'ORG_5_PARTNERSHIP',
};

/** 獨資或合夥（無股東名簿與未分配盈餘申報書，改填負責人／合夥人資料） */
export function isSoleOrPartnership(orgType: OrgType): boolean {
  return orgType === 'sole' || orgType === 'partnership';
}

/** 判斷文件是否需要時用到的開帳資訊（設立年度只有公司會問） */
export interface FormApplicableContext {
  /** 開帳年度（民國） */
  openYear?: number | null;
  /** 公司的設立年度（民國） */
  establishYear?: number | null;
}

/**
 * 該文件對此組織型態是否需要：
 * - 股東名簿：不是逐頁核對的文件（公司改成上傳檔案）
 * - 前一年度未分配盈餘申報書：只有公司才有；開帳年度的前一年就是設立年度時沒有前一年度可申報，不顯示；獨資、合夥不用
 * - 股份轉讓通報表：只有股份有限公司與合夥商號要
 * - 其他營所稅文件（含基本稅額申報表）：各組織型態都要
 */
export function isFormApplicable(formCode: SettlementReportId, orgType: OrgType, ctx: FormApplicableContext = {}): boolean {
  if (formCode === 'CIT_SHAREHOLDERS') return false;
  if (formCode === 'CIT_SHARE_TRANSFER') return orgType === 'share' || orgType === 'partnership';
  if (formCode === 'CIT_UE') {
    if (isSoleOrPartnership(orgType)) return false;
    return !(ctx.openYear != null && ctx.establishYear != null && ctx.establishYear === ctx.openYear - 1);
  }
  return true;
}
