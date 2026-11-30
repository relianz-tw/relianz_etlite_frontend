import { parseSideParam } from '@/features/ledger/transaction/data';
import TransactionFormView from '@/features/ledger/transaction/TransactionFormView';
import { parseReturnQueryParam, resolveTransactionBack } from '@/features/ledger/urlState';
import { parseInvoicePeriodValue } from '@/lib/invoicePeriod';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '新增交易 | Easytax Lite',
};

const firstParam = (value?: string | string[]): string | undefined => (Array.isArray(value) ? value[0] : value);

/** 網址帶的 period 需為合法的 `${民國年}-${期別}`，否則忽略，交由表單選當期 */
function parsePeriodParam(value?: string | string[]): string | undefined {
  const text = firstParam(value);
  return text && parseInvoicePeriodValue(text) ? text : undefined;
}

export default function NewTransactionPage({
  searchParams,
}: {
  searchParams: { side?: string | string[]; from?: string | string[]; period?: string | string[]; back?: string | string[] };
}) {
  const side = parseSideParam(searchParams.side);
  const returnQuery = parseReturnQueryParam(searchParams.from);
  const initialInvoicePeriod = parsePeriodParam(searchParams.period);
  const back = resolveTransactionBack(firstParam(searchParams.back), returnQuery);
  return (
    <TransactionFormView mode="create" side={side} returnQuery={returnQuery} initialInvoicePeriod={initialInvoicePeriod} back={back} />
  );
}
