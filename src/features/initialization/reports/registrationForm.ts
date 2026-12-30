import { normalizeDateToIso } from '@/lib/utils';
import { SHARED_FIELD_KEYS, type InitializationState } from '../state/initializationReducer';
import {
  BUSINESS_TRANSCRIPT_CODE,
  COMMERCIAL_TRANSCRIPT_KEY,
  COMPANY_REGISTRATION_KEY,
  INVOICE_PERMIT_CODE,
  INVOICE_PURCHASE_CERT_KEY,
  REGISTRATION_ITEMS_CODE,
} from './registrationKeys';

export { isMaskedValue, lockedCoverValues, REGISTRATION_LOCKED_COVER_FIELDS } from '../state/initializationReducer';
/**
 * 三份會辨識的登記文件：「最新設立或變更登記事項表」是最早開始辨識的一份，
 * 它含有後面好幾頁都要重打的資料（公司基本資料、股本、董監事名單），辨識一次直接往後帶；
 * 商業登記抄本與統一發票購票證後來也加入，三份共用下方 IDENTIFIABLE_DOCS 的設定。
 */
export {
  BUSINESS_TRANSCRIPT_CODE,
  COMMERCIAL_TRANSCRIPT_KEY,
  COMPANY_REGISTRATION_KEY,
  INVOICE_PERMIT_CODE,
  INVOICE_PURCHASE_CERT_KEY,
  REGISTRATION_ITEMS_CODE,
} from './registrationKeys';

export const REGISTRATION_FORM_NO = 14;

/** 後端目前只有 114 年版的登記事項表欄位表，其餘年度一律回 0004，所以寫死不隨開帳年度變動 */
export const REGISTRATION_FORM_YEAR = 114;

/** 辨識 API（cit/identify）的檔案上限，與申報書上傳區一致；登記文件本身可傳到 10MB，只是超過就不辨識 */
export const IDENTIFY_MAX_SIZE_MB = 5;

/** 摘要卡要顯示的欄位；其餘約 70 個（增減資明細、被併購、所營事業、各種旗標）照存不顯示，開帳流程用不到 */
export const REGISTRATION_SUMMARY_GROUPS: { title: string; keys: string[] }[] = [
  { title: '公司基本資料', keys: ['NAME_ZH', 'HDR_TAX_ID', 'ADDR', 'REPRESENTATIVE', 'HDR_PHONE', 'APPROVED_ON'] },
  { title: '股本', keys: ['PAID_IN_CAPITAL', 'AUTHORIZED_CAPITAL', 'PAR_VALUE', 'TOTAL_SHARES'] },
];

/** 董事監察人名單（OFFICERS 區塊）在摘要卡的欄位順序 */
export const OFFICER_COLUMN_KEYS = ['ROW_TITLE', 'ROW_NAME', 'ROW_ID_NO', 'ROW_SHARES', 'ROW_ADDRESS'];

/** 登記類文件可以帶進 state.company 的欄位 */
export type CompanyPatchKey = keyof Pick<InitializationState['company'], 'taxId' | 'name' | 'representative' | 'address' | 'phone' | 'taxRegNo'>;

/** 登記表欄位 → state.company（未滿一年的 Step3CompanyInfo 與確認頁直接讀 company） */
export const REGISTRATION_TO_COMPANY: Record<string, CompanyPatchKey> = {
  HDR_TAX_ID: 'taxId',
  NAME_ZH: 'name',
  REPRESENTATIVE: 'representative',
  ADDR: 'address',
  HDR_PHONE: 'phone',
};

/**
 * 登記表欄位 → 封面（CIT_COVER）的共用公司識別欄位。寫進封面而不是留在登記表自己身上，有兩個理由：
 * 1. 封面是公司資料的主要入口，setReportFieldSynced 會把共用欄位再自動推播到其餘每一張報表；
 * 2. 滿一年那條路線的 Step3Cover 離開時會把封面欄位「原樣」寫回 state.company（含空值），
 *    只改 company 不改封面的話，使用者一離開封面就被清回空白。
 * 登記表沒有稅籍編號欄位，封面的 HDR_TAX_REG_NO 由統一發票購票證（formNo 16）帶入。
 */
export const REGISTRATION_TO_COVER: Record<string, string> = {
  HDR_TAX_ID: 'HDR_VAT_NO',
  NAME_ZH: 'HDR_COMPANY_NAME',
  REPRESENTATIVE: 'HDR_OWNER_NAME',
  ADDR: 'HDR_ADDRESS',
  HDR_PHONE: 'HDR_PHONE',
};

