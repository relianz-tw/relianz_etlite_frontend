import { listOfficialSubjects } from '@/api/subjects';
import type { EntryDetailEntryDto, EntryInvoiceDetailDto, UpdateTradeBody } from '@/api/types';
import type { SubjectOption } from '@/components/ui/SubjectSelect';
import type { Side } from '../types';
import type { TransactionFormState } from './types';

/** 路由 searchParams 的 side 參數解析：非 'purchase' 一律視為 'sales'，供新增/編輯頁共用 */
export function parseSideParam(value: string | string[] | undefined): Side {
  return value === 'purchase' ? 'purchase' : 'sales';
}

export const TAG_PLACEHOLDER = '新增一般標籤';
export const PROJECT_PLACEHOLDER = '選擇專案';

export const DECLARE_PERIOD_OPTIONS = ['115/02/09', '115/01/09', '115/03/09'];

export const VOUCHER_TYPES = ['一般發票', '交通通聯', '水電瓦斯', '進口稅單', '收據 (無稅額)'];

/** 進項憑證種類 → API voucherKind 數字對照（0收據 1統一發票 2交通 3水電 4進口） */
export const VOUCHER_KIND_MAP: Record<string, number> = {
  一般發票: 1,
  交通通聯: 2,
  水電瓦斯: 3,
  進口稅單: 4,
  '收據 (無稅額)': 0,
};

