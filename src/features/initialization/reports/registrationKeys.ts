/**
 * 三份會辨識的登記文件：文件代碼（RegistrationDoc.code）與辨識結果存進 state.reports 的 key
 * （即 identify 回傳的 formCode）。
 *
 * 刻意獨立成一個沒有任何 import 的檔案：reducer 與 registrationForm 互相引用（reducer 需要
 * reports/index 的工具、registrationForm 需要 reducer 的型別與共用欄位），這些常數若放在其中一邊，
 * 另一邊在模組頂層讀它就會踩到 TDZ（Cannot access … before initialization）。
 */

export const REGISTRATION_ITEMS_CODE = 'REGISTRATION_ITEMS';
export const BUSINESS_TRANSCRIPT_CODE = 'BUSINESS_TRANSCRIPT';
export const INVOICE_PERMIT_CODE = 'INVOICE_PERMIT';

export const COMPANY_REGISTRATION_KEY = 'COMPANY_REGISTRATION';
export const COMMERCIAL_TRANSCRIPT_KEY = 'COMMERCIAL_TRANSCRIPT';
export const INVOICE_PURCHASE_CERT_KEY = 'INVOICE_PURCHASE_CERT';

/** 上面三份的集合，供「這份是不是登記類文件」的判斷 */
export const REGISTRATION_REPORT_KEYS = new Set<string>([COMPANY_REGISTRATION_KEY, COMMERCIAL_TRANSCRIPT_KEY, INVOICE_PURCHASE_CERT_KEY]);
