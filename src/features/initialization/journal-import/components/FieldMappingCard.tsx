'use client';

import type { JournalColumn, JournalFieldGroup, JournalSystemField } from '@/api/journalImport';
import SectionCard from '@/components/ui/SectionCard';
import { ArrowLeftRight, FileSpreadsheet, GripVertical, Layers, Plus, X, Zap } from 'lucide-react';
import { Fragment, useState, type DragEvent, type ReactNode } from 'react';
import { columnsIn, looksReversed, missingAmountField, orderSlot, placeColumn, removeColumn, swapColumns } from '../checks';
import type { JournalImportController } from '../useJournalImport';

interface HeaderChipProps {
  column: JournalColumn;
  /** 放在系統辨識出的位置，標綠框 */
  autoFilled?: boolean;
  selected: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onRemove?: () => void;
}

/** 檔案的一個表頭：可拖曳；手機與鍵盤改成點選後再選要放的位置 */
function HeaderChip({ column, autoFilled = false, selected, onSelect, onDragStart, onDragEnd, onRemove }: HeaderChipProps) {
  const tone = selected ? 'border-brand-blue bg-brand-blue/5' : autoFilled ? 'border-semantic-success bg-semantic-success/5' : 'border-neutral-blue-gray/50 bg-white hover:border-brand-blue';
  return (
    <div
      draggable
      data-column={column.index}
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
        <span className='truncate text-sm font-semibold text-neutral-dark'>{column.header}</span>
      </div>
      {onRemove && (
        <button type='button' onClick={onRemove} aria-label={`移除「${column.header}」`} className='flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-mid hover:text-neutral-dark'>
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** 可以放入表頭的區域；拖到上方時變色。放開時若落在某張小卡上，一併回傳是哪一張 */
function DropArea({ onDropColumn, className, children }: { onDropColumn: (onto: number | null) => void; className: string; children: ReactNode }) {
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
        const chip = (e.target as Element).closest<HTMLElement>('[data-column]');
        onDropColumn(chip ? Number(chip.dataset.column) : null);
      }}
      className={`rounded-lg border-2 border-dashed transition-colors ${over ? 'border-brand-blue bg-brand-blue/5' : 'border-neutral-blue-gray/50 bg-white'} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * 欄位對應：左邊是檔案裡還沒用到的表頭，右邊是系統需要的欄位，把表頭拖過去就完成對應。
 * 系統已辨識的先放好並標綠框；整欄沒有資料的表頭不顯示。
 * 一個系統欄位由兩個表頭組成時用「＋」相連，前後順序代表用途，可以對調。
 * 借貸金額只有一格：放「借方金額＋貸方金額」或「借貸方向＋金額」都可以，由內容判斷是哪一種。
 */
export function FieldMappingCard({ controller }: { controller: JournalImportController }) {
  const { columns, mapping, fieldSchema, changeMapping } = controller;
  const { fields, requiredOneOf, groups } = fieldSchema;
  /** 點選或拖曳中的表頭 */
  const [selected, setSelected] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  if (columns.length === 0 || fields.length === 0) return null;

  const oneOfIds = requiredOneOf.flat();
  const isAmountGroup = (group: JournalFieldGroup) => group.fields.some(id => oneOfIds.includes(id));
  // 借貸金額排最後，其他照後端給的順序
  const rows = [...groups].sort((a, b) => Number(isAmountGroup(a)) - Number(isAmountGroup(b)));
  const used = new Set(fields.map(f => mapping[f.id]).filter(Boolean));
  const unused = columns.filter(c => !used.has(String(c.index)) && !c.empty && (c.header || c.samples.length > 0));

  const place = (index: number | null, target: JournalSystemField[] | null) => {
    setSelected(null);
    setDragging(null);
    if (index === null) return;
    changeMapping(prev => (target ? placeColumn(prev, columns, index, target) : removeColumn(prev, index)));
  };

  const swap = (ids: JournalSystemField[]) => {
    setSelected(null);
    changeMapping(prev => swapColumns(prev, ids));
  };

  /** 拖曳放開：同一格內是調整順序（落在另一張上，或把前面那張拖到後方空白處），其他是放進這一格 */
  const drop = (ids: JournalSystemField[], placed: JournalColumn[], onto: number | null) => {
    const from = placed.findIndex(c => c.index === dragging);
    if (from < 0) return place(dragging, ids);
    setDragging(null);
    if (placed.length === 2 && onto !== dragging && (onto !== null || from === 0)) swap(ids);
  };

  const renderChip = (column: JournalColumn, slot?: JournalSystemField[]) => (
    <HeaderChip
      key={column.index}
      column={column}
      autoFilled={slot?.some(id => mapping[id] === String(column.index) && column.detectedField === id)}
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

  const renderSlot = (ids: JournalSystemField[], label: string, requiredIds: JournalSystemField[]) => {
    const placed = columnsIn(mapping, ids, columns);
    const canPlace = selected !== null && !placed.some(c => c.index === selected);
    const missing = requiredIds.filter(id => !mapping[id]);
    const missingLabel = missing.map(id => fields.find(f => f.id === id)?.label ?? id).join('、');
    return (
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <DropArea onDropColumn={onto => drop(ids, placed, onto)} className='flex min-h-[60px] flex-wrap items-center gap-2 p-2'>
          {placed.map((column, i) => (
            <Fragment key={column.index}>
              {i > 0 && <Plus aria-label='加' size={16} className='shrink-0 text-neutral-mid' />}
              {renderChip(column, ids)}
            </Fragment>
          ))}
          {placed.length === 2 && (
            <button type='button' onClick={() => swap(ids)} aria-label={`對調${label}的前後順序`} title='對調前後順序' className='flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-brand-blue hover:bg-brand-blue/10'>
              <ArrowLeftRight size={16} />
            </button>
          )}
          {canPlace ? (
            <button type='button' aria-label={`放到${label}`} onClick={() => place(selected, ids)} className='min-h-11 rounded-md bg-brand-blue/10 px-3 text-[13px] font-semibold text-brand-blue hover:bg-brand-blue hover:text-white'>
              放到這裡
            </button>
          ) : (
            placed.length === 0 && <span className='px-1 text-[13px] text-neutral-mid'>把表頭拖到這裡</span>
          )}
        </DropArea>
        {missing.length > 0 && <span className='text-xs text-semantic-error'>{placed.length > 0 ? `還缺「${missingLabel}」，請再放入對應的表頭` : '請放入對應的表頭'}</span>}
        {looksReversed(ids, placed) && (
          <span className='text-xs text-semantic-error'>
            順序有誤，請調整為「{placed[1].header}」＋「{placed[0].header}」
          </span>
        )}
      </div>
    );
  };

  /** 右側的一列：左邊是系統欄位名稱，右邊是放置區 */
  const renderRow = (ids: JournalSystemField[], label: string, hint: string, requiredIds: JournalSystemField[]) => (
    <div key={ids[0]} className='flex min-w-0 flex-col gap-2 rounded-md bg-white p-3 nav:flex-row nav:items-center nav:gap-4'>
      <div className='flex flex-col gap-0.5 nav:w-48 nav:shrink-0'>
        <span className='text-sm font-semibold text-neutral-dark'>{label}</span>
        {hint && <span className='text-xs leading-relaxed text-neutral-mid'>{hint}</span>}
      </div>
      {renderSlot(ids, label, requiredIds)}
    </div>
  );

  return (
    <SectionCard title='欄位對應'>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>
        把檔案的表頭拖到對應的系統欄位，也可以先點表頭、再點「放到這裡」。<strong className='text-semantic-success'>綠框</strong>是系統自動辨識的結果，請核對。
      </p>

      <div className='grid gap-4 nav:grid-cols-[2fr_3fr] nav:items-start'>
        {/* 右側較長，捲動時左側的表頭留在畫面上才拖得到 */}
        <div className='flex min-w-0 flex-col gap-3 rounded-md bg-surface-warm p-3 nav:sticky nav:top-4'>
          <h3 className='flex items-center gap-2 text-sm font-semibold text-semantic-warm-dark'>
            <FileSpreadsheet size={16} aria-hidden='true' />
            您檔案的表頭
          </h3>
          <DropArea onDropColumn={() => place(dragging, null)} className='flex min-h-[60px] flex-col gap-2 p-2 nav:max-h-[calc(100vh-10rem)] nav:min-h-[240px] nav:overflow-y-auto'>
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

        <div className='flex min-w-0 flex-col gap-3 rounded-md bg-brand-blue/5 p-3'>
          <h3 className='flex items-center gap-2 text-sm font-semibold text-brand-blue'>
            <Layers size={16} aria-hidden='true' />
            系統欄位
          </h3>
          {rows.map(group => {
            if (!isAmountGroup(group)) {
              const requiredIds = fields.filter(f => f.required && group.fields.includes(f.id)).map(f => f.id);
              return renderRow(orderSlot(group.fields), group.label, group.hint, requiredIds);
            }
            const missing = missingAmountField(mapping);
            const empty = !oneOfIds.some(id => mapping[id]);
            return renderRow(orderSlot(group.fields), group.label, '借方金額＋貸方金額，或借貸方向＋金額', empty ? oneOfIds : missing ? [missing] : []);
          })}
        </div>
      </div>
    </SectionCard>
  );
}