/**
 * 負責人的身分證字號與住居所不在登記表的固定欄位裡，而在董監事名單中「代表公司負責人」那一列
 * （姓名與 `REPRESENTATIVE` 相同）。封面這兩格原件常是遮蔽的（`F12617****`、`台北市*****`），
 * 登記表這一列才是完整資料。
 */
export const REGISTRATION_OFFICER_TO_COVER: Record<string, string> = {
  ROW_ID_NO: 'HDR_OWNER_ID',
  ROW_ADDRESS: 'HDR_OWNER_ADDRESS',
};

/** 登記表裡代表公司負責人那一列；找不到回 undefined */
export function representativeRow(report: InitializationState['reports'][string] | undefined): Record<string, { value: string | number }> | undefined {
  if (!report) return undefined;
  const name = String(report.fields.REPRESENTATIVE?.value ?? '').trim();
  if (!name) return undefined;
  return report.rows.find(row => String(row.ROW_NAME?.value ?? '').trim() === name);
}

/**
 * 把共用的公司識別欄位（這張表只有 HDR_PHONE）從辨識結果裡挑掉。
 * APPLY_IDENTIFIED_FORM 會以 aiFilled=true 寫入，而共用欄位會被 setReportFieldSynced 推播到每一張報表；
 * 讓 aiFilled 跟著散出去會使所有結算表誤判成「已辨識」而預設收合（見 useInitPaperStore 的 canCollapse），
 * 送出時也會被當成 AI 讀來的值。共用欄位改走 SET_REPORT_FIELD（aiFilled=false）另外寫。
 */
export function withoutSharedFields(values: Record<string, string | number>): Record<string, string | number> {
  return Object.fromEntries(Object.entries(values).filter(([key]) => !SHARED_FIELD_KEYS.has(key)));
}

/**
 * 登記事項表上的核准日期（APPROVED_ON）。它是「設立或最近一次變更登記」的核准日，
 * 老公司剛變更過登記也會是近期的日期，所以只拿來當預設值，不能當成設立日期。
 * 沒辨識過或格式解析不出來回 null。
 */
export function registrationApprovedDate(reports: InitializationState['reports']): Date | null {
  const iso = normalizeDateToIso(String(reports[COMPANY_REGISTRATION_KEY]?.fields.APPROVED_ON?.value ?? ''));
  return iso ? new Date(`${iso}T00:00:00`) : null;
}

/** 某份登記文件是否已經辨識過（重新整理後也要看得出來，所以由 state 推導而不是元件 state） */
export function hasRegistrationData(reports: InitializationState['reports'], reportKey: string = COMPANY_REGISTRATION_KEY): boolean {
  const report = reports[reportKey];
  if (!report) return false;
  return report.rows.length > 0 || Object.values(report.fields).some(field => field.value !== '' && field.value !== 0);
}

/**
 * 明細列的分組：同一份文件的各組列（登記表有被併購、所營事業、董監事名單、所代表法人四組；
 * 抄本有合夥人與營業項目兩組）在 identify 回傳裡是同一個扁平陣列，metadata 的 tableCode 又都是 null，
 * 只能靠各組獨有的 fieldCode 認。只留開帳用得到的那一組：ReportData.rows 是扁平陣列、
 * SET_REPORT_ROW_FIELD 用的是陣列索引，混在一起存會讓摘要卡上的「第 N 列」對到別組的列。
 */
export function pickRowsByKeys(rows: Record<string, string | number>[], matchKeys: string[]): Record<string, string | number>[] {
  return rows.filter(row => matchKeys.some(key => key in row));
}

/** 摘要卡裡的明細列區塊（登記事項表的董監事名單、商業登記抄本的合夥人） */
export interface DocRowSection {
  title: string;
  /** 顯示欄位與順序 */
  columnKeys: string[];
  /** 用來從扁平的 rows 裡認出這一組的欄位碼（見 pickRowsByKeys） */
  matchKeys: string[];
  addLabel: string;
  /** 摘要卡底部的補充說明 */
  note?: string;
}

