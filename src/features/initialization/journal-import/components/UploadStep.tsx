'use client';

import ImportDropSection from '@/components/ImportDropSection';
import Label from '@/components/ui/Label';
import SectionCard from '@/components/ui/SectionCard';
import Select from '@/components/ui/Select';
import { formatYyyymmddRoc } from '@/lib/utils';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { rocYearsOf } from '../checks';
import type { JournalImportController } from '../useJournalImport';
import type { ColumnRole } from '../types';

interface UploadStepProps {
  controller: JournalImportController;
  /** 開帳基準日（YYYY-MM-DD） */
  baseDate: string;
  /** 開帳年度（民國年），尚未選時為 null */
  openYear: number | null;
}

/** 系統沒把握的欄位可以選的用途 */
const UNSURE_ROLE_OPTIONS: { value: ColumnRole; label: string }[] = [
  { value: 'ignore', label: '不匯入' },
  { value: 'counterparty', label: '往來對象代號' },
  { value: 'voucherType', label: '傳票種類' },
  { value: 'taxAmount', label: '稅額' },
];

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
  const { parsed, parseStatus, uploadFile, removeFile, unsureColumns, columnChoices, chooseColumn, inPeriodCount, outOfPeriodCount } = controller;

  const dateRange = useMemo(() => {
    const dates = parsed?.vouchers.map(v => v.date).filter(Boolean).sort() ?? [];
    return dates.length ? `${formatYyyymmddRoc(dates[0])} – ${formatYyyymmddRoc(dates[dates.length - 1])}` : '';
  }, [parsed]);

  const fileYears = useMemo(() => rocYearsOf(parsed?.vouchers.map(v => v.date).filter(Boolean) ?? []), [parsed]);
  const yearMismatch = openYear !== null && fileYears.length > 0 && !fileYears.includes(openYear);
  const lineCount = parsed?.vouchers.reduce((sum, v) => sum + v.lines.length, 0) ?? 0;
  const recognizedCount = parsed ? parsed.columns.filter(c => c.role !== null).length : 0;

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
            <ResultRow label='欄位辨識' ok={unsureColumns.length === 0}>
              {parsed.columns.length} 個欄位中，{recognizedCount} 個已辨識{unsureColumns.length > 0 ? `，${unsureColumns.length} 個需確認` : ''}
            </ResultRow>
          </div>
        </SectionCard>
      )}

      {parsed && unsureColumns.length > 0 && (
        <SectionCard title={`請指定這 ${unsureColumns.length} 個欄位的用途`}>
          <p className='text-[13px] leading-relaxed text-neutral-mid'>檔案中有欄位無法確定其用途，請指定對應的系統欄位；不需要的欄位可選擇「不匯入」。其餘欄位已自動辨識。</p>
          {unsureColumns.map(column => (
            <div key={column.header} className='grid grid-cols-1 gap-2 rounded-md bg-surface-off-white p-3 nav:grid-cols-[1fr_1.4fr_1fr] nav:items-center nav:gap-4'>
              <div className='flex flex-col gap-0.5'>
                <span className='text-sm font-semibold text-neutral-dark'>{column.header}</span>
                <span className='text-xs text-semantic-warm-dark'>系統看不出用途，請您指定</span>
              </div>
              <div className='flex flex-col gap-0.5'>
                <span className='text-xs text-neutral-mid'>內容範例</span>
                <span className='truncate text-[13px] text-neutral-dark'>{column.samples.filter(Boolean).join('、') || '（此欄多為空白）'}</span>
              </div>
              <div className='flex flex-col gap-1'>
                <Label>對應系統欄位</Label>
                <Select
                  widthClassName='w-full'
                  value={columnChoices[column.header] ?? ''}
                  onValueChange={value => chooseColumn(column.header, value as ColumnRole)}
                >
                  <option value='' disabled>
                    請選擇
                  </option>
                  {UNSURE_ROLE_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ))}
        </SectionCard>
      )}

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