/** Date → API 需要的西元 YYYYMMDD 字串 */
export function formatYmd(date: Date | undefined): string | undefined {
  if (!date) return undefined;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export const SALES_INVOICE_BOOK_OPTIONS = ['三聯式 TW56789900'];
export const PURCHASE_INVOICE_NUMBER_OPTIONS = ['VG-12345678'];

export const EMPTY_TRANSACTION_FORM: TransactionFormState = {
  isAllowance: false,
  originLedgerUuid: '',
  declared: false,
  // 由 TransactionMetaCard 掛載後透過 GET /ael/invoiceBook/getDate/forSetting 動態帶入第一個可選期別
  invoicePeriod: '',
  voucherType: VOUCHER_TYPES[0],
  invoiceTrack: '',
  invoiceSerial: '',
  // 新增進項若憑證種類非一般發票則改用這個欄位輸入憑證編號；新增銷項的號碼改由 invoiceBookUuid 選定的發票簿帶入
  invoiceNumber: '',
  isFixedAsset: false,
  usefulLifeYears: 0,
  invoiceBookUuid: '',
  invoiceBookPart: null,
  declarePeriod: DECLARE_PERIOD_OPTIONS[0],
  issueDate: undefined,
  buyerTaxId: '',
  buyerName: '',
  sellerTaxId: '',
  sellerName: '',
  sellerVendorUuid: '',
  // 銷售管道改為串接真實銷售管道 API 後才有可選值，預設空字串代表「不指定」
  channel: '',
  tag: TAG_PLACEHOLDER,
  project: PROJECT_PLACEHOLDER,
  expenseCategory: null,
  salesAmount: 0,
  exemptSalesAmount: 0,
  taxAmount: 0,
  // 未特別勾選「不可扣抵」前，依 API 慣例視為可扣抵
  deductible: true,
  unreportedReason: '',
  importTaxNumber: '',
  others: 0,
  note: '',
  summary: '',
  voucherFileName: null,
  voucherPreviewUrl: null,
};

/** cmsPhase 雙月期別代碼（1/3/5/7/9/11）→ 申報期間顯示字串，如 "115 年 01 - 02 月份" */
function formatDeclarePeriod(cmsYear: number, cmsPhase: number): string {
  const start = String(cmsPhase).padStart(2, '0');
  const end = String(cmsPhase + 1).padStart(2, '0');
  return `${cmsYear} 年 ${start} - ${end} 月份`;
}

/**
 * GET /ael/ledger/entries/detail 回應的 invoice 區塊 → 交易表單狀態。
 * entry／settlements 區塊本次未使用；invoice 沒有對應資料的欄位（標籤/專案/銷售管道等）維持
 * EMPTY_TRANSACTION_FORM 預設值，畫面上以「尚未串接」標記提醒。
 * invoice 為 null（該筆交易尚未關聯發票）時整份表單維持 EMPTY_TRANSACTION_FORM，不視為錯誤。
 */
export function mapInvoiceDetailToForm(side: Side, invoice: EntryInvoiceDetailDto | null): TransactionFormState {
  if (!invoice) return EMPTY_TRANSACTION_FORM;
  const common: TransactionFormState = {
    ...EMPTY_TRANSACTION_FORM,
    invoiceTrack: invoice.invoiceTrack,
    invoiceSerial: invoice.invoiceNumber,
    invoiceNumber: `${invoice.invoiceTrack}${invoice.invoiceNumber}`,
    declarePeriod: formatDeclarePeriod(invoice.cmsYear, invoice.cmsPhase),
    issueDate: new Date(invoice.year + 1911, invoice.month - 1, invoice.day),
    salesAmount: invoice.sales,
    exemptSalesAmount: invoice.taxFreeAmount,
    taxAmount: invoice.businessTax,
    note: invoice.remark,
    summary: invoice.summary,
    voucherPreviewUrl: invoice.invoicePicUrl || null,
    isAllowance: invoice.isAllowance,
    declared: invoice.declared === 1,
    deductible: invoice.deductible !== 2,
    unreportedReason: invoice.unreportedReason,
  };
  // sellerTaxId／companyName 為 invoice 通用欄位，銷項／進項皆有回傳，故不分 side 一併帶入
  return side === 'sales'
    ? { ...common, buyerTaxId: invoice.buyerTaxIdNumber, sellerTaxId: invoice.sellerTaxIdNumber, sellerName: invoice.companyName }
    : { ...common, sellerTaxId: invoice.sellerTaxIdNumber, sellerName: invoice.companyName };
}

/**
 * entry → SubjectOption：名稱優先採用 entry.subjectName（若該筆交易選了子科目，後端已優先回傳子科目名稱），
 * subjectCode 仍向 /ael/subject/official/list/latest 反查父科目代碼（該端點不含子科目資料，故子科目情境
 * subjectCode 會退回父科目代碼，僅影響觸發器顯示格式，不影響送出值）；companyAccountingSubjectUuid 直接透傳。
 */
export async function resolveExpenseCategory(
  entry: Pick<EntryDetailEntryDto, 'officialAccountingSubjectId' | 'subjectName' | 'companyAccountingSubjectUuid'>,
): Promise<SubjectOption> {
  const subjectList = await listOfficialSubjects();
  const subject = subjectList.find(s => s.id === entry.officialAccountingSubjectId);
  return {
    id: entry.officialAccountingSubjectId,
    subjectCode: subject?.subjectCode ?? '',
    name: entry.subjectName || subject?.name || `科目 #${entry.officialAccountingSubjectId}`,
    companyAccountingSubjectUuid: entry.companyAccountingSubjectUuid,
  };
}

/**
 * 修改交易：比對載入時的快照（saved）與目前表單，只組出有變更的欄位。
 * 後端雖允許整張表單送出，但編輯畫面載入時並未帶回所有欄位（如廠商 uuid、進口欄位），
 * 整張送會用表單預設值蓋掉後端原值，所以一律只送有差異的欄位。
 * 回傳空物件代表沒有任何變更。
 */
export function buildTradeUpdateBody(
  side: Side,
  saved: TransactionFormState,
  form: TransactionFormState,
): Omit<UpdateTradeBody, 'companyUuid' | 'ledgerEntryUuid'> {
  const body: Omit<UpdateTradeBody, 'companyUuid' | 'ledgerEntryUuid'> = {};

  // 表單只有一個「開立日期」，與新增時相同，同時寫入交易日期與發票日期
  const date = formatYmd(form.issueDate);
  if (date && date !== formatYmd(saved.issueDate)) {
    body.datetime = date;
    body.invoiceDate = date;
  }

  // 後端會驗證總額＝未稅＋稅額＋免稅，任一金額有變就四欄一起送
  if (
    form.salesAmount !== saved.salesAmount ||
    form.exemptSalesAmount !== saved.exemptSalesAmount ||
    form.taxAmount !== saved.taxAmount
  ) {
    body.netAmount = form.salesAmount;
    body.taxFreeAmount = form.exemptSalesAmount;
    body.taxAmount = form.taxAmount;
    body.totalAmount = form.salesAmount + form.exemptSalesAmount + form.taxAmount;
  }

  const subject = form.expenseCategory;
  if (
    subject?.id !== undefined &&
    (subject.id !== saved.expenseCategory?.id ||
      subject.companyAccountingSubjectUuid !== saved.expenseCategory?.companyAccountingSubjectUuid)
  ) {
    body.officialAccountingSubjectId = subject.id;
    // 從子科目改回父科目時傳 "" 清掉原子科目
    body.companyAccountingSubjectUuid = subject.companyAccountingSubjectUuid ?? '';
  }

  if (form.summary !== saved.summary) body.summary = form.summary;
  // 新增交易時表單「備註」送的是發票備註 remark，修改維持同一欄
  if (form.note !== saved.note) body.remark = form.note;

  const taxId = side === 'sales' ? form.buyerTaxId : form.sellerTaxId;
  const savedTaxId = side === 'sales' ? saved.buyerTaxId : saved.sellerTaxId;
  if (taxId !== savedTaxId) {
    body.counterpartyTaxId = taxId;
    // 比照新增：有統編視為廠商(0)，否則視為個人(1)
    body.counterpartyType = taxId ? 0 : 1;
  }
  const name = side === 'sales' ? form.buyerName : form.sellerName;
  if (name !== (side === 'sales' ? saved.buyerName : saved.sellerName)) body.counterpartyName = name;

  if (side === 'sales' && form.channel !== saved.channel) body.paymentChannelUuid = form.channel;

  return body;
}
