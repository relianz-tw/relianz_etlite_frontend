import type { ImportedLedgerEntry } from '@/api/journalImport';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';

/** 覆寫時會作廢的帳簿交易。正常只有同號的一筆；舊資料可能同號有好幾筆，或有別張傳票共用同一張發票 */
export function ImportedEntryList({ entries, truncated = false }: { entries: ImportedLedgerEntry[] | null; truncated?: boolean }) {
  if (!entries?.length) return null;
  return (
    <div className='flex flex-col gap-1.5 border-l-[3px] border-brand-tan pl-3 text-[13px] text-neutral-dark'>
      {truncated ? (
        <p className='font-semibold text-semantic-error'>要一起作廢的交易超過 {entries.length.toLocaleString()} 筆，不能覆寫。請改號碼、選「不匯入這張」，或先到帳簿確認。以下只列出一部分。</p>
      ) : (
        entries.length > 1 && <p className='font-semibold'>覆寫時，帳簿裡這 {entries.length.toLocaleString()} 筆會全部作廢</p>
      )}
      <ul className='flex max-h-40 flex-col gap-1.5 overflow-y-auto'>
        {entries.map(entry => (
          <li key={entry.ledgerEntryUuid} className='flex flex-wrap gap-x-3'>
            <span>帳簿交易 {entry.orderCode}</span>
            <span className='text-neutral-mid'>{formatYyyymmddRoc(entry.transactionDate)}</span>
            <span className='tabular-nums'>{fmtCurrency(entry.amount)}</span>
            <span>{entry.invoiceNumber ? `發票 ${entry.invoiceNumber}` : '沒有發票'}</span>
            {entry.linkedByInvoice && (
              <span className='font-semibold text-semantic-error'>{entry.sourceVoucherNo ? `另一張傳票 ${entry.sourceVoucherNo}` : '另一筆交易'}，共用同一張發票</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
