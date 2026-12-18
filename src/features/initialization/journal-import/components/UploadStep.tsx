'use client';

import ImportDropSection from '@/components/ImportDropSection';
import SectionCard from '@/components/ui/SectionCard';
import { formatYyyymmddRoc } from '@/lib/utils';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { SYSTEM_FIELDS, rocYearsOf } from '../checks';
import type { JournalImportController } from '../useJournalImport';
import { FieldMappingCard } from './FieldMappingCard';

interface UploadStepProps {
  controller: JournalImportController;
  /** 開帳基準日（YYYY-MM-DD） */
  baseDate: string;
  /** 開帳年度（民國年），尚未選時為 null */
  openYear: number | null;
}

function ResultRow({ label, children, ok = true }: { label: string; children: React.ReactNode; ok?: boolean }) {
  const Icon = ok ? CircleCheck : TriangleAlert;
  return (
    <div className='flex items-start gap-2.5 text-sm'>
      <Icon size={16} className={`mt-0.5 shrink-0 ${ok ? 'text-semantic-success' : 'text-semantic-warm-dark'}`} />
      <span className='w-24 shrink-0 text-neutral-mid'>{label}</span>
      <strong className='font-semibold text-neutral-dark'>{children}</strong>
    </div>
  );
}

/** 步驟一：上傳檔案、看辨識結果；系統看不懂的欄位在這裡請使用者指定用途 */
export function UploadStep({ controller, baseDate, openYear }: UploadStepProps) {
  const { parsed, parseStatus, uploadFile, removeFile, mapping, columnsResolved, inPeriodCount, outOfPeriodCount } = controller;

  const dateRange = useMemo(() => {
    const dates = parsed?.vouchers.map(v => v.date).filter(Boolean).sort() ?? [];
    return dates.length ? `${formatYyyymmddRoc(dates[0])} – ${formatYyyymmddRoc(dates[dates.length - 1])}` : '';
  }, [parsed]);

  const fileYears = useMemo(() => rocYearsOf(parsed?.vouchers.map(v => v.date).filter(Boolean) ?? []), [parsed]);
  const yearMismatch = openYear !== null && fileYears.length > 0 && !fileYears.includes(openYear);
  const lineCount = parsed?.vouchers.reduce((sum, v) => sum + v.lines.length, 0) ?? 0;
  const mappedCount = SYSTEM_FIELDS.filter(f => mapping[f.id]).length;

  return (
    <>
      <SectionCard title='上傳日記帳檔案'>
        <ImportDropSection
          title=''
          hint='支援 PDF、Excel、CSV。格式不同也沒關係，系統會自動辨識欄位與內容。'
          accept='.pdf,.xlsx,.xls,.csv'
          // 沒有確認按鈕，不需要「匯入功能尚未開放」這類提示
          disabledHint=''
          onFileSelect={uploadFile}
          onRemove={removeFile}
          status={parseStatus === 'busy' ? 'busy' : 'idle'}
        />
      </SectionCard>

      {parsed && (
        <SectionCard title='辨識結果'>
          <div className='flex flex-col gap-3'>
            <ResultRow label='檔案'>
              {parsed.fileName}
              <span className='ml-2 text-xs font-normal text-neutral-mid'>{parsed.fileSizeLabel}</span>
            </ResultRow>
            <ResultRow label='傳票數量'>
              {parsed.vouchers.length.toLocaleString()} 張（{lineCount.toLocaleString()} 列明細）
            </ResultRow>
            {dateRange && <ResultRow label='資料期間'>{dateRange}</ResultRow>}
            {yearMismatch && (
              <ResultRow label='年度' ok={false}>
                檔案年度為民國 {fileYears.join('、')} 年，不包含開帳年度 {openYear} 年，請確認是否上傳正確的檔案
              </ResultRow>
            )}
            <ResultRow label='欄位對應' ok={columnsResolved}>
              {SYSTEM_FIELDS.length} 個系統欄位中，{mappedCount} 個已對應{columnsResolved ? '' : '，請見下方欄位對應'}
            </ResultRow>
          </div>
        </SectionCard>
      )}

      <FieldMappingCard controller={controller} />

      {parsed && (
        <div className='rounded-md bg-surface-cream p-4'>
          <p className='text-sm font-bold text-neutral-dark'>僅匯入開帳基準日之後的資料</p>
          <p className='mt-1.5 text-[13px] leading-relaxed text-neutral-mid'>
            您的開帳基準日為 <strong className='text-neutral-dark'>民國 {formatYyyymmddRoc(baseDate)}</strong>。基準日以前的交易已包含在期初餘額中，重複匯入會造成重複計算，因此僅匯入基準日之後的{' '}
            <strong className='text-neutral-dark'>{inPeriodCount.toLocaleString()} 張</strong>傳票
            {outOfPeriodCount > 0 && `，基準日以前的 ${outOfPeriodCount.toLocaleString()} 張不會匯入`}。
          </p>
        </div>
      )}
    </>
  );
}
