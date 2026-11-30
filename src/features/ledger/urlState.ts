import { formatRocDate } from '@/components/ui/DatePicker';
import { phaseToDateRange } from '@/lib/invoicePeriod';
import type { ReadonlyURLSearchParams } from 'next/navigation';
import type { AdvancedFilter, PurchaseSubTab, QuickSearchField, SalesSubTab, Side, SortKey, SortState } from './types';

export interface LedgerFilterState {
  side: Side;
  subTab: SalesSubTab | PurchaseSubTab;
  quickField: QuickSearchField;
  query: string;
  advanced: AdvancedFilter;
  sort: SortState;
  page: number;
  limit: number;
  /** 帳簿總覽「銷售管道／廠商佔比」卡片的下鑽篩選；null 代表不篩。
   *  銷項送 API 的 paymentChannelUuid、進項送 counterpartyUuid（見 fetchLedgerPage 的 buildFilterBody）。 */
  channelUuid: string | null;
}

const DEFAULT_SIDE: Side = 'sales';
const DEFAULT_SALES_SUB_TAB: SalesSubTab = 'receivable';
const DEFAULT_PURCHASE_SUB_TAB: PurchaseSubTab = 'payable';
const DEFAULT_QUICK_FIELD: QuickSearchField = 'id';
export const DEFAULT_SORT: SortState = { key: null, dir: 'none' };
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const VALID_LIMITS = new Set([10, 25, 50]);

/** 佔比下鑽在網址上的參數名稱：銷項為銷售管道、進項為廠商，語意不同故不共用同一個名字；
 *  依 side 取名亦保證切換銷項/進項時舊 uuid 不會殘留在網址上 */
const SHARE_PARAM: Record<Side, string> = { sales: 'channel', purchase: 'vendor' };

const SALES_SUB_TABS: SalesSubTab[] = ['receivable', 'received'];
const PURCHASE_SUB_TABS: PurchaseSubTab[] = ['payable', 'paid'];
const SORT_KEYS: SortKey[] = ['id', 'amount', 'counterparty', 'date'];

/** 依 side 取得該側的預設子分頁（銷項→應收帳款／進項→應付帳款） */
export function defaultSubTabForSide(side: Side): SalesSubTab | PurchaseSubTab {
  return side === 'sales' ? DEFAULT_SALES_SUB_TAB : DEFAULT_PURCHASE_SUB_TAB;
}

/**
 * 從網址查詢字串解析帳簿目前的篩選/排序/分頁狀態。任何欄位值不在合法範圍內
 * （例如手動改網址帶入無效值）一律回退預設值，不拋錯。
 */
export function parseLedgerFilters(searchParams: ReadonlyURLSearchParams): LedgerFilterState {
  const sideParam = searchParams.get('side');
  const side: Side = sideParam === 'sales' || sideParam === 'purchase' ? sideParam : DEFAULT_SIDE;

  const subTabParam = searchParams.get('subTab');
  const validSubTabs: string[] = side === 'sales' ? SALES_SUB_TABS : PURCHASE_SUB_TABS;
  const subTab = (subTabParam && validSubTabs.includes(subTabParam) ? subTabParam : defaultSubTabForSide(side)) as
    | SalesSubTab
    | PurchaseSubTab;

  const quickField: QuickSearchField = searchParams.get('quickField') === 'invoice' ? 'invoice' : DEFAULT_QUICK_FIELD;
  const query = searchParams.get('query') ?? '';

  const advanced: AdvancedFilter = {
    dateFrom: searchParams.get('dateFrom') ?? '',
    dateTo: searchParams.get('dateTo') ?? '',
    minAmount: searchParams.get('minAmount') ?? '',
    maxAmount: searchParams.get('maxAmount') ?? '',
  };

  const sortKeyParam = searchParams.get('sortKey');
  const sortKey = sortKeyParam && (SORT_KEYS as string[]).includes(sortKeyParam) ? (sortKeyParam as SortKey) : null;
  const sort: SortState = sortKey ? { key: sortKey, dir: searchParams.get('sortDir') === 'desc' ? 'desc' : 'asc' } : DEFAULT_SORT;

  const pageParam = Number.parseInt(searchParams.get('page') ?? '', 10);
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : DEFAULT_PAGE;

  const limitParam = Number.parseInt(searchParams.get('limit') ?? '', 10);
  const limit = VALID_LIMITS.has(limitParam) ? limitParam : DEFAULT_LIMIT;

  const channelUuid = searchParams.get(SHARE_PARAM[side]) || null;

  return { side, subTab, quickField, query, advanced, sort, page, limit, channelUuid };
}

