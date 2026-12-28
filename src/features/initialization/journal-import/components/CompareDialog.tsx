'use client';

import type { JournalVoucher, SimilarLedgerEntry } from '@/api/journalImport';
import { fetchDailyDetail } from '@/api/ledger';
import Modal from '@/components/ui/Modal';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { useEffect, useState } from 'react';

interface ViewLine {
  key: string;
  subject: string;
  summary: string;
  debit: number;
  credit: number;
}

function LinesPanel({ title, subtitle, lines, status }: { title: string; subtitle: string; lines: ViewLine[]; status?: string }) {
  return (
    <section className='flex flex-col gap-2 rounded-md bg-surface-off-white p-3'>
      <div>
        <h3 className='text-sm font-semibold text-neutral-dark'>{title}</h3>
        <p className='text-[13px] text-neutral-mid'>{subtitle}</p>
      </div>
      {status ? (
        <p className='py-4 text-center text-[13px] text-neutral-mid'>{status}</p>
      ) : (
        <div className='overflow-x-auto'>
          <table className='w-full min-w-[320px] text-left text-[13px]'>
            <thead>
              <tr className='border-b border-neutral-blue-gray/30 text-xs font-semibold text-neutral-mid'>
                <th className='py-1.5 pr-3'>科目／摘要</th>
                <th className='py-1.5 pr-3 text-right'>借方</th>
                <th className='py-1.5 text-right'>貸方</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(line => (
                <tr key={line.key} className='border-b border-neutral-blue-gray/20 align-top last:border-0'>
                  <td className='py-2 pr-3'>
                    <span className='block text-neutral-dark'>{line.subject}</span>
                    {line.summary && <span className='block text-xs text-neutral-mid'>{line.summary}</span>}
                  </td>
                  <td className='py-2 pr-3 text-right tabular-nums'>{line.debit > 0 ? fmtCurrency(line.debit) : ''}</td>
                  <td className='py-2 text-right tabular-nums'>{line.credit > 0 ? fmtCurrency(line.credit) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** 疑似重複對照：左邊是檔案裡這張，右邊是帳簿裡內容相同的那筆 */
export function CompareDialog({ voucher, entry, onClose }: { voucher: JournalVoucher; entry: SimilarLedgerEntry; onClose: () => void }) {
  const [ledgerLines, setLedgerLines] = useState<ViewLine[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchDailyDetail({ ledgerUuid: entry.ledgerEntryUuid })
      .then(({ lines }) => {
        if (cancelled) return;
        setLedgerLines(
          lines.map(line => ({
            key: line.lineUuid,
            subject: `${line.subjectCode ?? ''} ${line.subjectName}`,
            summary: line.summary,
            debit: line.debitCredit === '1' ? line.amount : 0,
            credit: line.debitCredit === '2' ? line.amount : 0,
          })),
        );
      })
      .catch(e => {
        if (!cancelled) setError(getFriendlyErrorMessage(e, '讀取帳簿交易失敗'));
      });
    return () => {
      cancelled = true;
    };
  }, [entry.ledgerEntryUuid]);

  const fileLines = voucher.lines.map((line, index) => ({
    key: String(index),
    subject: `${line.subject} ${line.subjectName ?? ''}`,
    summary: line.summary ?? '',
    debit: line.drcr === '1' ? line.amount : 0,
    credit: line.drcr === '2' ? line.amount : 0,
  }));

  return (
    <Modal open onClose={onClose} title='對照兩筆資料' widthClassName='max-w-[960px]'>
      <div className='grid grid-cols-1 gap-3 nav:grid-cols-2'>
        <LinesPanel title='檔案裡這張' subtitle={`傳票 ${voucher.voucherNo || '（無號碼）'}　${formatYyyymmddRoc(voucher.date)}`} lines={fileLines} />
        <LinesPanel
          title='帳簿裡已有的'
          subtitle={`交易 ${entry.orderCode}${entry.sourceVoucherNo ? `　傳票 ${entry.sourceVoucherNo}` : ''}　${formatYyyymmddRoc(entry.transactionDate)}`}
          lines={ledgerLines ?? []}
          status={error || (ledgerLines === null ? '讀取中…' : undefined)}
        />
      </div>
    </Modal>
  );
}
