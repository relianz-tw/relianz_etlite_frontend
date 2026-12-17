'use client';

import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import { Zap } from 'lucide-react';
import { useState } from 'react';
import type { JournalImportController } from '../useJournalImport';

const PAGE_SIZE = 2;

/** 檢查結果②：系統沒把握的科目，用白話問用途，永遠有「待分類」可選，不會卡住 */
export function SubjectQuestions({ controller }: { controller: JournalImportController }) {
  const { parsed, answers, pendingQuestions, answerQuestion, acceptAllSuggestions } = controller;
  const [page, setPage] = useState(1);
  if (!parsed || parsed.questions.length === 0) return null;

  const questions = parsed.questions;
  const totalPages = Math.max(1, Math.ceil(questions.length / PAGE_SIZE));
  const pageQuestions = questions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={2} />
        <h2 className='text-base font-semibold text-neutral-dark'>{questions.length} 個會計科目待確認</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        系統已自動對應 {parsed.autoMappedSubjectCount} 個科目，以下 {questions.length} 個系統不太確定，請選擇最接近的用途。<strong>不確定時可選「待分類」</strong>，不影響繼續，之後仍可調整。
      </p>
      <div className='flex flex-wrap items-center gap-3 rounded-md bg-surface-off-white p-3'>
        <span className='text-[13px] text-neutral-mid'>不想逐項確認？</span>
        <Button variant='ghost' size='sm' className='ml-auto' onClick={acceptAllSuggestions} disabled={pendingQuestions.length === 0}>
          全部採用系統建議（{questions.length} 個）
        </Button>
      </div>

      {pageQuestions.map(question => {
        const selected = answers[question.subjectCode];
        return (
          <fieldset key={question.subjectCode} className='flex flex-col gap-3 rounded-lg border border-neutral-blue-gray/30 p-4'>
            <legend className='sr-only'>{question.subjectName}的用途</legend>
            <p className='text-[15px] font-semibold text-neutral-dark'>「{question.subjectName}」的用途為何？</p>
            <div className='flex flex-col gap-2'>
              {question.options.map(option => {
                const active = selected === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 ${
                      active ? 'border-[1.5px] border-brand-blue bg-brand-blue/5' : 'border-neutral-blue-gray/50 bg-white hover:bg-surface-off-white'
                    }`}
                  >
                    <input
                      type='radio'
                      name={`subject-${question.subjectCode}`}
                      checked={active}
                      onChange={() => answerQuestion(question.subjectCode, option.id)}
                      className='h-4 w-4 accent-brand-blue'
                    />
                    <span className='flex flex-1 flex-col'>
                      <span className='text-sm text-neutral-dark'>{option.label}</span>
                      <span className='text-xs text-neutral-mid'>{option.hint}</span>
                    </span>
                    {option.suggested && (
                      <span className='inline-flex items-center gap-1 rounded-sm bg-semantic-success/10 px-2 py-0.5 text-xs font-semibold text-semantic-success'>
                        <Zap size={12} className='fill-semantic-success' aria-hidden='true' />
                        系統建議
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <div className='text-[13px] text-neutral-mid'>
        已回答 {questions.length - pendingQuestions.length} 個，共 {questions.length} 個
      </div>
      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />}
    </SectionCard>
  );
}
