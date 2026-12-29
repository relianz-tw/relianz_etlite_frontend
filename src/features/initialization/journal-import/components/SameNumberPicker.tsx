'use client';

import type { JournalVoucher } from '@/api/journalImport';
import Button from '@/components/ui/Button';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';

const MAX_LINES = 6;

interface SameNumberPickerProps {
  /** 同號碼、同日期的傳票，至少兩張 */
  vouchers: JournalVoucher[];
  disabled: boolean;
  /** 已寫入一部分的批次不能修改傳票內容 */
  frozen: boolean;
  failures: Record<string, string>;
  onKeep: (voucher: JournalVoucher) => void;
  onEdit: (voucher: JournalVoucher) => void;
}

/** 檔案裡同號同日的傳票並排對照，選一張匯入，其他的不匯入；都要匯入時改其中一張的號碼 */
export function SameNumberPicker({ vouchers, disabled, frozen, failures, onKeep, onEdit }: SameNumberPickerProps) {
  return (
    <li className='flex flex-col gap-3 rounded-md bg-surface-off-white p-3'>
      <p className='flex flex-wrap items-baseline gap-x-3 text-sm text-neutral-dark'>
        <strong className='font-mono'>{vouchers[0].voucherNo}</strong>
        <span className='text-[13px] text-neutral-mid'>{formatYyyymmddRoc(vouchers[0].date)}</span>
        <span className='text-[13px]'>有 {vouchers.length} 張，請選一張匯入</span>
      </p>
      <div className='grid gap-3 nav:grid-cols-2'>
        {vouchers.map(voucher => (
          <div key={voucher.voucherKey} className='flex min-w-0 flex-col gap-2 rounded-md border border-neutral-blue-gray/30 bg-white p-3'>
            <strong className='text-sm tabular-nums text-neutral-dark'>{fmtCurrency(voucher.debitTotal)}</strong>
            <ul className='flex flex-1 flex-col gap-1.5 text-[13px] text-neutral-dark'>
              {voucher.lines.slice(0, MAX_LINES).map((line, i) => (
                <li key={line.rowNo ?? i} className='flex items-start justify-between gap-3'>
                  <span className='min-w-0'>
                    <span className='text-neutral-mid'>{line.drcr === '1' ? '借' : '貸'}</span> {line.subject} {line.subjectName}
                    {line.summary && <span className='block truncate text-xs text-neutral-mid'>{line.summary}</span>}
                  </span>
                  <span className='shrink-0 tabular-nums'>{fmtCurrency(line.amount)}</span>
                </li>
              ))}
              {voucher.lines.length > MAX_LINES && <li className='text-xs text-neutral-mid'>還有 {voucher.lines.length - MAX_LINES} 筆明細</li>}
            </ul>
            <div className='flex flex-wrap gap-2'>
              <Button variant='outline' size='sm' disabled={disabled} onClick={() => onKeep(voucher)}>
                匯入這張
              </Button>
              <Button variant='ghost' size='sm' disabled={disabled || frozen} onClick={() => onEdit(voucher)}>
                改號碼或明細
              </Button>
            </div>
            {failures[voucher.voucherKey] && (
              <p role='alert' className='text-[13px] font-semibold text-semantic-error'>
                {failures[voucher.voucherKey]}
              </p>
            )}
          </div>
        ))}
      </div>
    </li>
  );
}
