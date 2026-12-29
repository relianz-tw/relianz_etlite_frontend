'use client';

import type { JournalColumn, JournalFieldGroup, JournalSystemField } from '@/api/journalImport';
import SectionCard from '@/components/ui/SectionCard';
import { FileSpreadsheet, GripVertical, Layers, X, Zap } from 'lucide-react';
import { useState, type DragEvent, type ReactNode } from 'react';
import { columnsIn, placeColumn, removeColumn } from '../checks';
import type { JournalImportController } from '../useJournalImport';

const samplesOf = (column: JournalColumn): string => Array.from(new Set(column.samples.map(sample => sample.trim()).filter(Boolean))).join('、');

interface HeaderChipProps {
  column: JournalColumn;
  /** 和系統辨識的結果相同，標綠框 */
  autoFilled?: boolean;
  selected: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onRemove?: () => void;
}

/** 檔案的一個表頭：可拖曳；手機與鍵盤改成點選後再選要放的位置 */
function HeaderChip({ column, autoFilled = false, selected, onSelect, onDragStart, onDragEnd, onRemove }: HeaderChipProps) {
  const samples = samplesOf(column);
  const tone = selected ? 'border-brand-blue bg-brand-blue/5' : autoFilled ? 'border-semantic-success bg-semantic-success/5' : 'border-neutral-blue-gray/50 bg-white hover:border-brand-blue';
  return (
    <div
      draggable
      onDragStart={e => {
        // Firefox 要設定資料才會開始拖曳
        e.dataTransfer.setData('text/plain', column.header);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`flex min-w-0 max-w-full cursor-grab items-center rounded-lg border-[1.5px] transition-colors active:cursor-grabbing ${tone}`}
    >
      <div
        role='button'
        tabIndex={0}
        aria-pressed={selected}
        onClick={onSelect}
        onKeyDown={e => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onSelect();
        }}
        className='flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30'
      >
        {autoFilled ? <Zap aria-label='系統自動辨識' size={14} className='shrink-0 fill-semantic-success text-semantic-success' /> : <GripVertical aria-hidden='true' size={14} className='shrink-0 text-neutral-mid' />}
        <span className='flex min-w-0 flex-col'>
          <span className='truncate text-sm font-semibold text-neutral-dark'>{column.header}</span>
          {samples && <span className='max-w-[220px] truncate text-xs text-neutral-mid'>{samples}</span>}
        </span>
      </div>
      {onRemove && (
        <button type='button' onClick={onRemove} aria-label={`移除「${column.header}」`} className='flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-mid hover:text-neutral-dark'>
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** 可以放入表頭的區域；拖到上方時變色 */
function DropArea({ onDropColumn, className, children }: { onDropColumn: () => void; className: string; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const accept = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setOver(true);
  };
  return (
    <div
      // 進入時就要接受，否則一進來馬上放開會放不進去
      onDragEnter={accept}
      onDragOver={accept}
      onDragLeave={(e: DragEvent<HTMLDivElement>) => {
        // 移到裡面的小卡也會觸發 dragleave，仍在範圍內就不算離開
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={e => {
        e.preventDefault();
        setOver(false);
        onDropColumn();
      }}
      className={`rounded-lg border-2 border-dashed transition-colors ${over ? 'border-brand-blue bg-brand-blue/5' : 'border-neutral-blue-gray/50 bg-white'} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * 欄位對應：上方是檔案裡還沒用到的表頭，下方是系統需要的欄位，把表頭拖進去就完成對應。
 * 系統已辨識的先放好並標綠框；整欄沒有資料的表頭不顯示。
 * 借貸金額預設放「借方金額」「貸方金額」；檔案金額只有一欄、另一欄寫借或貸時才換成另一種放法。
 */
export function FieldMappingCard({ controller }: { controller: JournalImportController }) {
  const { columns, mapping, fieldSchema, detected, changeMapping } = controller;
  const { fields, requiredOneOf, groups } = fieldSchema;
  /** 使用者指定的借貸寫法（requiredOneOf 的第幾組）；null 表示照目前的對應判斷 */
  const [pickedStyle, setPickedStyle] = useState<number | null>(null);
  /** 點選或拖曳中的表頭 */
  const [selected, setSelected] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  if (columns.length === 0 || fields.length === 0) return null;

  const complete = requiredOneOf.findIndex(ids => ids.every(id => mapping[id]));
  const partial = requiredOneOf.findIndex(ids => ids.some(id => mapping[id]));
  const style = pickedStyle ?? (complete >= 0 ? complete : Math.max(partial, 0));
  const oneOfIds = requiredOneOf.flat();
  const isAmountGroup = (group: JournalFieldGroup) => group.fields.some(id => oneOfIds.includes(id));
  /** 每一格可以放的系統欄位：借貸金額一個欄位一格，其他同組的放同一格 */
  const slots: JournalSystemField[][] = groups.flatMap(group => (isAmountGroup(group) ? group.fields.map(id => [id]) : [group.fields]));

  const used = new Set(fields.map(f => mapping[f.id]).filter(Boolean));
  const unused = columns.filter(c => !used.has(String(c.index)) && !c.empty && (c.header || c.samples.length > 0));

  const place = (index: number | null, target: JournalSystemField[] | null) => {
    setSelected(null);
    setDragging(null);
    if (index === null) return;
    // 動到借貸欄位時固定在目前的寫法，不會因為暫時沒放完整就跳走
    setPickedStyle(style);
    changeMapping(prev => (target ? placeColumn(prev, slots, columns, index, target) : removeColumn(prev, slots, columns, index)));
  };

  /** 換寫法：清掉另一種的對應（後端不接受並存），這一種有辨識到、又沒被用掉的先帶入 */
  const pickStyle = (next: number) => {
    setPickedStyle(next);
    changeMapping(prev => {
      const result = { ...prev };
      oneOfIds.filter(id => !requiredOneOf[next].includes(id)).forEach(id => delete result[id]);
      requiredOneOf[next].forEach(id => {
        const found = columns.find(c => c.detectedField === id && !Object.values(result).includes(String(c.index)));
        if (!result[id] && found) result[id] = String(found.index);
      });
      return result;
    });
  };

  const renderChip = (column: JournalColumn, slot?: JournalSystemField[]) => (
    <HeaderChip
      key={column.index}
      column={column}
      autoFilled={slot?.some(id => mapping[id] === String(column.index) && detected[id] === mapping[id])}
      selected={selected === column.index}
      onSelect={() => setSelected(prev => (prev === column.index ? null : column.index))}
      onDragStart={() => {
        setSelected(null);
        setDragging(column.index);
      }}
      onDragEnd={() => setDragging(null)}
      onRemove={slot && (() => place(column.index, null))}
    />
  );

  const renderSlot = (ids: JournalSystemField[], label: string, required: boolean) => {
    const placed = columnsIn(mapping, ids, columns);
    const canPlace = selected !== null && !placed.some(c => c.index === selected);
    return (
      <div key={ids[0]} className='flex min-w-0 flex-1 flex-col gap-1'>
        <DropArea onDropColumn={() => place(dragging, ids)} className='flex min-h-[60px] flex-wrap items-center gap-2 p-2'>
          {placed.map(column => renderChip(column, ids))}
          {canPlace ? (
            <button type='button' aria-label={`放到${label}`} onClick={() => place(selected, ids)} className='min-h-11 rounded-md bg-brand-blue/10 px-3 text-[13px] font-semibold text-brand-blue hover:bg-brand-blue hover:text-white'>
              放到這裡
            </button>
          ) : (
            placed.length === 0 && <span className='px-1 text-[13px] text-neutral-mid'>把表頭拖到這裡</span>
          )}
        </DropArea>
        {required && !mapping[ids[0]] && <span className='text-xs text-semantic-error'>{placed.length > 0 ? `還缺「${label}」，請再放入對應的表頭` : '必填，請放入對應的表頭'}</span>}
      </div>
    );
  };

  return (
    <SectionCard title='欄位對應'>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>
        把檔案的表頭拖到下方對應的系統欄位，也可以先點表頭、再點「放到這裡」。<strong className='text-semantic-success'>綠框</strong>是系統自動辨識的結果，請核對。
      </p>

      <div className='flex flex-col gap-2 rounded-md bg-surface-warm p-3'>
        <h3 className='flex items-center gap-2 text-sm font-semibold text-semantic-warm-dark'>
          <FileSpreadsheet size={16} aria-hidden='true' />
          您檔案的表頭
        </h3>
        <DropArea onDropColumn={() => place(dragging, null)} className='flex min-h-[60px] flex-wrap items-center gap-2 p-2'>
          {unused.map(column =>
            column.header ? (
              renderChip(column)
            ) : (
              <span key={column.index} className='rounded-lg border border-neutral-blue-gray/30 px-2.5 py-1.5 text-[13px] text-neutral-mid'>
                第 {column.index + 1} 欄沒有表頭，無法對應
              </span>
            ),
          )}
          {unused.length === 0 && <span className='px-1 text-[13px] text-neutral-mid'>表頭都放好了</span>}
        </DropArea>
      </div>

      <div className='flex flex-col gap-3 rounded-md bg-brand-blue/5 p-3'>
        <h3 className='flex items-center gap-2 text-sm font-semibold text-brand-blue'>
          <Layers size={16} aria-hidden='true' />
          系統欄位
        </h3>
        <div className='grid grid-flow-dense gap-3 nav:grid-cols-2'>
          {groups.map(group => {
            const isAmount = isAmountGroup(group);
            const required = isAmount || fields.some(f => f.required && group.fields.includes(f.id));
            return (
              <div key={group.id} className={`flex min-w-0 flex-col gap-2 rounded-md bg-white p-3 ${isAmount ? 'nav:col-span-2' : ''}`}>
                <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5'>
                  <span className='text-sm font-semibold text-neutral-dark'>{group.label}</span>
                  {required && <span className='rounded-sm bg-semantic-error/10 px-1.5 py-0.5 text-xs font-semibold text-semantic-error'>必填</span>}
                  <span className='text-xs text-neutral-mid'>{group.hint}</span>
                </div>
                {isAmount ? (
                  <>
                    <div className='flex flex-col gap-3 nav:flex-row'>
                      {(requiredOneOf[style] ?? []).map(id => {
                        const label = fields.find(f => f.id === id)?.label ?? id;
                        return (
                          <div key={id} className='flex min-w-0 flex-1 flex-col gap-1'>
                            <span className='text-sm font-semibold text-neutral-dark'>{label}</span>
                            {renderSlot([id], label, true)}
                          </div>
                        );
                      })}
                    </div>
                    {requiredOneOf.length === 2 && (
                      <button type='button' onClick={() => pickStyle(1 - style)} className='min-h-11 self-start text-left text-[13px] text-brand-blue underline underline-offset-2 nav:min-h-0'>
                        {style === 0 ? '檔案的金額只有一欄，另一欄寫借或貸？改用這種放法' : '改回放「借方金額」「貸方金額」'}
                      </button>
                    )}
                  </>
                ) : (
                  renderSlot(group.fields, group.label, required)
                )}
              </div>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}