/** 將篩選狀態序列化為查詢字串；欄位值等於預設值時省略，維持網址乾淨 */
export function buildLedgerQueryString(state: LedgerFilterState): string {
  const params = new URLSearchParams();
  if (state.side !== DEFAULT_SIDE) params.set('side', state.side);
  if (state.subTab !== defaultSubTabForSide(state.side)) params.set('subTab', state.subTab);
  if (state.query.trim()) {
    params.set('query', state.query);
    if (state.quickField !== DEFAULT_QUICK_FIELD) params.set('quickField', state.quickField);
  }
  if (state.advanced.dateFrom) params.set('dateFrom', state.advanced.dateFrom);
  if (state.advanced.dateTo) params.set('dateTo', state.advanced.dateTo);
  if (state.advanced.minAmount) params.set('minAmount', state.advanced.minAmount);
  if (state.advanced.maxAmount) params.set('maxAmount', state.advanced.maxAmount);
  if (state.sort.key) {
    params.set('sortKey', state.sort.key);
    params.set('sortDir', state.sort.dir === 'desc' ? 'desc' : 'asc');
  }
  if (state.channelUuid) params.set(SHARE_PARAM[state.side], state.channelUuid);
  if (state.limit !== DEFAULT_LIMIT) params.set('limit', String(state.limit));
  if (state.page !== DEFAULT_PAGE) params.set('page', String(state.page));
  return params.toString();
}

/** 某一雙月期別的帳簿查詢字串（日期區間為該期起訖），供其他頁面跳轉帳簿或當作 from 返回參數 */
export function buildLedgerPeriodQuery(rocYear: number, phase: number, side: Side = DEFAULT_SIDE): string {
  const [from, to] = phaseToDateRange(rocYear, phase);
  const params = new URLSearchParams();
  if (side !== DEFAULT_SIDE) params.set('side', side);
  params.set('dateFrom', formatRocDate(from));
  params.set('dateTo', formatRocDate(to));
  return params.toString();
}

/** 已知 returnQuery 字串時（如交易表單頁內部切換銷項/進項）組出保留 from 的目標網址 */
export function appendReturnQuery(href: string, returnQuery?: string): string {
  if (!returnQuery) return href;
  const separator = href.includes('?') ? '&' : '?';
  return `${href}${separator}from=${encodeURIComponent(returnQuery)}`;
}

/** 幫「離開帳簿列表」的目的網址附上 from=<目前查詢字串>；查詢字串為空時原樣回傳 href */
export function withReturnParam(href: string, searchParams: ReadonlyURLSearchParams): string {
  return appendReturnQuery(href, searchParams.toString() || undefined);
}

/** 依 from 參數組出「返回帳簿」的目標網址，無 from 時回退 "/ledger" */
export function resolveLedgerBackHref(returnQuery?: string): string {
  return returnQuery ? `/ledger?${returnQuery}` : '/ledger';
}

/** 交易表單左上角的返回連結，也是存檔成功後要前往的頁面 */
export interface TransactionBackTarget {
  href: string;
  label: string;
}

/**
 * back 參數可接受的來源頁與其返回文字。
 * 刻意以路徑字串比對而非 import 各功能模組的常數，避免帳簿反過來依賴其他功能。
 */
const BACK_LABELS: Record<string, string> = {
  '/business-tax/reconcile': '返回任務中心',
};

/**
 * 交易表單的返回目的地：帶 back 參數（如從任務中心某一期進來補登）就回那一頁，
 * 否則回帳簿列表並沿用原本的篩選條件。
 * 只接受站內絕對路徑，避免 back 被塞成外部網址。
 */
export function resolveTransactionBack(back: string | undefined, returnQuery: string | undefined): TransactionBackTarget {
  if (back && back.startsWith('/') && !back.startsWith('//')) {
    return { href: back, label: BACK_LABELS[back.split('?')[0]] ?? '返回上一頁' };
  }
  return { href: resolveLedgerBackHref(returnQuery), label: '返回帳簿' };
}

/** Server Component 的 searchParams.from 可能是 string | string[]；統一正規化成單一字串 */
export function parseReturnQueryParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
