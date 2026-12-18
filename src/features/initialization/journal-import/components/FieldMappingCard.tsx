'use client';

import SectionCard from '@/components/ui/SectionCard';
import Select from '@/components/ui/Select';
import { ArrowLeft, FileSpreadsheet, Layers } from 'lucide-react';
import { SYSTEM_FIELDS } from '../checks';
import type { JournalImportController } from '../useJournalImport';

/** 三欄對照：系統欄位｜箭頭｜檔案欄位。表頭與每一列共用，確保左右對得整齊 */
const ROW_GRID = 'nav:grid nav:grid-cols-[minmax(0,1fr)_32px_minmax(0,1.3fr)] nav:items-start nav:gap-3';

/**
 * 欄位對應：左邊列出系統所有匯入欄位，右邊選擇對應到檔案的哪一欄，逐列對照。
 * 系統已辨識的先帶入並標綠框，使用者改過就熄滅；必填欄位沒對應、或同一個檔案欄位被對到兩處，都不能進下一步。
 */
export function FieldMappingCard({ controller }: { controller: JournalImportController }) {
  const { parsed, fieldMapping, mapping, mappingProblems, chooseField } = controller;
  if (!parsed) return null;

  const usedHeaders = new Set(Object.values(mapping).filter(Boolean));
  const unusedColumns = parsed.columns.filter(c => !usedHeaders.has(c.header));

  return (
    <SectionCard title='欄位對應'>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>
        左邊是系統匯入需要的欄位，請在右邊選擇您檔案中對應的欄位。<strong className='text-semantic-success'>綠框</strong>是系統自動辨識的結果，請核對；標示「必填」的欄位一定要對應。
      </p>

      <div className={`hidden ${ROW_GRID}`}>
        <div className='flex items-center gap-2 rounded-md bg-brand-blue/10 px-3 py-2 text-sm font-semibold text-brand-blue'>
          <Layers size={16} aria-hidden='true' />
          系統欄位
        </div>
        <span />
        <div className='flex items-center gap-2 rounded-md bg-surface-warm px-3 py-2 text-sm font-semibold text-semantic-warm-dark'>
          <FileSpreadsheet size={16} aria-hidden='true' />
          您上傳的檔案
        </div>
      </div>

      <div className='flex flex-col gap-3'>
        {SYSTEM_FIELDS.map(field => {
          const header = mapping[field.id];
          const column = parsed.columns.find(c => c.header === header);
          const missing = mappingProblems.missing.includes(field.id);
          const duplicated = mappingProblems.duplicated.has(field.id);
          // 使用者沒動過、且系統有辨識出來 → 標示為系統帶入
          const autoFilled = fieldMapping[field.id] === undefined && header !== '';
          return (
            <div key={field.id} className={`flex flex-col gap-2 rounded-md bg-surface-off-white p-3 ${ROW_GRID}`}>
              <div className='flex flex-col gap-0.5 border-l-[3px] border-brand-blue pl-3'>
                <span className='flex items-center gap-2 text-sm font-semibold text-neutral-dark'>
                  {field.label}
                  {field.required && <span className='rounded-sm bg-semantic-error/10 px-1.5 py-0.5 text-xs font-semibold text-semantic-error'>必填</span>}
                </span>
                <span className='text-xs text-neutral-mid'>{field.hint}</span>
              </div>
              <ArrowLeft aria-hidden='true' size={18} className='hidden self-center text-neutral-mid nav:block' />
              <div className='flex flex-col gap-1'>
                <Select widthClassName='w-full' value={header} aiFilled={autoFilled} onValueChange={value => chooseField(field.id, value)}>
                  <option value='' disabled={field.required}>
                    {field.required ? '請選擇檔案欄位' : '不對應（不匯入）'}
                  </option>
                  {parsed.columns.map(c => (
                    <option key={c.header} value={c.header}>
                      {c.header}
                    </option>
                  ))}
                </Select>
                {column && <span className='truncate text-xs text-neutral-mid'>內容範例：{column.samples.filter(Boolean).join('、') || '（此欄多為空白）'}</span>}
                {missing && <span className='text-xs text-semantic-error'>必填欄位，請選擇對應的檔案欄位</span>}
                {duplicated && <span className='text-xs text-semantic-error'>這個檔案欄位已對應到其他系統欄位，請改選</span>}
              </div>
            </div>
          );
        })}
      </div>

      {unusedColumns.length > 0 && (
        <p className='text-[13px] leading-relaxed text-neutral-mid'>
          檔案中未對應、不會匯入的欄位：<span className='text-neutral-dark'>{unusedColumns.map(c => c.header).join('、')}</span>
        </p>
      )}
    </SectionCard>
  );
}
