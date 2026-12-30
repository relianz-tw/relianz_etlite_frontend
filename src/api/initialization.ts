/**
 * 開帳精靈（/initialization）API。
 * terms/agree、company、complete 三支已上線，一律以 companyUuid 識別公司（= ac_uuid）；
 * 期初餘額沒有獨立的 API：資產負債表各科目由 /ael/peit/cit/confirm 一併寫入（見 src/api/peit.ts）。
 *
 * 結算申報書文件辨識已改接 /ael/peit/cit/identify（見 src/api/peit.ts），不在此檔。
 */
import { apiFetch } from './client';
import { COMPANY_UUID } from './config';

/** 公司基本資料與聯絡人；companyUuid 由函式內注入，開帳日不在此送（改打 /ael/peit/openingDate） */
export interface InitializationCompanyRequest {
  orgType: string;
  taxId: string;
  companyName: string;
  representative: string;
  address: string;
  phone: string;
  taxRegNo: string;
  zipCode: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

/** 標記服務合約已同意；termsAgreedAt 為 RFC3339 */
export function agreeInitializationTerms(): Promise<{ companyUuid: string; termsAgreedAt: string }> {
  return apiFetch('/ael/initialization/terms/agree', {
    method: 'POST',
    body: JSON.stringify({ companyUuid: COMPANY_UUID }),
  });
}

/** 儲存公司基本資料與聯絡人 */
export function saveInitializationCompany(data: InitializationCompanyRequest): Promise<{ companyUuid: string }> {
  return apiFetch('/ael/initialization/company', {
    method: 'POST',
    body: JSON.stringify({ ...data, companyUuid: COMPANY_UUID }),
  });
}

/**
 * 標記開帳精靈完成；initCompletedAt 為 RFC3339。
 * keepDraft=true 時後端保留草稿與原件（只在開發／測試環境生效，正式環境一律當 false 照常刪除），
 * draftKept 才是後端實際有沒有保留，不要用帶了 true 去推斷。
 */
export function completeInitialization(
  options: { keepDraft?: boolean } = {},
): Promise<{ companyUuid: string; initCompletedAt: string; draftKept?: boolean }> {
  return apiFetch('/ael/initialization/complete', {
    method: 'POST',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, ...options }),
  });
}
