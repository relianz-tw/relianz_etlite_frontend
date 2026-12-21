'use client';

import { listVouchers, type JournalVoucher } from '@/api/journalImport';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { useServerPage } from './useServerPage';

const PAGE_SIZE = 20;

/** 傳票明細表：可搜尋、分頁（後端分頁），只列會匯入的傳票 */
function VoucherTable({ controller }: { controller: JournalImportController }) {
  const batchId = controller.batch?.batchId;
  const list = useServerPage<JournalVoucher>(Boolean(batchId), PAGE_SIZE, controller.listStamp, ({ page, pageSize, q }) =>
    listVouchers(batchId as string, { filter: 'importable', q, page, pageSize }),
  );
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
            {list.items.map(v => (
              <tr key={v.voucherKey} className='border-b border-neutral-blue-gray/20 last:border-0'>
                <td className='py-2.5 pr-3 text-[13px] text-neutral-mid'>{formatYyyymmddRoc(v.date)}</td>
                <td className='py-2.5 pr-3 font-mono text-[13px]'>{v.voucherNo}</td>
                <td className='max-w-[260px] truncate py-2.5 pr-3 text-[13px]'>{v.lines[0]?.summary}</td>
                <td className='py-2.5 text-right text-[13px] tabular-nums'>{fmtCurrency(v.debitTotal)}</td>
              </tr>
            ))}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={4} className='py-6 text-center text-sm text-neutral-mid'>
                  {list.loading ? '讀取中…' : list.error || '沒有符合的資料'}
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

/** 步驟三：匯入前的日記帳預覽，確認前什麼都還沒寫入 */
export function ConfirmStep({ controller }: { controller: JournalImportController }) {
  const { summary, confirmFailed, importStatus } = controller;
  if (!summary) return null;
  const { period } = summary;

  return (
    <>
      <SectionCard title='確認匯入後，系統將寫入以下資料'>
        <p className='text-sm leading-relaxed text-neutral-dark'>
          共 <strong>{period.importable.toLocaleString()} 張傳票</strong>。<strong>按下「確認匯入」前，資料尚未寫入</strong>，可先檢視。
        </p>
      </SectionCard>

      <SectionCard title='日記帳'>
        <VoucherTable controller={controller} />
      </SectionCard>

      <div className='rounded-md bg-surface-cream p-4'>
        <p className='text-sm font-bold text-neutral-dark'>資料量較大時，匯入需要數分鐘</p>
        <p className='mt-1 text-[13px] leading-relaxed text-neutral-mid'>匯入在背景執行，期間可離開此頁面，回來會接續顯示進度。</p>
        {confirmFailed && importStatus !== 'done' && (
          <p className='mt-2 text-[13px] font-semibold text-semantic-warm-dark'>上一次匯入沒有全部完成。再按一次「確認匯入」會接續未完成的部分，已寫入的不會重複。</p>
        )}
      </div>
    </>
  );
}
