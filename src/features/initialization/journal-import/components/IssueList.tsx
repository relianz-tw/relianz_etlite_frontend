'use client';

import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { AnalyzedVoucher } from '../types';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { usePagedSearch } from './usePagedSearch';
import { VoucherFixModal } from './VoucherFixModal';

const PAGE_SIZE = 5;

function matchesVoucher(v: AnalyzedVoucher, q: string): boolean {
  return v.voucherNo.includes(q) || v.date.includes(q) || v.lines.some(l => l.summary.toLowerCase().includes(q) || String(l.amount).includes(q));
}

function issueLabel(v: AnalyzedVoucher): string {
  if (v.issue?.kind === 'unbalanced') return `差 ${fmtCurrency(v.issue.diff)}`;
  if (v.issue?.kind === 'beforeOpen') return '早於設立日';
  return '缺少日期';
}

/** 檢查結果①：借貸不平衡或缺資料的傳票，無法匯入；可手動補資料，或直接略過 */
export function IssueList({ controller }: { controller: JournalImportController }) {
  const { issues, unresolvedIssues, skipped, skipVoucher, skipAllIssues, restoreSkipped, fixVoucher, restoreFixed, fixedCount, baseDate, openDate, highIssueRate } = controller;
  const [editing, setEditing] = useState<AnalyzedVoucher | null>(null);
  const list = usePagedSearch(unresolvedIssues, matchesVoucher, PAGE_SIZE);
  const skippedCount = issues.filter(v => skipped.has(v.id)).length;
  // 只算「不平衡」的差額合計，缺日期的沒有差額
  const diffTotal = unresolvedIssues.reduce((sum, v) => sum + (v.issue?.kind === 'unbalanced' ? v.issue.diff : 0), 0);

  if (issues.length === 0 && fixedCount === 0) return null;

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={1} />
        <h2 className='text-base font-semibold text-neutral-dark'>{issues.length.toLocaleString()} 張傳票有問題，無法匯入</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        同一張傳票的借方合計與貸方合計必須相等，每張都要有日期，且日期不能早於公司設立日。這些傳票不符合，<strong>無法匯入</strong>，通常是原始檔案資料不完整，而非操作錯誤。
      </p>

      {highIssueRate && (
        <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span className='text-[13px] leading-relaxed'>有問題的傳票比例偏高，這份檔案可能不完整。建議向檔案提供者重新取得完整檔案後再上傳，而不是逐張略過。</span>
        </div>
      )}

      {unresolvedIssues.length > 0 ? (
        <>
          <div className='flex flex-wrap items-center gap-3 rounded-md bg-surface-off-white p-3'>
            <span className='text-[13px] text-neutral-mid'>
              可逐張補資料，或全部略過（之後可自行補登）{diffTotal > 0 && <>，差額合計 <strong className='text-neutral-dark'>{fmtCurrency(diffTotal)}</strong></>}。
            </span>
            <Button size='sm' className='ml-auto' onClick={skipAllIssues}>
              全部略過（{unresolvedIssues.length.toLocaleString()} 張）
            </Button>
          </div>

          <SearchBox value={list.query} onChange={list.setQuery} placeholder='搜尋傳票號碼、日期、摘要、金額' />

          <div className='overflow-x-auto'>
            <table className='w-full min-w-[620px] text-left text-sm'>
              <thead>
                <tr className='border-b border-neutral-blue-gray/30 text-xs font-semibold text-neutral-mid'>
                  <th className='py-2 pr-3'>傳票號碼</th>
                  <th className='py-2 pr-3'>日期</th>
                  <th className='py-2 pr-3'>摘要</th>
                  <th className='py-2 pr-3 text-right'>借方</th>
                  <th className='py-2 pr-3 text-right'>貸方</th>
                  <th className='py-2 pr-3'>問題</th>
                  <th className='py-2' />
                </tr>
              </thead>
              <tbody>
                {list.pageItems.map(v => (
                  <tr key={v.id} className='border-b border-neutral-blue-gray/20 last:border-0'>
                    <td className='py-2.5 pr-3 font-mono text-[13px]'>{v.voucherNo}</td>
                    <td className='py-2.5 pr-3 text-[13px] text-neutral-mid'>{v.date ? formatYyyymmddRoc(v.date) : '—'}</td>
                    <td className='max-w-[220px] truncate py-2.5 pr-3 text-[13px]'>{v.lines[0]?.summary}</td>
                    <td className='py-2.5 pr-3 text-right text-[13px] tabular-nums'>{fmtCurrency(v.debitTotal)}</td>
                    <td className='py-2.5 pr-3 text-right text-[13px] tabular-nums'>{fmtCurrency(v.creditTotal)}</td>
                    <td className='py-2.5 pr-3 text-[13px] font-semibold text-semantic-error'>{issueLabel(v)}</td>
                    <td className='whitespace-nowrap py-2.5 text-right'>
                      <button type='button' onClick={() => setEditing(v)} className='min-h-9 px-2 text-[13px] font-semibold text-brand-blue hover:underline'>
                        補資料
                      </button>
                      <button type='button' onClick={() => skipVoucher(v.id)} className='min-h-9 px-2 text-[13px] font-semibold text-brand-blue hover:underline'>
                        略過
                      </button>
                    </td>
                  </tr>
                ))}
                {list.pageItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className='py-6 text-center text-sm text-neutral-mid'>
                      沒有符合的傳票
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className='flex items-center justify-between text-[13px] text-neutral-mid'>
            <span>
              共 {list.total.toLocaleString()} 張，顯示第 {list.rangeStart}–{list.rangeEnd} 張
            </span>
          </div>
          <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />
        </>
      ) : (
        <p className='text-sm font-semibold text-semantic-success'>全部有問題的傳票都已處理</p>
      )}

      {fixedCount > 0 && (
        <p className='text-[13px] text-neutral-mid'>
          已手動修改 {fixedCount.toLocaleString()} 張。
          <button type='button' onClick={restoreFixed} className='ml-1 font-semibold text-brand-blue hover:underline'>
            全部還原
          </button>
        </p>
      )}
      {skippedCount > 0 && (
        <p className='text-[13px] text-neutral-mid'>
          已略過 {skippedCount.toLocaleString()} 張，不會匯入。
          <button type='button' onClick={restoreSkipped} className='ml-1 font-semibold text-brand-blue hover:underline'>
            全部還原
          </button>
        </p>
      )}
      <p className='text-[13px] leading-relaxed text-neutral-mid'>若差額很大（例如整張傳票只有單邊金額），多半是檔案缺漏資料；此類過多時，建議向檔案提供者重新取得完整檔案。</p>
      {editing && (
        <VoucherFixModal
          voucher={editing}
          baseDate={baseDate}
          openDate={openDate}
          onClose={() => setEditing(null)}
          onSave={fix => {
            fixVoucher(editing.id, fix);
            setEditing(null);
          }}
        />
      )}
    </SectionCard>
  );
}
