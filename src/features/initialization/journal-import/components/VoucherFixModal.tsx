'use client';

import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import Modal from '@/components/ui/Modal';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import SubjectSelect from '@/components/ui/SubjectSelect';
import TextInput from '@/components/ui/TextInput';
import { fmtCurrency, formatLocalDate } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { analyzeVoucher } from '../analyze';
import { MOCK_SUBJECT_NAMES } from '../mockData';
import type { AnalyzedVoucher, JournalLine, VoucherFix } from '../types';

interface VoucherFixModalProps {
  voucher: AnalyzedVoucher;
  baseDate: string;
  openDate: string;
  onClose: () => void;
  onSave: (fix: VoucherFix) => void;
}

type EditingLine = JournalLine & { key: number; subjectName: string };

/** 有問題傳票的手動修改彈窗：日期與明細都可改，借貸平衡且資料齊全才能儲存 */
export function VoucherFixModal({ voucher, baseDate, openDate, onClose, onSave }: VoucherFixModalProps) {
  const [date, setDate] = useState(voucher.date);
  const [lines, setLines] = useState<EditingLine[]>(() =>
    voucher.lines.map((line, key) => ({ ...line, key, subjectName: MOCK_SUBJECT_NAMES[line.subjectCode] ?? '' })),
  );

  const updateLine = (key: number, patch: Partial<EditingLine>) => setLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = () =>
    setLines(prev => [
      ...prev,
      { key: Math.max(-1, ...prev.map(l => l.key)) + 1, subjectCode: '', subjectName: '', summary: prev[0]?.summary ?? '', side: 'debit', amount: 0 },
    ]);

  const { debitTotal, creditTotal } = analyzeVoucher({ voucherNo: voucher.voucherNo, date, lines });
  const diff = Math.abs(debitTotal - creditTotal);
  const error = !date
    ? '請填寫日期'
    : openDate && date < openDate
      ? '日期不能早於公司設立日'
      : lines.length < 2 || lines.some(l => !l.subjectCode || l.amount <= 0)
        ? '至少要有兩列，且每列都要有科目與金額'
        : diff !== 0
          ? `借貸不平衡，差 ${fmtCurrency(diff)}`
          : '';

  const [year, month, day] = date.split('-').map(Number);

  return (
    <Modal open onClose={onClose} title={`補資料：傳票 ${voucher.voucherNo}`} widthClassName='max-w-[840px]'>
      <div className='flex flex-col gap-4'>
        <div className='flex flex-col gap-1.5 nav:w-[200px]'>
          <span className='text-sm font-semibold text-neutral-dark'>日期</span>
          <DatePicker value={date ? new Date(year, month - 1, day) : undefined} onChange={d => setDate(d ? formatLocalDate(d) : '')} keepInputFocus />
          {date !== '' && date < baseDate && <span className='text-xs text-semantic-warm-dark'>早於開帳基準日，這張傳票不會匯入</span>}
        </div>

        <ul className='flex flex-col gap-3'>
          {lines.map(line => (
            <li key={line.key} className='grid grid-cols-1 gap-2 rounded-md bg-surface-off-white p-3 nav:grid-cols-[1.3fr_1.3fr_100px_150px_44px] nav:items-center'>
              <SubjectSelect
                value={line.subjectCode ? { subjectCode: line.subjectCode, name: line.subjectName } : null}
                onChange={s => updateLine(line.key, { subjectCode: s.subjectCode, subjectName: s.name })}
              />
              <TextInput aria-label='摘要' placeholder='摘要' value={line.summary} onChange={e => updateLine(line.key, { summary: e.target.value })} />
              <SegmentedControl
                size='sm'
                options={[
                  { value: 'debit', label: '借' },
                  { value: 'credit', label: '貸' },
                ]}
                value={line.side}
                onChange={side => updateLine(line.key, { side })}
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
          {error && <span className='mr-auto text-[13px] font-semibold text-semantic-error'>{error}</span>}
          <Button variant='ghost' onClick={onClose}>
            取消
          </Button>
          <Button
            disabled={error !== ''}
            onClick={() => onSave({ date, lines: lines.map(({ subjectCode, summary, side, amount }) => ({ subjectCode, summary, side, amount })) })}
          >
            儲存
          </Button>
        </div>
      </div>
    </Modal>
  );
}
