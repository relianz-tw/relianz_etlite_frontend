'use client';

import type { JournalVoucher, VoucherFixBody } from '@/api/journalImport';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import TextInput from '@/components/ui/TextInput';
import { formatYyyymmddRoc } from '@/lib/utils';
import { useState } from 'react';
import { ImportedEntryList } from './ImportedEntryList';

interface OverwriteDialogProps {
  voucher: JournalVoucher;
  /** 已寫入一部分的批次不能再改發票號碼 */
  locked: boolean;
  onClose: () => void;
  /** 補正傳票（帶新的發票號碼）；成功回傳 null */
  onFix: (body: VoucherFixBody) => Promise<string | null>;
  /** 選擇覆寫；成功回傳 null */
  onOverwrite: () => Promise<string | null>;
}

const invoiceNoOf = ({ invoice }: JournalVoucher) => `${invoice?.alphabeticLetter ?? ''}${invoice?.invoiceNum ?? ''}`.toUpperCase();

/**
 * 覆寫前的二次確認。銷項發票作廢後不能再用同一個號碼，要先換成新的發票號碼。
 * 後端規定傳票內容一變動，覆寫的選擇就失效，所以順序固定是「先改發票號碼，再選覆寫」。
 */
export function OverwriteDialog({ voucher, locked, onClose, onFix, onOverwrite }: OverwriteDialogProps) {
  const isSales = voucher.kind === 'sales';
  // 目前已存在後端的發票號碼；改號碼成功但覆寫失敗時，再按一次不必重送
  const [savedNo, setSavedNo] = useState(() => invoiceNoOf(voucher));
  const [invoiceNo, setInvoiceNo] = useState(savedNo);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nextNo = invoiceNo.trim().toUpperCase();
  const invalid = isSales && nextNo !== '' && !/^[A-Z]{2}\d{8}$/.test(nextNo) ? '發票號碼是兩個英文字母加八位數字，例如 AB12345678' : '';

  const submit = async () => {
    setSaving(true);
    setError('');
    if (isSales && nextNo !== savedNo) {
      const message = await onFix({
        voucherNo: voucher.voucherNo,
        date: voucher.date,
        lines: voucher.lines,
        invoice: { ...voucher.invoice, alphabeticLetter: nextNo.slice(0, 2), invoiceNum: nextNo.slice(2) },
      });
      if (message) {
        setError(message);
        setSaving(false);
        return;
      }
      setSavedNo(nextNo);
    }
    const message = await onOverwrite();
    setSaving(false);
    if (message) setError(message);
    else onClose();
  };

  return (
    <Modal open onClose={onClose} title={`覆寫傳票 ${voucher.voucherNo}`} dismissible={!saving}>
      <div className='flex flex-col gap-4 text-sm leading-relaxed text-neutral-dark'>
        <p>
          確認匯入後，帳簿裡民國 {formatYyyymmddRoc(voucher.date)}、號碼 {voucher.voucherNo} 的<strong>原交易與發票會作廢</strong>，改用檔案裡這一張。
        </p>
        <ImportedEntryList entries={voucher.importedEntries} />
        {isSales && (
          <div className='flex flex-col gap-1.5'>
            <span className='font-semibold'>新的發票號碼</span>
            <TextInput aria-label='新的發票號碼' value={invoiceNo} maxLength={10} onChange={e => { setInvoiceNo(e.target.value); setError(''); }} placeholder='例如 AB12345678' disabled={saving || locked} />
            <span className='text-[13px] text-neutral-mid'>{locked ? '已有一部分傳票匯入帳簿，不能再改發票號碼。若和要作廢的發票相同，請選「不匯入這張」。' : '銷項發票作廢後，同一個號碼不能再用。若和帳簿裡原本那張相同，請改成新的號碼。'}</span>
          </div>
        )}
        {(error || invalid) && (
          <p role='alert' className='text-[13px] font-semibold text-semantic-error'>
            {error || invalid}
          </p>
        )}
        <div className='flex justify-end gap-3'>
          <Button variant='outline' onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant='danger' onClick={submit} disabled={saving || invalid !== ''}>
            {saving ? '處理中…' : '確認覆寫'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
