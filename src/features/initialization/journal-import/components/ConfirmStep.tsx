'use client';

import { listVouchers, type JournalVoucher } from '@/api/journalImport';
import Badge from '@/components/ui/Badge';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { useState } from 'react';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { useServerPage } from './useServerPage';

const PAGE_SIZE = 20;

/** 使用者對重複傳票做過的選擇；沒有選擇回傳 null */
function decisionOf(v: JournalVoucher) {
  if (v.dupAction === 'skip') return { label: '不匯入', tone: 'neutral' as const };
  if (v.dupAction === 'overwrite') return { label: '覆寫原本那張', tone: 'error' as const };
  if (v.similarAcknowledged) return { label: '已確認不是重複', tone: 'info' as const };
  return null;
}

/** 傳票明細表：可搜尋、分頁（後端分頁），列出開帳基準日之後的傳票；對重複傳票做過的選擇可在這裡撤回 */
function VoucherTable({ controller }: { controller: JournalImportController }) {
  const { batch, setDuplicateAction, acknowledgeSimilar, setStage, working } = controller;
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState('');
  // 匯到一半中斷時，還沒寫入的傳票仍可改
  const canUndo = batch?.status === 'ANALYZED' && !working;

  /** 撤回後這張傳票又變成待處理，直接帶回檢查頁 */
  const undo = async (v: JournalVoucher) => {
    setUndoing(true);
    setUndoError('');
    const message = v.dupAction ? await setDuplicateAction(v.voucherKey, '') : await acknowledgeSimilar(v.voucherKey, false);
    setUndoing(false);
    if (message) setUndoError(message);
    else setStage('review');
  };

  const batchId = controller.batch?.batchId;
  const list = useServerPage<JournalVoucher>(Boolean(batchId), PAGE_SIZE, controller.listStamp, ({ page, pageSize, q }) =>
    listVouchers(batchId as string, { filter: 'importable', q, page, pageSize }),
  );
  return (
    <div className='flex flex-col gap-3'>
      <SearchBox value={list.query} onChange={list.setQuery} placeholder='搜尋傳票號碼、日期、摘要、金額' />
      <div className='overflow-x-auto'>
        <table className='w-full min-w-[640px] text-left text-sm'>
          <thead>
            <tr className='border-b border-neutral-blue-gray/30 text-xs font-semibold text-neutral-mid'>
              <th className='py-2 pr-3'>日期</th>
              <th className='py-2 pr-3'>傳票號碼</th>
              <th className='py-2 pr-3'>摘要</th>
              <th className='py-2 pr-3 text-right'>金額</th>
              <th className='py-2'>重複處理</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map(v => {
              const decision = decisionOf(v);
              return (
              <tr key={v.voucherKey} className='border-b border-neutral-blue-gray/20 last:border-0'>
                <td className='py-2.5 pr-3 text-[13px] text-neutral-mid'>{formatYyyymmddRoc(v.date)}</td>
                <td className='py-2.5 pr-3 font-mono text-[13px]'>{v.voucherNo}</td>
                <td className='max-w-[260px] truncate py-2.5 pr-3 text-[13px]'>{v.lines[0]?.summary}</td>
                <td className='py-2.5 pr-3 text-right text-[13px] tabular-nums'>{fmtCurrency(v.debitTotal)}</td>
                <td className='whitespace-nowrap py-2.5 text-[13px]'>
                  {decision && (
                    <span className='flex items-center gap-2'>
                      <Badge tone={decision.tone}>{decision.label}</Badge>
                      {canUndo && !v.posted && !v.skipped && (
                        <button type='button' disabled={undoing} onClick={() => undo(v)} className='min-h-9 font-semibold text-brand-blue hover:underline disabled:opacity-50'>
                          撤回
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={5} className='py-6 text-center text-sm text-neutral-mid'>
                  {list.loading ? '讀取中…' : list.error || '沒有符合的資料'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {undoError && (
        <p role='alert' className='text-[13px] font-semibold text-semantic-error'>
          {undoError}
        </p>
      )}
      <span className='text-[13px] text-neutral-mid'>
        共 {list.total.toLocaleString()} 筆，顯示第 {list.rangeStart}–{list.rangeEnd} 筆
      </span>
      <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />
    </div>
  );
}

/** 步驟三：匯入前的日記帳預覽，確認前什麼都還沒寫入 */
export function ConfirmStep({ controller }: { controller: JournalImportController }) {
  const { summary, confirmFailed, importStatus, deferred, confirmLabel, batch } = controller;
  if (!summary) return null;
  const { period } = summary;

  return (
    <>
      <SectionCard title={`${confirmLabel}後，系統將寫入以下資料`}>
        <p className='text-sm leading-relaxed text-neutral-dark'>
          開帳基準日之後共 <strong>{period.importable.toLocaleString()} 張傳票</strong>。{batch?.status === 'IMPORTED' ? <strong>已寫入帳簿</strong> : <strong>按下「{confirmLabel}」前，資料尚未寫入</strong>}，可先檢視。標示「不匯入」的傳票不會寫入；標示「覆寫原本那張」的，原交易與它的發票會作廢。
        </p>
      </SectionCard>

      <SectionCard title='日記帳'>
        <VoucherTable controller={controller} />
      </SectionCard>

      {!deferred && <div className='rounded-md bg-surface-cream p-4'>
        <p className='text-sm font-bold text-neutral-dark'>資料量較大時，匯入需要數分鐘</p>
        <p className='mt-1 text-[13px] leading-relaxed text-neutral-mid'>匯入在背景執行，期間可離開此頁面，回來會接續顯示進度。</p>
        {confirmFailed && importStatus !== 'done' && (
          <p className='mt-2 text-[13px] font-semibold text-semantic-warm-dark'>上一次匯入沒有全部完成。再按一次「{confirmLabel}」會接續未完成的部分，已寫入的不會重複。</p>
        )}
      </div>}
    </>
  );
}
