'use client';

import { listInvoiceBooks } from '@/api/invoiceBook';
import type { JournalInvoice, JournalVoucher, JournalVoucherLine, VoucherFixBody } from '@/api/journalImport';
import type { InvoiceBookDto } from '@/api/types';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import DatePicker from '@/components/ui/DatePicker';
import Modal from '@/components/ui/Modal';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import Select from '@/components/ui/Select';
import TextInput from '@/components/ui/TextInput';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { fmtCurrency, formatLocalDate } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { issueLabel } from '../checks';

interface VoucherFixModalProps {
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

/** 進項憑證種類（對應 API voucherKind） */
const PURCHASE_KIND_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: '一般發票' },
  { value: '2', label: '交通通聯' },
  { value: '3', label: '水電瓦斯' },
  { value: '4', label: '進口稅單' },
  { value: '0', label: '收據（無稅額）' },
];

/** 後端 missingInvoiceFields → 畫面上的欄位名稱；交易對象依銷項／進項另加「買方」「賣方」 */
const INVOICE_FIELD_LABELS: Record<string, string> = {
  invoiceNum: '發票號碼',
  alphabeticLetter: '發票字軌',
  invoiceDate: '發票日期',
  invoiceBookUuid: '發票本',
  voucherKind: '憑證種類',
  netAmount: '未稅金額',
  taxAmount: '稅額',
  taxFreeAmount: '免稅金額',
  others: '其他費用',
  importTaxNumber: '進口稅單號碼',
};

function invoiceFieldLabel(key: string, isSales: boolean): string {
  const party = isSales ? '買方' : '賣方';
  if (key === 'counterpartyName') return `${party}名稱`;
  if (key === 'counterpartyType' || key === 'counterpartyUuid') return `${party}資料`;
  return INVOICE_FIELD_LABELS[key] ?? key;
}

const toDate = (ymd: string): Date | undefined => (/^\d{8}$/.test(ymd) ? new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8))) : undefined);
const toYmd = (d: Date | undefined): string => (d ? formatLocalDate(d).replace(/-/g, '') : '');

/** 發票日期所屬的民國年與期別（單月起算：1、3、5…），供查銷項發票本 */
function invoicePeriod(ymd: string): { year: number; phase: number } | null {
  if (!/^\d{8}$/.test(ymd)) return null;
  const month = Number(ymd.slice(4, 6));
  return { year: Number(ymd.slice(0, 4)) - 1911, phase: month % 2 === 1 ? month : month - 1 };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-sm font-semibold text-neutral-dark'>{label}</span>
      {children}
    </div>
  );
}

