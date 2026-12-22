'use client';

import SectionCard from '@/components/ui/SectionCard';
import Select from '@/components/ui/Select';
import { ArrowRight, FileSpreadsheet, Layers } from 'lucide-react';
import { oneOfText } from '../checks';
import type { JournalImportController } from '../useJournalImport';

/** 三欄對照：檔案欄位｜箭頭｜系統欄位（手機直排時系統欄位在上，靠 order 調整）。表頭與每一列共用，確保左右對得整齊 */
const ROW_GRID = 'nav:grid nav:grid-cols-[minmax(0,1.3fr)_32px_minmax(0,1fr)] nav:items-start nav:gap-3';

/**
 * 欄位對應：右邊列出系統所有匯入欄位，左邊選擇對應到檔案的哪一欄，逐列對照。
 * 系統已辨識的先帶入並標綠框，使用者改過就熄滅；必填欄位沒對應、或同一個檔案欄位被對到兩處，都不能進下一步。
 */
export function FieldMappingCard({ controller }: { controller: JournalImportController }) {
  const { columns, mapping, fieldSchema, detected, mappingProblems, chooseField } = controller;
  if (columns.length === 0 || fieldSchema.fields.length === 0) return null;

  const oneOfIds = new Set(fieldSchema.requiredOneOf.flat());
  const oneOf = oneOfText(fieldSchema);

  const usedIndexes = new Set(Object.values(mapping).filter(Boolean));
  const unusedColumns = columns.filter(c => !usedIndexes.has(String(c.index)));

  return (
    <SectionCard title='欄位對應'>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>
        右邊是系統匯入需要的欄位，請在左邊選擇您檔案中對應的欄位。<strong className='text-semantic-success'>綠框</strong>是系統自動辨識的結果，請核對；標示「必填」的欄位一定要對應。{oneOfIds.size > 0 && `標示「擇一」的欄位只能選一種寫法：${oneOf}，另一組請保持「不對應」。`}
      </p>

      <div className={`hidden ${ROW_GRID}`}>
        <div className='flex items-center gap-2 rounded-md bg-surface-warm px-3 py-2 text-sm font-semibold text-semantic-warm-dark'>
          <FileSpreadsheet size={16} aria-hidden='true' />
          您上傳的檔案
        </div>
        <span />
        <div className='flex items-center gap-2 rounded-md bg-brand-blue/10 px-3 py-2 text-sm font-semibold text-brand-blue'>
          <Layers size={16} aria-hidden='true' />
          系統欄位
        </div>
      </div>

      <div className='flex flex-col gap-3'>
        {fieldSchema.fields.map(field => {
          const value = mapping[field.id] ?? '';
          const inOneOf = oneOfIds.has(field.id);
          const column = columns.find(c => String(c.index) === value);
          const missing = mappingProblems.missing.includes(field.id);
          const oneOfMissing = inOneOf && mappingProblems.oneOfIncomplete && !value;
          const oneOfConflict = inOneOf && mappingProblems.oneOfConflict && value !== '';
          const duplicated = mappingProblems.duplicated.has(field.id);
          // 目前的對應和系統辨識的一樣 → 標示為系統帶入；使用者改選就熄滅
          const autoFilled = value !== '' && value === (detected[field.id] ?? '');
          return (
            <div key={field.id} className={`flex flex-col gap-2 rounded-md bg-surface-off-white p-3 ${ROW_GRID}`}>
              <div className='flex flex-col gap-0.5 border-l-[3px] border-brand-blue pl-3 nav:order-3'>
                <span className='flex items-center gap-2 text-sm font-semibold text-neutral-dark'>
                  {field.label}
                  {field.required && <span className='rounded-sm bg-semantic-error/10 px-1.5 py-0.5 text-xs font-semibold text-semantic-error'>必填</span>}
                  {inOneOf && <span className='rounded-sm bg-semantic-error/10 px-1.5 py-0.5 text-xs font-semibold text-semantic-error'>擇一</span>}
                </span>
                <span className='text-xs text-neutral-mid'>{field.hint}</span>
              </div>
              <ArrowRight aria-hidden='true' size={18} className='hidden self-center text-neutral-mid nav:order-2 nav:block' />
              <div className='flex flex-col gap-1 nav:order-1'>
                <Select widthClassName='w-full' value={value} aiFilled={autoFilled} onValueChange={next => chooseField(field.id, next)}>
                  <option value='' disabled={field.required}>
                    {field.required ? '請選擇檔案欄位' : '不對應（不匯入）'}
                  </option>
                  {columns.map(c => (
                    <option key={c.index} value={String(c.index)}>
                      {c.header || `第 ${c.index + 1} 欄`}
                    </option>
                  ))}
                </Select>
                {column && <span className='truncate text-xs text-neutral-mid'>內容範例：{column.samples.filter(Boolean).join('、') || '（此欄多為空白）'}</span>}
                {oneOfMissing && <span className='text-xs text-semantic-error'>請擇一寫法對應完整：{oneOf}</span>}
                {oneOfConflict && <span className='text-xs text-semantic-error'>兩種寫法不能同時使用，請把其中一組改為「不對應」</span>}
                {missing && <span className='text-xs text-semantic-error'>必填欄位，請選擇對應的檔案欄位</span>}
                {duplicated && <span className='text-xs text-semantic-error'>這個檔案欄位已對應到其他系統欄位，請改選</span>}
              </div>
            </div>
          );
        })}
      </div>

      {unusedColumns.length > 0 && (
        <p className='text-[13px] leading-relaxed text-neutral-mid'>
          檔案中未對應、不會匯入的欄位：<span className='text-neutral-dark'>{unusedColumns.map(c => c.header || `第 ${c.index + 1} 欄`).join('、')}</span>
        </p>
      )}
    </SectionCard>
  );
}
