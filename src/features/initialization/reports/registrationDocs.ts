import type { OrgType } from '../state/initializationReducer';
import { BUSINESS_TRANSCRIPT_CODE, INVOICE_PERMIT_CODE, REGISTRATION_ITEMS_CODE } from './registrationKeys';

export interface RegistrationDoc {
  /** 文件類型代碼（後端上傳 API 上線後作為 docType） */
  code: string;
  title: string;
  /** 標題下方的補充說明，只有需要交代「什麼情況才要傳」的文件才給 */
  hint?: string;
  /** 上傳後會跑欄位辨識並把資料帶往後面的頁面；哪幾份、帶去哪裡見 registrationForm.ts 的 IDENTIFIABLE_DOCS */
  identifiable?: boolean;
  /** 沒有這份文件可以不傳；只有合夥契約是選填（與 FORM_LIST.optional 同一種標法） */
  optional?: boolean;
}

const APPROVAL_LETTER: RegistrationDoc = { code: 'APPROVAL_LETTER', title: '最新設立或變更核准函' };
const REGISTRATION_ITEMS: RegistrationDoc = { code: REGISTRATION_ITEMS_CODE, title: '最新設立或變更登記事項表', identifiable: true };
const INVOICE_PERMIT: RegistrationDoc = { code: INVOICE_PERMIT_CODE, title: '最新統一發票購票證或國稅局核准公文', identifiable: true };
const BUSINESS_TRANSCRIPT: RegistrationDoc = { code: BUSINESS_TRANSCRIPT_CODE, title: '最新設立或變更商業抄本', identifiable: true };
const ARTICLES: RegistrationDoc = { code: 'ARTICLES', title: '最新公司章程' };
const SHAREHOLDER_LIST: RegistrationDoc = { code: 'SHAREHOLDER_LIST', title: '股東名簿' };
export const PARTNERSHIP_AGREEMENT_CODE = 'PARTNERSHIP_AGREEMENT';
/** 唯一的選填文件：清單上分不出獨資或合夥，有沒有這份就是判準，獨資本來就不會有 */
const PARTNERSHIP_AGREEMENT: RegistrationDoc = { code: PARTNERSHIP_AGREEMENT_CODE, title: '最新合夥契約', optional: true };

/** 依組織型態列出需要客戶上傳的登記文件（公司看登記事項表、章程；行號看商業抄本，合夥另加合夥契約） */
export function getRegistrationDocs(orgType: OrgType): RegistrationDoc[] {
  switch (orgType) {
    case 'sole':
      return [APPROVAL_LETTER, BUSINESS_TRANSCRIPT, INVOICE_PERMIT];
    case 'partnership':
      return [APPROVAL_LETTER, BUSINESS_TRANSCRIPT, PARTNERSHIP_AGREEMENT, INVOICE_PERMIT];
    default:
      return companyRegistrationDocs(orgType === 'share');
  }
}

/** 公司（股份有限、有限）共通的四份 */
const COMPANY_BASE_DOCS: RegistrationDoc[] = [APPROVAL_LETTER, REGISTRATION_ITEMS, ARTICLES, INVOICE_PERMIT];

/**
 * 公司要備的登記文件。股東名簿不逐頁核對、直接上傳檔案，但只有股份有限公司才要——
 * 有限公司的股東就記在登記事項表上，不會另外做一份名簿。
 */
export function companyRegistrationDocs(isShare: boolean): RegistrationDoc[] {
  return isShare ? [...COMPANY_BASE_DOCS, SHAREHOLDER_LIST] : COMPANY_BASE_DOCS;
}

/**
 * 商號（獨資、合夥）要備的四份。上傳頁只知道是不是商號、分不出獨資或合夥，
 * 所以合夥契約排在最後、標題標明「如為合夥」並附說明，有沒有上傳就是判定合夥的唯一依據。
 * 第五項「負責人及合夥人基本資料」是表單不是檔案，走獨立的負責人頁。
 */
