'use client';

import type { JournalVoucher, JournalVoucherLine, VoucherFixBody } from '@/api/journalImport';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import Modal from '@/components/ui/Modal';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import TextInput from '@/components/ui/TextInput';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { fmtCurrency, formatLocalDate } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { issueLabel } from '../checks';

interface VoucherFixModalProps {
  /** 彈窗標題，預設「補資料：傳票 號碼」 */
  title?: string;
  voucher: JournalVoucher;
  /** 開帳基準日、公司設立日（YYYY-MM-DD） */
  baseDate: string;
  openDate: string;
  onClose: () => void;
  /** 儲存補正；成功回傳 null，失敗回傳訊息（顯示在彈窗內） */
  onSave: (body: VoucherFixBody) => Promise<string | null>;
  /** 還原這張傳票（只有被補正過的才有） */
  onRestore?: () => Promise<string | null>;
}

type EditingLine = JournalVoucherLine & { key: number };

/** 有問題傳票的手動修改彈窗：傳票號碼、日期、明細可改，是否合格以後端檢查為準。
 * 日記帳匯入只看傳票、不處理憑證資料；不送 invoice，發票號碼由後端從摘要抓 */
export function VoucherFixModal({ title, voucher, baseDate, openDate, onClose, onSave, onRestore }: VoucherFixModalProps) {
  const [voucherNo, setVoucherNo] = useState(voucher.voucherNo);
  const [date, setDate] = useState(voucher.date);
  const [lines, setLines] = useState<EditingLine[]>(() => voucher.lines.map((line, key) => ({ ...line, key })));
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const updateLine = (key: number, patch: Partial<JournalVoucherLine>) => setLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = () =>
    setLines(prev => [...prev, { key: Math.max(-1, ...prev.map(l => l.key)) + 1, subject: '', subjectName: '', summary: prev[0]?.summary ?? '', drcr: '1', amount: 0 }]);

  // 只用來在彈窗內即時提示，是否合格以後端檢查為準
  const debitTotal = lines.filter(l => l.drcr === '1').reduce((sum, l) => sum + l.amount, 0);
  const creditTotal = lines.filter(l => l.drcr === '2').reduce((sum, l) => sum + l.amount, 0);
  const diff = Math.abs(debitTotal - creditTotal);
  const error = !voucherNo.trim()
    ? '請填寫傳票號碼'
    : !date
    ? '請填寫日期'
    : openDate && date < openDate
      ? '日期不能早於公司設立日'
      : lines.length < 2 || lines.some(l => !l.subject.trim() || l.amount <= 0)
        ? '至少要有兩列，且每列都要有科目與金額'
        : diff !== 0
          ? `借貸不平衡，差 ${fmtCurrency(diff)}`
          : '';

  const [year, month, day] = date.split('-').map(Number);

  const submit = async () => {
    setSaving(true);
    setServerError('');
    const body: VoucherFixBody = {
      voucherNo: voucherNo.trim(),
      date,
      lines: lines.map(({ key: _key, ...line }) => line),
    };
    try {
      const message = await onSave(body);
      if (message) setServerError(message);
    } catch (e) {
      setServerError(getFriendlyErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const restore = async () => {
    if (!onRestore) return;
    setSaving(true);
    setServerError('');
    try {
      const message = await onRestore();
      if (message) setServerError(message);
    } catch (e) {
      setServerError(getFriendlyErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={title ?? `補資料：傳票 ${voucher.voucherNo}`} widthClassName='max-w-[840px]'>
      <div className='flex flex-col gap-4'>
        {voucher.issues.length > 0 && <p className='text-[13px] font-semibold text-semantic-error'>目前的問題：{voucher.issues.map(issueLabel).join('、')}</p>}
        <div className='flex flex-col gap-3 nav:flex-row nav:items-start'>
          <div className='flex flex-col gap-1.5 nav:w-[200px]'>
            <span className='text-sm font-semibold text-neutral-dark'>傳票號碼</span>
            <TextInput aria-label='傳票號碼' value={voucherNo} maxLength={64} onChange={e => setVoucherNo(e.target.value)} />
          </div>
          <div className='flex flex-col gap-1.5 nav:w-[200px]'>
            <span className='text-sm font-semibold text-neutral-dark'>日期</span>
            <DatePicker value={date ? new Date(year, month - 1, day) : undefined} onChange={d => setDate(d ? formatLocalDate(d) : '')} keepInputFocus />
            {date !== '' && baseDate && date < baseDate && <span className='text-xs text-semantic-warm-dark'>早於開帳基準日，這張傳票不會匯入</span>}
          </div>
        </div>

        <ul className='flex flex-col gap-3'>
          {lines.map(line => (
            <li key={line.key} className='grid grid-cols-1 gap-2 rounded-md bg-surface-off-white p-3 nav:grid-cols-[110px_1fr_1.2fr_100px_150px_44px] nav:items-center'>
              <TextInput aria-label='科目代號' placeholder='科目代號' value={line.subject} onChange={e => updateLine(line.key, { subject: e.target.value })} />
              <TextInput aria-label='科目名稱' placeholder='科目名稱' value={line.subjectName ?? ''} onChange={e => updateLine(line.key, { subjectName: e.target.value })} />
              <TextInput aria-label='摘要' placeholder='摘要' value={line.summary ?? ''} onChange={e => updateLine(line.key, { summary: e.target.value })} />
              <SegmentedControl
                size='sm'
                options={[
                  { value: '1', label: '借' },
                  { value: '2', label: '貸' },
                ]}
                value={line.drcr}
                onChange={drcr => updateLine(line.key, { drcr })}
              />
              <MoneyInput value={line.amount} onChange={amount => updateLine(line.key, { amount })} />
              <button
                type='button'
                aria-label='刪除此列'
                onClick={() => setLines(prev => prev.filter(l => l.key !== line.key))}
                className='flex h-11 w-11 items-center justify-center justify-self-end text-neutral-mid hover:text-semantic-error'
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>

        <button type='button' onClick={addLine} className='flex min-h-11 items-center gap-1 self-start text-[13px] font-semibold text-brand-blue hover:underline'>
          <Plus size={14} />
          新增一列
        </button>

        <p className='text-sm tabular-nums text-neutral-dark'>
          借方 {fmtCurrency(debitTotal)}　貸方 {fmtCurrency(creditTotal)}
        </p>

        <div className='flex flex-wrap items-center justify-end gap-3'>
          {(error || serverError) && <span className='mr-auto text-[13px] font-semibold text-semantic-error'>{serverError || error}</span>}
          {onRestore && (
            <Button variant='ghost' onClick={restore} disabled={saving}>
              清除我的修改
            </Button>
          )}
          <Button variant='ghost' onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button disabled={error !== '' || saving} onClick={submit}>
            {saving ? '儲存中…' : '儲存'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