/** 一份會辨識的登記文件的完整設定：辨識、帶入、摘要卡三件事都讀這裡 */
export interface IdentifiableDocSpec {
  /** registrationDocs.ts 的 RegistrationDoc.code */
  docCode: string;
  /** identify 回傳的 formCode，同時也是存進 state.reports 的 key */
  formCode: string;
  /** metadata 文件編號 */
  formNo: number;
  /** metadata 年度；三份目前都只有 114 年版 */
  formYear: number;
  /** 文件欄位 → 封面欄位（只補空白，見 applyToCover） */
  toCover: Record<string, string>;
  /** 文件欄位 → state.company（只補空白，見 applyToCompany） */
  toCompany: Record<string, CompanyPatchKey>;
  /** 與付款資料比對公司是否同一間時，這份文件上的統編與名稱欄位碼 */
  identity: { taxId: string; companyName: string };
  summaryGroups: { title: string; keys: string[] }[];
  /** 只有股份有限公司才有的欄位，有限公司不顯示（見 summaryGroupsFor） */
  shareOnlyKeys?: string[];
  /** 要換掉 metadata 名稱的欄位標籤 */
  labels?: Record<string, string>;
  /** 沒填就擋住登記文件頁「下一頁」的欄位 */
  requiredKeys: string[];
  /** 文件欄位 ← 付款資料：欄位空白時先帶入 */
  fromPayment: Record<string, keyof InitializationState['payment']>;
  rowSection?: DocRowSection;
  /** 摘要卡底部固定要講的那句（資料會帶去哪裡） */
  summaryNote: string;
}

/** 公司登記事項表（formNo 14）。欄位對應沿用上方既有的常數，行為與加入另外兩份文件之前完全相同 */
const COMPANY_REGISTRATION_SPEC: IdentifiableDocSpec = {
  docCode: REGISTRATION_ITEMS_CODE,
  formCode: COMPANY_REGISTRATION_KEY,
  formNo: REGISTRATION_FORM_NO,
  formYear: REGISTRATION_FORM_YEAR,
  toCover: REGISTRATION_TO_COVER,
  toCompany: REGISTRATION_TO_COMPANY,
  identity: { taxId: 'HDR_TAX_ID', companyName: 'NAME_ZH' },
  summaryGroups: REGISTRATION_SUMMARY_GROUPS,
  shareOnlyKeys: ['AUTHORIZED_CAPITAL', 'PAR_VALUE', 'TOTAL_SHARES'],
  labels: { AUTHORIZED_CAPITAL: '登記資本額（元）' },
  requiredKeys: ['HDR_TAX_ID', 'NAME_ZH', 'REPRESENTATIVE', 'ADDR'],
  fromPayment: { HDR_TAX_ID: 'taxId', NAME_ZH: 'companyName', REPRESENTATIVE: 'representative', ADDR: 'address' },
  rowSection: {
    title: '董事監察人名單',
    columnKeys: OFFICER_COLUMN_KEYS,
    // 被併購（ROW_TARGET_NAME）、所營事業（ROW_BIZ_CODE）、所代表法人（ROW_ENTITY_NAME）都不含這兩個欄位
    matchKeys: ['ROW_TITLE', 'ROW_NAME'],
    addLabel: '新增一位董監事',
    note: '名單僅含董監事，其餘股東請於投資人明細表補齊。',
  },
  summaryNote: '這些資料會自動帶入後面的公司資料與投資人明細表，之後仍可修改。',
};

/** 商業登記抄本（formNo 15）。商號（獨資、合夥）沒有登記事項表，公司基本資料與合夥人名單靠這一份 */
const COMMERCIAL_TRANSCRIPT_SPEC: IdentifiableDocSpec = {
  docCode: BUSINESS_TRANSCRIPT_CODE,
  formCode: COMMERCIAL_TRANSCRIPT_KEY,
  formNo: 15,
  formYear: 114,
  toCover: {
    TAX_ID: 'HDR_VAT_NO',
    BUSINESS_NAME: 'HDR_COMPANY_NAME',
    ADDRESS: 'HDR_ADDRESS',
    RESPONSIBLE_PERSON: 'HDR_OWNER_NAME',
  },
  toCompany: {
    TAX_ID: 'taxId',
    BUSINESS_NAME: 'name',
    ADDRESS: 'address',
    RESPONSIBLE_PERSON: 'representative',
  },
  identity: { taxId: 'TAX_ID', companyName: 'BUSINESS_NAME' },
  summaryGroups: [
    { title: '商業基本資料', keys: ['BUSINESS_NAME', 'TAX_ID', 'ADDRESS', 'RESPONSIBLE_PERSON', 'ORGANIZATION', 'REGISTRATION_STATUS'] },
    { title: '登記與資本額', keys: ['ESTABLISHED_ON', 'LAST_APPROVED_ON', 'LAST_APPROVAL_DOC_NO', 'CAPITAL', 'RESPONSIBLE_CAPITAL'] },
  ],
  requiredKeys: ['TAX_ID', 'BUSINESS_NAME', 'RESPONSIBLE_PERSON', 'ADDRESS'],
  fromPayment: { TAX_ID: 'taxId', BUSINESS_NAME: 'companyName', RESPONSIBLE_PERSON: 'representative', ADDRESS: 'address' },
  rowSection: {
    title: '合夥人',
    columnKeys: ['ROW_PARTNER_NAME', 'ROW_CAPITAL'],
    // 另一組列是營業項目（ROW_BIZ_CODE／ROW_BIZ_NAME），開帳用不到
    matchKeys: ['ROW_PARTNER_NAME'],
    addLabel: '新增一位合夥人',
  },
  summaryNote: '這些資料會自動帶入後面的公司資料與負責人頁，之後仍可修改。',
};

