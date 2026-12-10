/**
 * 營業稅中心端點封裝（/ael/vat/*，見 api.md「營業稅中心」章節）。
 * 自動帶入 companyUuid，呼叫端（BusinessTaxView）不需重複組裝。
 */
import { apiFetch, buildQuery } from './client';
import { COMPANY_UUID } from './config';
import type {
  DeletePurchaseInvoiceResult,
  VatInvoiceFilterBody,
  VatInvoiceFilterResult,
  VatPeriodSummaryDto,
  VoidSalesInvoiceResult,
} from './types';

/** 指定期別進項發票列表（POST /ael/vat/input/filter） */
export function fetchVatInputInvoices(filter: Omit<VatInvoiceFilterBody, 'companyUuid'>): Promise<VatInvoiceFilterResult> {
  return apiFetch<VatInvoiceFilterResult>('/ael/vat/input/filter', {
    method: 'POST',
    body: JSON.stringify({ ...filter, companyUuid: COMPANY_UUID }),
  });
}

/** 指定期別銷項發票列表（POST /ael/vat/output/filter） */
export function fetchVatOutputInvoices(filter: Omit<VatInvoiceFilterBody, 'companyUuid'>): Promise<VatInvoiceFilterResult> {
  return apiFetch<VatInvoiceFilterResult>('/ael/vat/output/filter', {
    method: 'POST',
    body: JSON.stringify({ ...filter, companyUuid: COMPANY_UUID }),
  });
}

/** 計算本期銷／進發票金額與應納營業稅（GET /ael/vat/periodSummary） */
export function fetchVatPeriodSummary(params: { cmsYear: number; cmsPhase: number }): Promise<VatPeriodSummaryDto> {
  return apiFetch<VatPeriodSummaryDto>(`/ael/vat/periodSummary${buildQuery({ companyUuid: COMPANY_UUID, ...params })}`);
}

/**
 * 銷項發票作廢（POST /ael/vat/output/void）。
 * 發票保留並標為作廢（output/filter 回 isVoid=true），原單追加迴轉分錄後不再出現在應收列表；發票簿號碼不回收。
 * 折讓單、已有折讓的原單、已作廢、申報期別鎖定（403／0035）皆會被後端拒絕，錯誤訊息為中文可直接顯示。
 */
export function voidSalesInvoice(invoiceUuid: string): Promise<VoidSalesInvoiceResult> {
  return apiFetch<VoidSalesInvoiceResult>('/ael/vat/output/void', {
    method: 'POST',
    body: JSON.stringify({ companyUuid: COMPANY_UUID, invoiceUuid }),
  });
}

/**
 * 進項發票刪除（DELETE /ael/vat/input）。
 * 發票與明細硬刪，原單追加迴轉分錄後不再出現在應付列表；拒絕條件同作廢（無「已作廢」）。
 */
export function deletePurchaseInvoice(invoiceUuid: string): Promise<DeletePurchaseInvoiceResult> {
  return apiFetch<DeletePurchaseInvoiceResult>(`/ael/vat/input${buildQuery({ companyUuid: COMPANY_UUID, invoiceUuid })}`, {
    method: 'DELETE',
  });
}
