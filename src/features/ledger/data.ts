import type { LedgerEntryInvoiceDto, PayableListItemDto, ReceivableListItemDto } from '@/api/types';
import { formatRocDate, parseRocDate } from '@/components/ui/DatePicker';
import type { PurchaseRow, SalesRow } from './types';

export const PROJECT_NAMES = ['好長好長的專案名稱', '台北旗艦店擴建', '年度品牌重塑', ''];

/** /ael/ledger/payables/filter 回傳的 YYYYMMDD 或 ISO 日期字串 → Date（沖帳中心 data.ts 亦重用此函式解析對帳中心 API 的日期） */
export function parseApiDate(value: string): Date | undefined {
  if (/^\d{8}$/.test(value)) {
    const year = parseInt(value.slice(0, 4), 10);
    const month = parseInt(value.slice(4, 6), 10) - 1;
    const day = parseInt(value.slice(6, 8), 10);
    return new Date(year, month, day);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** 憑證號碼＝發票字軌＋號碼（無字軌的憑證類型 invoiceTrack 為空字串，串接後自然只剩號碼）；無對應憑證時回傳 undefined */
function voucherNumberFromInvoice(invoice: LedgerEntryInvoiceDto | null): string | undefined {
  return invoice ? `${invoice.invoiceTrack}${invoice.invoiceNumber}` : undefined;
}

/** 開立日期＝憑證上的開立日（invoice.date，民國年 YYYMMDD）；無對應憑證（如手動入帳、無票收據）時退回交易日/建立時間 */
function issueDateFrom(invoice: LedgerEntryInvoiceDto | null, entryDate: string | null, createdAt: string): Date | undefined {
  if (invoice) return parseRocDate(invoice.date);
  return entryDate ? parseApiDate(entryDate) : parseApiDate(createdAt);
}

/**
 * /ael/ledger/payables/filter 一批項目 → 表格 PurchaseRow[]。
 * category 直接採用 item.subjectName（該筆交易選了子科目時，後端已優先回傳子科目名稱）。
 * 專案欄位 API 未提供，故留空。
 * source 標為 'invoice'：費用類別／專案下拉可就地編輯（表格既有編輯皆僅存本地狀態，未串接更新 API）。
 * uuid 帶入真實 uuid 供交易明細頁查詢使用。
 */
export async function mapPayableItemsToRows(items: PayableListItemDto[]): Promise<PurchaseRow[]> {
  return items.map(item => {
    const date = issueDateFrom(item.invoice, item.entryDate, item.createdAt);
    return {
      id: item.orderCode,
      uuid: item.ledgerUuid,
      amount: item.totalAmount,
      party: item.counterpartyName,
      date: formatRocDate(date),
      category: item.subjectName,
      project: '',
      source: 'invoice' as const,
      counterpartyUuid: item.counterpartyUuid,
      voucherNumber: voucherNumberFromInvoice(item.invoice),
      settledAmount: item.settledAmount,
      remainingAmount: item.remainingAmount,
      settlementStatus: item.settlementStatus,
      isAllowance: item.isAllowance,
      allowanceCount: item.allowanceCount ?? 0,
    };
  });
}

/**
 * /ael/ledger/receivables/filter 一批項目 → 表格 SalesRow[]。
 * category 直接採用 item.subjectName（該筆交易選了子科目時，後端已優先回傳子科目名稱）。
 * uuid 帶入真實應收帳款 uuid 供手動入帳沖帳與交易明細頁查詢使用。
 * 銷售管道名稱由呼叫端另外以 paymentChannelUuid 反查（見 LedgerView 的 channelNameByUuid）。
 */
export async function mapReceivableItemsToRows(items: ReceivableListItemDto[]): Promise<SalesRow[]> {
  return items.map(item => {
    const date = issueDateFrom(item.invoice, item.entryDate, item.createdAt);
    return {
      id: item.orderCode,
      uuid: item.ledgerUuid,
      amount: item.totalAmount,
      counterparty: item.counterpartyName,
      date: formatRocDate(date),
      category: item.subjectName,
      paymentChannelUuid: item.paymentChannelUuid,
      voucherNumber: voucherNumberFromInvoice(item.invoice),
      invoiceUuid: item.invoice?.uuid || undefined,
      // status 0 為已作廢（列表帶 includeVoided 才會回傳）
      voided: item.status === 0,
      settledAmount: item.settledAmount,
      remainingAmount: item.remainingAmount,
      settlementStatus: item.settlementStatus,
      isAllowance: item.isAllowance,
      allowanceCount: item.allowanceCount ?? 0,
    };
  });
}

/**
 * 銷項列表「作廢」按鈕不可點的原因；可作廢時回傳 null。
 * 折讓單、無發票憑證的交易後端不支援作廢，前端先擋避免送出必定失敗的請求。
 */
export function salesVoidBlockReason(row: SalesRow): string | null {
  if (row.isAllowance) return '折讓單不支援作廢';
  if (!row.invoiceUuid) return '此交易沒有發票憑證，無法作廢';
  return null;
}
