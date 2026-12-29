'use client';

import SectionCard from '@/components/ui/SectionCard';
import SegmentedControl from '@/components/ui/SegmentedControl';
import Select from '@/components/ui/Select';
import { ArrowRight, FileSpreadsheet, Layers } from 'lucide-react';
import { useState } from 'react';
import type { JournalFieldDef } from '@/api/journalImport';
import { amountStyleLabel } from '../checks';
import type { JournalImportController } from '../useJournalImport';

/** 三欄對照：檔案欄位｜箭頭｜系統欄位（手機直排時系統欄位在上，靠 order 調整）。表頭與每一列共用，確保左右對得整齊 */
const ROW_GRID = 'nav:grid nav:grid-cols-[minmax(0,1.3fr)_32px_minmax(0,1fr)] nav:items-start nav:gap-3';

/**
 * 欄位對應：右邊是系統欄位（意義相近的放同一列），左邊選擇對應到檔案的哪一欄。
 * 系統已辨識的先帶入並標綠框，使用者改過就熄滅；必填沒對應、或同一個檔案欄位被對到兩處，都不能進下一步。
 * 借貸金額有兩種寫法，認得出來就直接帶入；認不出來才問使用者檔案是哪一種。
 */
export function FieldMappingCard({ controller }: { controller: JournalImportController }) {
  const { columns, mapping, fieldSchema, detected, mappingProblems, chooseField } = controller;
  const { fields, requiredOneOf, groups } = fieldSchema;
  /** 使用者指定的借貸寫法（requiredOneOf 的第幾組）；null 表示照目前的對應判斷 */
  const [pickedStyle, setPickedStyle] = useState<number | null>(null);
  /** 系統認出來之後，使用者仍要改用另一種寫法 */
  const [askStyle, setAskStyle] = useState(false);
  if (columns.length === 0 || fields.length === 0) return null;

  const style = pickedStyle ?? requiredOneOf.findIndex(ids => ids.every(id => mapping[id]));
  const styleIds = requiredOneOf[style] ?? [];
  const oneOfIds = requiredOneOf.flat();

  const usedIndexes = new Set(fields.map(f => mapping[f.id]).filter(Boolean));
  const unusedColumns = columns.filter(c => !usedIndexes.has(String(c.index)));

  /** 換寫法：清掉另一種的對應（後端不接受並存），這一種有辨識到的先帶入 */
  const pickStyle = (next: number) => {
    setPickedStyle(next);
    setAskStyle(true);
    requiredOneOf.forEach((ids, index) => ids.forEach(id => chooseField(id, index === next ? mapping[id] || detected[id] || '' : '')));
  };

  const renderField = (field: JournalFieldDef, showLabel: boolean) => {
    const value = mapping[field.id] ?? '';
    const required = field.required || oneOfIds.includes(field.id);
    const column = columns.find(c => String(c.index) === value);
    // 目前的對應和系統辨識的一樣 → 標示為系統帶入；使用者改選就熄滅
    const autoFilled = value !== '' && value === (detected[field.id] ?? '');
    const choose = (next: string) => {
      // 改借貸欄位時固定在目前的寫法，不會因為暫時沒選完整就跳回詢問
      if (oneOfIds.includes(field.id)) setPickedStyle(style);
      chooseField(field.id, next);
    };
    return (
      <div key={field.id} className='flex min-w-0 flex-col gap-1'>
        {showLabel && <span className='text-xs text-neutral-dark'>{field.label}{!required && '（選填）'}</span>}
        <Select widthClassName='w-full' value={value} aiFilled={autoFilled} onValueChange={choose}>
          <option value='' disabled={required}>
            {required ? '請選擇檔案欄位' : '不對應（不匯入）'}
          </option>
          {columns.map(c => (
            <option key={c.index} value={String(c.index)}>
              {c.header || `第 ${c.index + 1} 欄`}
            </option>
          ))}
        </Select>
        {column && <span className='truncate text-xs text-neutral-mid'>內容範例：{Array.from(new Set(column.samples.map(sample => sample.trim()).filter(Boolean))).join('、') || '（此欄多為空白）'}</span>}
        {required && !value && <span className='text-xs text-semantic-error'>必填欄位，請選擇對應的檔案欄位</span>}
        {mappingProblems.duplicated.has(field.id) && <span className='text-xs text-semantic-error'>這個檔案欄位已對應到其他系統欄位，請改選</span>}
      </div>
    );
  };

  return (
    <SectionCard title='欄位對應'>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>
        右邊是系統匯入需要的欄位，請在左邊選擇您檔案中對應的欄位。<strong className='text-semantic-success'>綠框</strong>是系統自動辨識的結果，請核對；標示「必填」的欄位一定要對應。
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
        {groups.map(group => {
          const isAmount = group.fields.some(id => oneOfIds.includes(id));
          // 借貸金額只列出目前寫法的那兩欄
          const shown = fields.filter(f => group.fields.includes(f.id) && (!oneOfIds.includes(f.id) || styleIds.includes(f.id)));
          const required = isAmount || fields.some(f => f.required && group.fields.includes(f.id));
          return (
            <div key={group.id} className={`flex flex-col gap-2 rounded-md bg-surface-off-white p-3 ${ROW_GRID}`}>
              <div className='flex flex-col gap-0.5 border-l-[3px] border-brand-blue pl-3 nav:order-3'>
                <span className='flex items-center gap-2 text-sm font-semibold text-neutral-dark'>
                  {group.label}
                  {required && <span className='rounded-sm bg-semantic-error/10 px-1.5 py-0.5 text-xs font-semibold text-semantic-error'>必填</span>}
                </span>
                <span className='text-xs text-neutral-mid'>{group.hint}</span>
              </div>
              <ArrowRight aria-hidden='true' size={18} className='hidden self-center text-neutral-mid nav:order-2 nav:block' />
              <div className='flex min-w-0 flex-col gap-2 nav:order-1'>
                {isAmount && (style < 0 || askStyle) && (
                  <div className='flex flex-col gap-1'>
                    <span className='text-xs text-neutral-dark'>您的檔案是哪一種？</span>
                    <SegmentedControl
                      size='sm'
                      wrapOptions
                      value={String(style)}
                      onChange={next => pickStyle(Number(next))}
                      options={requiredOneOf.map((ids, index) => ({ value: String(index), label: amountStyleLabel(ids) }))}
                    />
                  </div>
                )}
                {shown.length > 0 && <div className={`grid gap-2 ${shown.length > 1 ? 'nav:grid-cols-2' : ''}`}>{shown.map(field => renderField(field, group.fields.length > 1))}</div>}
                {isAmount && style >= 0 && !askStyle && (
                  <button type='button' onClick={() => setAskStyle(true)} className='self-start text-xs font-semibold text-brand-blue hover:underline'>
                    檔案不是這種寫法？
                  </button>
                )}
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
