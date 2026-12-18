'use client';

import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import SubjectPicker from '@/components/ui/SubjectPicker';
import { ArrowRight, FileSpreadsheet, Layers, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import type { JournalImportController } from '../useJournalImport';
import { SearchBox } from './SearchBox';
import { usePagedSearch } from './usePagedSearch';

const PAGE_SIZE = 10;

/** 三欄對照：檔案科目｜箭頭｜系統科目。表頭與每一列共用，確保左右對得整齊 */
const ROW_GRID = 'nav:grid nav:grid-cols-[minmax(0,1fr)_32px_minmax(0,1.3fr)] nav:items-start nav:gap-3';

type SubjectRow = JournalImportController['subjectRows'][number];

function matchesRow({ subject }: SubjectRow, q: string): boolean {
  return subject.code.includes(q) || subject.name.toLowerCase().includes(q);
}

interface SubjectMappingProps {
  controller: JournalImportController;
  /** 回到銀行帳戶步驟新增帳戶（日記帳匯入緊接在銀行帳戶之後，上一步即是） */
  onAddBankAccount: () => void;
}

/**
 * 檢查結果②：原檔用到的每個會計科目（含銀行存款）都要對應到系統科目。
 * 系統推薦的先帶入並標綠框，使用者可用科目選擇器改選；銀行存款沒有推薦，要選上一步建立銀行帳戶時產生的子科目。
 */
export function SubjectMapping({ controller, onAddBankAccount }: SubjectMappingProps) {
  const { subjectRows, unmappedSubjectCount, chooseSubject } = controller;
  // 系統沒把握的排前面；排序只看原檔旗標、不看使用者選擇，選完不會跳位
  const sorted = useMemo(() => [...subjectRows].sort((a, b) => Number(b.subject.unsure) - Number(a.subject.unsure)), [subjectRows]);
  const list = usePagedSearch(sorted, matchesRow, PAGE_SIZE);
  if (subjectRows.length === 0) return null;
  const hasBank = subjectRows.some(row => row.subject.isBank);

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={2} />
        <h2 className='text-base font-semibold text-neutral-dark'>{subjectRows.length} 個會計科目要對應系統科目</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        檔案裡用到的每個科目，都要對應到系統的會計科目。系統已先帶入推薦（<strong className='text-semantic-success'>綠框</strong>），標示「請確認」的是系統不太確定的，您可以直接改選。
        銀行存款依帳戶分開記，請選擇上一步建立銀行帳戶時產生的「銀行存款」子科目。
      </p>

      <SearchBox value={list.query} onChange={list.setQuery} placeholder='搜尋檔案科目的代號或名稱' />

      <div className={`hidden ${ROW_GRID}`}>
        <div className='flex items-center gap-2 rounded-md bg-surface-warm px-3 py-2 text-sm font-semibold text-semantic-warm-dark'>
          <FileSpreadsheet size={16} aria-hidden='true' />
          您檔案裡的科目
        </div>
        <span />
        <div className='flex items-center gap-2 rounded-md bg-brand-blue/10 px-3 py-2 text-sm font-semibold text-brand-blue'>
          <Layers size={16} aria-hidden='true' />
          對應的系統科目
        </div>
      </div>

      <div className='flex flex-col gap-3'>
        {list.pageItems.map(row => {
          const { subject, value, picked } = row;
          // 還沒決定的銀行科目、或系統沒把握且使用者還沒改選的科目，提示使用者確認
          const needsAttention = !value || (subject.unsure && !picked);
          return (
            <div key={subject.code} className={`flex flex-col gap-2 rounded-md bg-surface-off-white p-3 ${ROW_GRID}`}>
              <div className='flex flex-col gap-1 border-l-[3px] border-brand-tan pl-3'>
                <span className='flex items-center gap-2 text-sm font-semibold text-neutral-dark'>
                  <span className='font-mono tabular-nums'>{subject.code}</span>
                  {subject.name}
                </span>
                {subject.isBank && <span className='text-xs text-neutral-mid'>銀行存款科目</span>}
                {needsAttention && (
                  <span className='flex items-center gap-1 text-xs text-semantic-warm-dark'>
                    <TriangleAlert size={12} aria-hidden='true' />
                    {value ? '系統不太確定，請確認' : subject.isBank ? '請選擇對應的銀行存款子科目' : '請選擇對應的系統科目'}
                  </span>
                )}
              </div>
              <ArrowRight aria-hidden='true' size={18} className='hidden self-center text-neutral-mid nav:block' />
              <SubjectPicker
                value={value}
                onChange={option => chooseSubject(subject.code, option)}
                aiPicked={!picked && value !== null}
                title={`選擇「${subject.name}」對應的科目`}
              />
            </div>
          );
        })}
        {list.pageItems.length === 0 && <p className='py-6 text-center text-sm text-neutral-mid'>沒有符合的科目</p>}
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2 text-[13px] text-neutral-mid'>
        <span>
          已對應 {subjectRows.length - unmappedSubjectCount} 個，共 {subjectRows.length} 個
          {unmappedSubjectCount > 0 && <strong className='ml-2 text-semantic-warm-dark'>尚有 {unmappedSubjectCount} 個沒有對應</strong>}
        </span>
        <span>
          第 {list.rangeStart}–{list.rangeEnd} 個，共 {list.total} 個
        </span>
      </div>
      <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      {hasBank && (
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='ghost' size='sm' onClick={onAddBankAccount}>
            找不到銀行子科目？新增銀行帳戶
          </Button>
          <span className='text-xs text-neutral-mid'>會回到上一步，新增後按「下一步」回來，目前的進度都會保留。</span>
        </div>
      )}
    </SectionCard>
  );
}