/** 統一發票購票證（formNo 16）。它是封面「稅籍編號」唯一的辨識來源 */
const INVOICE_PURCHASE_CERT_SPEC: IdentifiableDocSpec = {
  docCode: INVOICE_PERMIT_CODE,
  formCode: INVOICE_PURCHASE_CERT_KEY,
  formNo: 16,
  formYear: 114,
  toCover: {
    TAX_ID: 'HDR_VAT_NO',
    TAX_REG_NO: 'HDR_TAX_REG_NO',
    BUSINESS_NAME: 'HDR_COMPANY_NAME',
    REPRESENTATIVE: 'HDR_OWNER_NAME',
    ADDRESS: 'HDR_ADDRESS',
  },
  toCompany: {
    TAX_ID: 'taxId',
    TAX_REG_NO: 'taxRegNo',
    BUSINESS_NAME: 'name',
    REPRESENTATIVE: 'representative',
    ADDRESS: 'address',
  },
  identity: { taxId: 'TAX_ID', companyName: 'BUSINESS_NAME' },
  summaryGroups: [{ title: '購票證資料', keys: ['BUSINESS_NAME', 'TAX_ID', 'TAX_REG_NO', 'REPRESENTATIVE', 'ADDRESS', 'EFFECTIVE_ON'] }],
  requiredKeys: ['TAX_ID', 'BUSINESS_NAME', 'TAX_REG_NO', 'REPRESENTATIVE', 'ADDRESS'],
  fromPayment: { TAX_ID: 'taxId', BUSINESS_NAME: 'companyName', REPRESENTATIVE: 'representative', ADDRESS: 'address' },
  summaryNote: '這些資料會自動帶入後面的公司資料，稅籍編號也會補進申報書封面，之後仍可修改。',
};

/** 會辨識的登記文件（key 為 RegistrationDoc.code）。要新增可辨識文件只需在這裡加一筆 */
export const IDENTIFIABLE_DOCS: Record<string, IdentifiableDocSpec> = {
  [REGISTRATION_ITEMS_CODE]: COMPANY_REGISTRATION_SPEC,
  [BUSINESS_TRANSCRIPT_CODE]: COMMERCIAL_TRANSCRIPT_SPEC,
  [INVOICE_PERMIT_CODE]: INVOICE_PURCHASE_CERT_SPEC,
};

export function getIdentifiableDoc(docCode: string): IdentifiableDocSpec | undefined {
  return IDENTIFIABLE_DOCS[docCode];
}

/** 摘要卡要顯示的欄位；有限公司去掉股份有限公司才有的 */
export function summaryGroupsFor(spec: IdentifiableDocSpec, isLimited: boolean): IdentifiableDocSpec['summaryGroups'] {
  if (!isLimited || !spec.shareOnlyKeys) return spec.summaryGroups;
  return spec.summaryGroups.map(group => ({ ...group, keys: group.keys.filter(key => !spec.shareOnlyKeys?.includes(key)) }));
}

/**
 * 有限公司的登記表只印一格「資本總額」，後端辨識成 AUTHORIZED_CAPITAL、不會有 PAID_IN_CAPITAL。
 * 畫面上有限公司只留實收資本額，所以把值補過去，否則辨識完會是空白。
 */
export function withLimitedCapital(values: Record<string, string | number>): Record<string, string | number> {
  if (values.PAID_IN_CAPITAL || !values.AUTHORIZED_CAPITAL) return values;
  return { ...values, PAID_IN_CAPITAL: values.AUTHORIZED_CAPITAL };
}

/** 必填但還空白的欄位碼 */
export function missingRequiredKeys(spec: IdentifiableDocSpec, reports: InitializationState['reports']): string[] {
  const fields = reports[spec.formCode]?.fields ?? {};
  return spec.requiredKeys.filter(key => String(fields[key]?.value ?? '').trim() === '');
}
