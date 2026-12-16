'use client';

import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import TabBar from '@/components/ui/TabBar';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AnalyzedVoucher, VoucherKind } from '../types';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { usePagedSearch } from './usePagedSearch';

const PAGE_SIZE = 5;

function matchesVoucher(v: AnalyzedVoucher, q: string): boolean {
  return v.voucherNo.includes(q) || v.date.includes(q) || v.lines.some(l => l.summary.toLowerCase().includes(q) || String(l.amount).includes(q));
}

/** 傳票明細表：可搜尋、分頁 */
function VoucherTable({ vouchers }: { vouchers: AnalyzedVoucher[] }) {
  const list = usePagedSearch(vouchers, matchesVoucher, PAGE_SIZE);
  return (
    <div className='flex flex-col gap-3'>
      <SearchBox value={list.query} onChange={list.setQuery} placeholder='搜尋傳票號碼、日期、摘要、金額' />
      <div className='overflow-x-auto'>
        <table className='w-full min-w-[520px] text-left text-sm'>
          <thead>
            <tr className='border-b border-neutral-blue-gray/30 text-xs font-semibold text-neutral-mid'>
              <th className='py-2 pr-3'>日期</th>
              <th className='py-2 pr-3'>傳票號碼</th>
              <th className='py-2 pr-3'>摘要</th>
              <th className='py-2 text-right'>金額</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map(v => (
              <tr key={v.voucherNo} className='border-b border-neutral-blue-gray/20 last:border-0'>
                <td className='py-2.5 pr-3 text-[13px] text-neutral-mid'>{formatYyyymmddRoc(v.date)}</td>
                <td className='py-2.5 pr-3 font-mono text-[13px]'>{v.voucherNo}</td>
                <td className='max-w-[260px] truncate py-2.5 pr-3 text-[13px]'>{v.lines[0]?.summary}</td>
                <td className='py-2.5 text-right text-[13px] tabular-nums'>{fmtCurrency(v.debitTotal)}</td>
              </tr>
            ))}
            {list.pageItems.length === 0 && (
              <tr>
                <td colSpan={4} className='py-6 text-center text-sm text-neutral-mid'>
                  沒有符合的資料
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <span className='text-[13px] text-neutral-mid'>
        共 {list.total.toLocaleString()} 筆，顯示第 {list.rangeStart}–{list.rangeEnd} 筆
      </span>
      <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />
    </div>
  );
}

interface GroupProps {
  title: string;
  count: number;
  unit: string;
  description: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/** 可收合的分類區塊：標題列顯示筆數，展開看明細 */
function Group({ title, count, unit, description, defaultOpen = false, children }: GroupProps) {
  const [open, setOpen] = useState(defaultOpen);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <section className='rounded-lg border border-neutral-blue-gray/30 bg-white'>
      <button type='button' aria-expanded={open} onClick={() => setOpen(o => !o)} className='flex min-h-[72px] w-full items-center gap-4 px-5 py-4 text-left'>
        <span className='flex flex-1 flex-col gap-0.5'>
          <span className='text-[15px] font-bold text-neutral-dark'>{title}</span>
          <span className='text-[13px] text-neutral-mid'>{description}</span>
        </span>
        <span className='text-sm text-neutral-mid'>
          <strong className='text-[22px] font-bold text-neutral-dark'>{count.toLocaleString()}</strong> {unit}
        </span>
        <Chevron size={16} className='shrink-0 text-brand-blue' />
      </button>
      {open && count > 0 && <div className='px-5 pb-5'>{children}</div>}
    </section>
  );
}

/** 步驟三：匯入前的分類預覽，確認前什麼都還沒寫入 */
export function ConfirmStep({ controller }: { controller: JournalImportController }) {
  const { importable, countByKind } = controller;
  const [bookTab, setBookTab] = useState<'sales' | 'purchase'>('sales');

  const byKind = useMemo(() => {
    const groups: Record<VoucherKind, AnalyzedVoucher[]> = { sales: [], purchase: [], bank: [], other: [] };
    importable.forEach(v => groups[v.kind].push(v));
    return groups;
  }, [importable]);

  const bankRows = controller.bankRows;

  return (
    <>
      <SectionCard title='確認匯入後，系統將寫入以下資料'>
        <p className='text-sm leading-relaxed text-neutral-dark'>
          共 <strong>{importable.length.toLocaleString()} 張傳票</strong>，已略過的有問題傳票不會匯入。<strong>按下「確認匯入」前，資料尚未寫入</strong>，可先檢視。
        </p>
      </SectionCard>

      <Group title='銷項與進項帳簿' count={countByKind.sales + countByKind.purchase} unit='張' description='寫入銷項、進項帳簿，可供後續查詢與對帳' defaultOpen>
        <TabBar
          className='mb-3 border-b border-neutral-blue-gray/30'
          value={bookTab}
          onChange={setBookTab}
          options={[
            { value: 'sales', label: `銷項 ${countByKind.sales.toLocaleString()}` },
            { value: 'purchase', label: `進項 ${countByKind.purchase.toLocaleString()}` },
          ]}
        />
        <VoucherTable key={bookTab} vouchers={byKind[bookTab]} />
      </Group>

      <Group title='銀行交易' count={countByKind.bank} unit='張' description='歸入已設定的銀行帳戶，可用於銀行對帳'>
        <VoucherTable vouchers={byKind.bank} />
      </Group>

      <Group title='僅記入日記帳的傳票' count={countByKind.other} unit='張' description='如折舊等內部分錄，不列入銷項、進項，但會納入報表'>
        <VoucherTable vouchers={byKind.other} />
      </Group>

      <Group title='新增子科目' count={bankRows.length} unit='個' description='銀行存款依帳戶建立子科目，名稱沿用原檔'>
        <ul className='flex flex-col gap-1.5 text-sm text-neutral-dark'>
          {bankRows.map(({ subject, account }) => (
            <li key={subject.code}>
              {subject.code} {subject.name}
              <span className='text-neutral-mid'> → {account ? `${account.nickname}（${account.bankName} ${account.accountNumber}）` : '尚未對應銀行帳戶'}</span>
            </li>
          ))}
        </ul>
      </Group>

      <div className='rounded-md bg-surface-cream p-4'>
        <p className='text-sm font-bold text-neutral-dark'>資料量較大時，匯入需要數分鐘</p>
        {/* TODO: 背景匯入與完成通知待後端匯入 API；目前是假資料，按下確認只是模擬等待 */}
        <p className='mt-1 text-[13px] leading-relaxed text-neutral-mid'>匯入將在背景執行，完成後會通知，期間可離開此頁面。</p>
      </div>
    </>
  );
}
