'use client';

import type { JournalVoucher } from '@/api/journalImport';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { issueLabel } from '../checks';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { useLocalPage } from './useLocalPage';
import { VoucherFixModal } from './VoucherFixModal';

const PAGE_SIZE = 5;

/** 這張傳票的問題文字：可能同時有多個，不平衡的附上差額 */
function issueText(v: JournalVoucher): string {
  return v.issues.map(code => (code === 'UNBALANCED' ? `${issueLabel(code)}，差 ${fmtCurrency(Math.abs(v.debitTotal - v.creditTotal))}` : issueLabel(code))).join('、');
}

/** 關鍵字比對傳票號碼、日期（西元或民國）、摘要、金額 */
function matches(v: JournalVoucher, keyword: string): boolean {
  const texts = [v.voucherNo, v.date, v.date && formatYyyymmddRoc(v.date), ...v.lines.flatMap(line => [line.summary ?? '', String(line.amount)])];
  return texts.some(text => text.toLowerCase().includes(keyword));
}

/** 檢查結果：借貸不平衡或缺資料的傳票，無法匯入；一定要逐張補齊，不提供略過。重複的傳票另在 DuplicateList 處理 */
export function IssueList({ controller, stepNumber }: { controller: JournalImportController; stepNumber: number }) {
  const { batch, summary, issues, fixVoucher, restoreVoucher, restoreAllFixed, highIssueRate } = controller;
  const issueCount = issues.toFix.length;
  const [editing, setEditing] = useState<JournalVoucher | null>(null);
  const [confirmingRestore, setConfirmingRestore] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [query, setQuery] = useState('');
  const keyword = query.trim().toLowerCase();
  const matched = keyword ? issues.toFix.filter(v => matches(v, keyword)) : issues.toFix;
  const list = useLocalPage(matched, PAGE_SIZE);

  if (!summary) return null;

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={stepNumber} />
        <h2 className='text-base font-semibold text-neutral-dark'>{issueCount > 0 ? `${issueCount.toLocaleString()} 張傳票有問題，需要補資料` : '有問題的傳票都已補齊'}</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        同一張傳票的借方合計與貸方合計必須相等，每張都要有日期，且日期不能早於公司設立日；摘要裡的發票號碼不能與系統已有的發票重複。這些傳票不符合，
        <strong>必須逐張補齊後才能繼續</strong>，通常是原始檔案資料不完整，而非操作錯誤。
      </p>

      {highIssueRate && (
        <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span className='text-[13px] leading-relaxed'>有問題的傳票比例偏高，這份檔案可能不完整。建議向檔案提供者重新取得完整檔案後再上傳，會比逐張補資料省事。</span>
        </div>
      )}

      {issueCount > 0 ? (
        <>
          <div className='rounded-md bg-surface-off-white p-3 text-[13px] text-neutral-mid'>
            請點右側「補資料」逐張補齊{summary.balance.difference > 0 && <>，不平衡差額合計 <strong className='text-neutral-dark'>{fmtCurrency(summary.balance.difference)}</strong></>}。全部補齊後才能進入下一步。
          </div>

          <SearchBox value={query} onChange={setQuery} placeholder='搜尋傳票號碼、日期、摘要、金額' />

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
                {list.items.map(v => (
                  <tr key={v.voucherKey} className='border-b border-neutral-blue-gray/20 last:border-0'>
                    <td className='py-2.5 pr-3 font-mono text-[13px]'>{v.voucherNo}</td>
                    <td className='py-2.5 pr-3 text-[13px] text-neutral-mid'>{v.date ? formatYyyymmddRoc(v.date) : '—'}</td>
                    <td className='max-w-[220px] truncate py-2.5 pr-3 text-[13px]'>{v.lines[0]?.summary}</td>
                    <td className='py-2.5 pr-3 text-right text-[13px] tabular-nums'>{fmtCurrency(v.debitTotal)}</td>
                    <td className='py-2.5 pr-3 text-right text-[13px] tabular-nums'>{fmtCurrency(v.creditTotal)}</td>
                    <td className='py-2.5 pr-3 text-[13px] font-semibold text-semantic-error'>{issueText(v)}</td>
                    <td className='whitespace-nowrap py-2.5 text-right'>
                      <button type='button' onClick={() => setEditing(v)} className='min-h-9 px-2 text-[13px] font-semibold text-brand-blue hover:underline'>
                        補資料
                      </button>
                    </td>
                  </tr>
                ))}
                {list.items.length === 0 && (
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
              共 {matched.length.toLocaleString()} 張，顯示第 {list.rangeStart}–{list.rangeEnd} 張
            </span>
          </div>
          <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />
        </>
      ) : (
        <p className='text-sm font-semibold text-semantic-success'>全部有問題的傳票都已處理</p>
      )}

      <div className='flex flex-wrap items-center gap-2 text-[13px] text-neutral-mid'>
        {confirmingRestore ? (
          <>
            <span>確定要清除所有修改、回到原檔內容嗎？</span>
            <button
              type='button'
              onClick={async () => {
                setRestoreError((await restoreAllFixed()) ?? '');
                setConfirmingRestore(false);
              }}
              className='font-semibold text-semantic-error hover:underline'
            >
              確定清除
            </button>
            <button type='button' onClick={() => setConfirmingRestore(false)} className='font-semibold text-brand-blue hover:underline'>
              取消
            </button>
          </>
        ) : (
          <button type='button' onClick={() => setConfirmingRestore(true)} className='font-semibold text-brand-blue hover:underline'>
            清除所有修改
          </button>
        )}
        {restoreError && <span className='text-semantic-error'>{restoreError}</span>}
      </div>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>若差額很大（例如整張傳票只有單邊金額），多半是檔案缺漏資料；此類過多時，建議向檔案提供者重新取得完整檔案。</p>
      {editing && (
        <VoucherFixModal
          voucher={editing}
          baseDate={batch?.openingDate ?? ''}
          openDate={batch?.establishDate ?? ''}
          onClose={() => setEditing(null)}
          onSave={async body => {
            const message = await fixVoucher(editing.voucherKey, body);
            if (message === null) setEditing(null);
            return message;
          }}
          onRestore={
            editing.modified
              ? async () => {
                  const message = await restoreVoucher(editing.voucherKey);
                  if (message === null) setEditing(null);
                  return message;
                }
              : undefined
          }
        />
      )}
    </SectionCard>
  );
}