export const BUSINESS_REGISTRATION_DOCS: RegistrationDoc[] = [
  APPROVAL_LETTER,
  BUSINESS_TRANSCRIPT,
  INVOICE_PERMIT,
  {
    ...PARTNERSHIP_AGREEMENT,
    title: '最新合夥契約（如為合夥）',
    hint: '獨資不需要這份。上傳後系統會把組織型態改為合夥商號，負責人頁才會出現合夥人欄位。',
  },
];

/** 還不知道是公司還是商號時（跳過統編查詢）列出的全部文件，使用者上傳自己有的即可 */
export const ALL_REGISTRATION_DOCS: RegistrationDoc[] = [
  APPROVAL_LETTER,
  REGISTRATION_ITEMS,
  ARTICLES,
  SHAREHOLDER_LIST,
  BUSINESS_TRANSCRIPT,
  PARTNERSHIP_AGREEMENT,
  INVOICE_PERMIT,
];

/** 公司或商號；還沒有公司名稱時為 null（兩組文件都還不能確定） */
export type EntityKind = 'company' | 'business';

/**
 * 依公司名稱判斷是公司還是商號。「股份有限公司」也含有「有限公司」，所以一個判斷就夠；
 * 名稱不含這四個字的（如「順祥商行」）一律當商號。
 */
export function classifyEntity(companyName: string): EntityKind | null {
  const name = companyName.trim();
  if (!name) return null;
  return name.includes('有限公司') ? 'company' : 'business';
}

/** 是不是有限公司：先看公司名稱，名稱判斷不出來才看使用者選的組織型態；都還不知道時回 false */
export function isLimitedCompany(companyName: string, orgType: OrgType): boolean {
  const kind = classifyEntity(companyName);
  if (kind === null) return orgType === 'limited';
  return kind === 'company' && !companyName.includes('股份有限公司');
}

/**
 * 開帳精靈上傳頁要列哪幾份。還判斷不出是公司還是商號（跳過付款資料、舊草稿）就列全部，不擋使用者。
 * 已經上傳過檔案的文件一律保留在清單裡：使用者改了公司名稱讓分類翻面時，
 * 原本那幾份不能從畫面上消失，否則檔案與辨識結果留在草稿裡卻看不到也刪不掉。
 */
export function registrationDocsFor(kind: EntityKind | null, uploaded: Record<string, string> = {}, isShare = false): RegistrationDoc[] {
  const picked = kind === 'company' ? companyRegistrationDocs(isShare) : kind === 'business' ? BUSINESS_REGISTRATION_DOCS : ALL_REGISTRATION_DOCS;
  if (picked === ALL_REGISTRATION_DOCS) return picked;
  // 這一類的清單照它自己的順序（商號的合夥契約要留在最後）；另一類已經傳過檔案的補在後面
  const codes = new Set(picked.map(doc => doc.code));
  return [...picked, ...ALL_REGISTRATION_DOCS.filter(doc => !codes.has(doc.code) && uploaded[doc.code])];
}

/**
 * 由公司名稱與有沒有上傳合夥契約推出組織型態，供開帳設定頁預選。
 * 商號的名稱看不出獨資或合夥，所以預設獨資，傳了合夥契約才改成合夥。
 */
/**
 * 組織型態與公司名稱是否對得上（確認頁用來提醒，不阻擋）。
 * 獨資與合夥從名稱分不出來，所以商號名稱配上其中任一種都算吻合；
 * 資料還不齊（沒有組織型態或沒有名稱）時不提醒，避免半路就跳警告。
 */
export function orgTypeMatchesName(orgType: OrgType, companyName: string): boolean {
  const kind = classifyEntity(companyName);
  if (!orgType || kind === null) return true;
  if (kind === 'business') return orgType === 'sole' || orgType === 'partnership';
  return companyName.includes('股份有限公司') ? orgType === 'share' : orgType === 'limited';
}

export function inferOrgType(companyName: string, hasPartnershipAgreement: boolean): OrgType {
  const kind = classifyEntity(companyName);
  if (kind === null) return null;
  if (kind === 'company') return companyName.includes('股份有限公司') ? 'share' : 'limited';
  return hasPartnershipAgreement ? 'partnership' : 'sole';
}