/** 有問題傳票的手動修改彈窗：日期、明細、發票資料都可改，是否合格以後端檢查為準 */
export function VoucherFixModal({ voucher, baseDate, openDate, onClose, onSave, onRestore }: VoucherFixModalProps) {
  const [date, setDate] = useState(voucher.date);
  const [lines, setLines] = useState<EditingLine[]>(() => voucher.lines.map((line, key) => ({ ...line, key })));
  const hasInvoice = voucher.invoice !== null || voucher.kind === 'sales' || voucher.kind === 'purchase';
  const isSales = voucher.kind === 'sales';
  const [invoice, setInvoice] = useState<JournalInvoice>(() => voucher.invoice ?? {});
  const [books, setBooks] = useState<InvoiceBookDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const updateLine = (key: number, patch: Partial<JournalVoucherLine>) => setLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const updateInvoice = (patch: Partial<JournalInvoice>) => setInvoice(prev => ({ ...prev, ...patch }));
  const addLine = () =>
    setLines(prev => [...prev, { key: Math.max(-1, ...prev.map(l => l.key)) + 1, subject: '', subjectName: '', summary: prev[0]?.summary ?? '', drcr: '1', amount: 0 }]);

  // 銷項要選發票本：依發票日期所屬期別查詢
  const period = isSales ? invoicePeriod(invoice.invoiceDate ?? '') : null;
  const periodKey = period ? `${period.year}-${period.phase}` : '';
  useEffect(() => {
    if (!period) {
      setBooks([]);
      return;
    }
    let cancelled = false;
    listInvoiceBooks(period)
      .then(result => {
        if (!cancelled) setBooks(result.invoiceBook);
      })
      .catch(() => {
        if (!cancelled) setBooks([]);
      });
    return () => {
      cancelled = true;
    };
    // period 由 periodKey 決定，只在期別改變時重查
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodKey]);

  // 只用來在彈窗內即時提示，是否合格以後端檢查為準
  const debitTotal = lines.filter(l => l.drcr === '1').reduce((sum, l) => sum + l.amount, 0);
  const creditTotal = lines.filter(l => l.drcr === '2').reduce((sum, l) => sum + l.amount, 0);
  const diff = Math.abs(debitTotal - creditTotal);
  const error = !date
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
      voucherNo: voucher.voucherNo,
      date,
      lines: lines.map(({ key: _key, ...line }) => line),
      // 發票號碼已含字軌時不能再帶 alphabeticLetter，後端會把兩者接在一起檢查格式
      ...(hasInvoice ? { invoice: /^[A-Z]{2}/.test(invoice.invoiceNum ?? '') ? { ...invoice, alphabeticLetter: '' } : invoice } : {}),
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
    <Modal open onClose={onClose} title={`補資料：傳票 ${voucher.voucherNo}`} widthClassName='max-w-[840px]'>
      <div className='flex flex-col gap-4'>
        {voucher.issues.length > 0 && <p className='text-[13px] font-semibold text-semantic-error'>目前的問題：{voucher.issues.map(issueLabel).join('、')}</p>}
        {Boolean(voucher.missingInvoiceFields?.length) && (
          <p className='text-[13px] text-semantic-error'>
            發票缺漏或不符的欄位：{Array.from(new Set(voucher.missingInvoiceFields?.map(key => invoiceFieldLabel(key, isSales)))).join('、')}
          </p>
        )}

        <div className='flex flex-col gap-1.5 nav:w-[200px]'>
          <span className='text-sm font-semibold text-neutral-dark'>日期</span>
          <DatePicker value={date ? new Date(year, month - 1, day) : undefined} onChange={d => setDate(d ? formatLocalDate(d) : '')} keepInputFocus />
          {date !== '' && baseDate && date < baseDate && <span className='text-xs text-semantic-warm-dark'>早於開帳基準日，這張傳票不會匯入</span>}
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

        {hasInvoice && (
          <section className='flex flex-col gap-3 rounded-md border border-neutral-blue-gray/30 p-4'>
            <h3 className='text-sm font-bold text-neutral-dark'>{isSales ? '銷項發票資料' : '進項發票資料'}</h3>
            <div className='grid grid-cols-1 gap-3 nav:grid-cols-2'>
              <Field label='發票號碼'>
                <TextInput value={invoice.invoiceNum ?? ''} onChange={e => updateInvoice({ invoiceNum: e.target.value.trim().toUpperCase() })} placeholder='例如 AB12345678' />
              </Field>
              <Field label='發票日期'>
                <DatePicker value={toDate(invoice.invoiceDate ?? '')} onChange={d => updateInvoice({ invoiceDate: toYmd(d) })} keepInputFocus />
              </Field>
              {!isSales && (
                <Field label='憑證種類'>
                  <Select widthClassName='w-full' value={String(invoice.voucherKind ?? 1)} onValueChange={value => updateInvoice({ voucherKind: Number(value) })}>
                    {PURCHASE_KIND_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {isSales && (
                <Field label='發票本'>
                  <Select
                    widthClassName='w-full'
                    value={invoice.invoiceBookUuid ?? ''}
                    onValueChange={value => updateInvoice({ invoiceBookUuid: value, alphabeticLetter: books.find(b => b.invoiceBookId === value)?.aphabeticLetter ?? '' })}
                  >
                    <option value='' disabled>
                      {period ? (books.length === 0 ? '此期別沒有發票本' : '請選擇發票本') : '請先填寫發票日期'}
                    </option>
                    {books.map(book => (
                      <option key={book.invoiceBookId} value={book.invoiceBookId}>
                        {book.name}　{book.aphabeticLetter}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label={isSales ? '買方統編' : '賣方統編'}>
                <TextInput value={invoice.counterpartyTaxId ?? ''} onChange={e => updateInvoice({ counterpartyTaxId: e.target.value.trim() })} inputMode='numeric' maxLength={8} />
              </Field>
              <Field label={isSales ? '買方名稱' : '賣方名稱'}>
                <TextInput value={invoice.counterpartyName ?? ''} onChange={e => updateInvoice({ counterpartyName: e.target.value })} />
              </Field>
              <Field label='未稅金額'>
                <MoneyInput value={invoice.netAmount ?? 0} onChange={netAmount => updateInvoice({ netAmount })} />
              </Field>
              <Field label='稅額'>
                <MoneyInput value={invoice.taxAmount ?? 0} onChange={taxAmount => updateInvoice({ taxAmount })} />
              </Field>
              <Field label='免稅金額'>
                <MoneyInput value={invoice.taxFreeAmount ?? 0} onChange={taxFreeAmount => updateInvoice({ taxFreeAmount })} />
              </Field>
            </div>
            {!isSales && (
              <label className='flex min-h-11 items-center gap-2 text-sm text-neutral-dark'>
                <Checkbox checked={invoice.deductible !== false} onChange={() => updateInvoice({ deductible: invoice.deductible === false })} aria-label='可扣抵進項稅額' />
                可扣抵進項稅額
              </label>
            )}
          </section>
        )}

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
