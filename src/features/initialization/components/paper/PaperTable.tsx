'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { ChevronDown, MoveHorizontal, Plus, X } from 'lucide-react';
import type { ReportFieldDef, ReportPaperTableDef, ReportTableColumnDef } from '../../reports/types';
import { RowCards } from '../ReportTable';
import { computeFieldValue, computeRowFieldValue } from '../../reports/formula';
import { FieldInput, StoreFieldInput } from './FieldInput';
import { getOtherNoteWarning, OTHER_NOTE_TABLES } from '../../reports/fieldValidators';
import { FieldWarning } from './FieldWarning';
import { effectiveNumber, isFieldShown, usePaperStore } from './PaperStore';

/**
 * 這個捲動容器有沒有被內容撐到要左右捲動。
 * 欄位多的表（如投資人明細）金額欄會被切在畫面外，不講的話使用者不會知道右邊還有東西。
 */
function useHorizontalOverflow() {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 容器與表格都要觀察：視窗變寬變窄、表格增減列都會改變是否溢出
    const update = () => setOverflowing(el.scrollWidth > el.clientWidth + 1);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return { ref, overflowing };
}

/** 紙本斜線（不可填的格子、左上角斜線格）：對角線用既有 neutral-blue-gray token */
/** 左上角表頭格的斜線：由左上到右下（欄名在右上、列名在左下），與不可填格子的「／」方向相反 */
const CORNER_SLASH_CLASS = 'bg-[linear-gradient(to_top_right,transparent_calc(50%-0.5px),theme(colors.neutral.blue-gray)_50%,transparent_calc(50%+0.5px))]';
const SLASH_CLASS = 'bg-[linear-gradient(to_bottom_right,transparent_calc(50%-0.5px),theme(colors.neutral.blue-gray)_50%,transparent_calc(50%+0.5px))]';

/** 固定列超過此數量且有辨識值時，沒有值的列預設收合 */
const ROW_COLLAPSE_THRESHOLD = 6;

const TOTAL_ROW_NOS = ['TOTAL', 'SUBTOTAL'];

interface HeaderCell {
  text: string;
  colSpan: number;
  rowSpan: number;
  refNo?: string;
  official?: string;
}

/** 欄標題與合併表頭：columns[].groups 由上到下，相鄰欄且前綴相同的群組合併，沒有群組的欄標題往下跨列 */
function buildHeader(columns: ReportTableColumnDef[]): HeaderCell[][] {
  const depth = Math.max(0, ...columns.map(c => c.groups.length));
  const rows: HeaderCell[][] = [];
  const samePrefix = (a: string[], b: string[], upTo: number) => a.slice(0, upTo + 1).join('\u0000') === b.slice(0, upTo + 1).join('\u0000');
  for (let level = 0; level <= depth; level++) {
    const cells: HeaderCell[] = [];
    let i = 0;
    while (i < columns.length) {
      const c = columns[i];
      if (level < c.groups.length) {
        let j = i + 1;
        while (j < columns.length && columns[j].groups.length > level && samePrefix(columns[j].groups, c.groups, level)) j++;
        cells.push({ text: c.groups[level], colSpan: j - i, rowSpan: 1 });
        i = j;
      } else {
        if (level === c.groups.length) cells.push({ text: c.title, colSpan: 1, rowSpan: depth - c.groups.length + 1, refNo: c.refNo, official: c.officialCode });
        i++;
      }
    }
    rows.push(cells);
  }
  return rows;
}

/**
 * 某一組（類別）的小計格：值存在該組的小計列（rowKind=SUBTOTAL）；有值（辨識帶入或使用者輸入）以該值為主，
 * 沒有值時顯示該組明細列的即時加總（沒有任何數字顯示空白）。使用者輸入時才建立該組的小計列。
 */
function GroupSubtotalCell({ table, group, sub }: { table: ReportPaperTableDef; group: RowGroup; sub: ReportFieldDef }) {
  const store = usePaperStore();
  const keys = table.groupBy?.fieldCodes ?? [];
  const source = store.rows[group.indices[0]];
  const groupKey = source ? rowGroupKey(source, keys) : '';
  const subIndex = store.rows.findIndex(r => isSubtotalRow(r) && rowGroupKey(r, keys) === groupKey);
  const stored = subIndex >= 0 ? store.rows[subIndex][sub.key] : undefined;

  // 該組明細列同一欄的加總
  const detail = table.rowColumns.find(f => f.columnCode === sub.columnCode);
  const cells = detail ? group.indices.map(i => store.rows[i][detail.key]).filter(c => c && c.value !== '') : [];
  const autoValue = cells.length > 0 ? cells.reduce((sum, c) => sum + (Number(c.value) || 0), 0) : null;

  const handleChange = (value: string | number) => {
    if (subIndex >= 0) {
      store.setRowField(subIndex, sub.key, value);
      return;
    }
    const at = store.rows.length;
    store.addRow([...table.subtotalColumns, ...table.groupFields]);
    store.setRowField(at, KIND_MARK, 'SUBTOTAL');
    for (const f of table.groupFields) store.setRowField(at, f.key, source?.[f.key]?.value ?? '');
    store.setRowField(at, GROUP_MARK, source?.[GROUP_MARK]?.value ?? '');
    store.setRowField(at, sub.key, value);
  };

  return <FieldInput field={sub} data={stored ?? { value: '', aiFilled: false }} autoValue={autoValue} onChange={handleChange} />;
}

/** 格子最小寬度：日期要放得下「114/05/10」加日曆圖示、金額要放得下「$ 12,345,678」加閃電圖示，否則數字被輸入框截掉 */
function cellMinWidthClass(field: ReportFieldDef): string {
  if (field.type === 'date') return 'min-w-[176px]';
  if (field.type === 'money') return 'min-w-[176px]';
  if (field.type === 'percent' || field.type === 'decimal' || field.type === 'integer') return 'min-w-[132px]';
  return 'min-w-[144px]';
}

/** 格子：紙本編號放輸入框左側同一行（對帳模式為三值）；欄標題已經有代號時格子不再重複顯示 */
function Cell({ field, hideCode }: { field: ReportFieldDef; hideCode?: boolean }) {
  const store = usePaperStore();
  // 對帳模式不顯示紙本代號：格子本身已是狀態卡片，再掛一排編號只是雜訊
  const hasCode = !hideCode && !store.renderValue && (field.officialCode || field.refNo);
  // 調節表表一、表二的備註格：同列「其他」有金額卻沒寫備註時提醒（對帳頁不提醒）
  const otherKey = field.key.replace(/_NOTE$/, '_OTHER');
  const noteWarning =
    !store.renderValue && field.columnCode === 'NOTE' && field.tableCode && OTHER_NOTE_TABLES.includes(field.tableCode) && store.page.fieldMap[otherKey]
      ? getOtherNoteWarning(effectiveNumber(otherKey, store), store.get(field.key).value)
      : null;
  return (
    <div className={cn('flex flex-col gap-1', cellMinWidthClass(field))}>
      <div className='flex items-center gap-1.5'>
        {hasCode && <span className='shrink-0 text-[11px] font-bold leading-none text-brand-blue'>{[field.officialCode, field.refNo].filter(Boolean).join(' ')}</span>}
        <div className='min-w-0 flex-1'>
          <StoreFieldInput field={field} />
        </div>
      </div>
      {noteWarning && <FieldWarning message={noteWarning} />}
    </div>
  );
}

const GROUP_TOKEN = /(\{\{field:[^}]+\}\})/g;

interface RowGroup {
  /** 屬於這一組的資料列索引（store.rows 的位置） */
  indices: number[];
}

/** 分組標記：只存在畫面狀態（不在 metadata，送出時會被略過），記錄「新增類別」開出來的新組 */
const GROUP_MARK = '__group';

/** 小計列標記：只存在畫面狀態，辨識回傳 rowKind=SUBTOTAL 的列與使用者輸入的組小計都會帶，送出時轉成 rowKind */
const KIND_MARK = '__kind';

type RowData = Record<string, { value: string | number }>;

const isSubtotalRow = (row: RowData) => String(row[KIND_MARK]?.value ?? '') === 'SUBTOTAL';

/** 一列所屬的分組鍵：分組欄位（類別編號、名稱）都還沒填時，用「新增類別」時記下的群組標記區分，不然新增的類別會和上一個空白類別併成同一組 */
function rowGroupKey(row: RowData, keys: string[]): string {
  const empty = keys.every(k => String(row[k]?.value ?? '') === '');
  return empty ? `\u0001${String(row[GROUP_MARK]?.value ?? '')}` : keys.map(k => String(row[k]?.value ?? '')).join('\u0000');
}

function buildRowGroups(rows: RowData[], keys: string[]): RowGroup[] {
  const groups: RowGroup[] = [];
  let lastKey: string | null = null;
  rows.forEach((row, index) => {
    // 小計列不是明細，不參與分組（它的值掛在所屬那一組的小計格）
    if (isSubtotalRow(row)) return;
    const key = rowGroupKey(row, keys);
    if (key === lastKey) groups[groups.length - 1].indices.push(index);
    else groups.push({ indices: [index] });
    lastKey = key;
  });
  return groups;
}

/** 分組標題列：headerTemplate 的 {{field:X}} 畫成輸入框，改值時同組每一列一起改 */
function GroupHeader({ template, fields, group }: { template: string; fields: ReportFieldDef[]; group: RowGroup }) {
  const store = usePaperStore();
  const first = store.rows[group.indices[0]];
  return (
    <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-neutral-dark'>
      {template.split(GROUP_TOKEN).map((part, i) => {
        const m = /^\{\{field:([^}]+)\}\}$/.exec(part);
        if (!m) return <span key={i}>{part}</span>;
        const field = fields.find(f => f.key === m[1]);
        if (!field) return null;
        return (
          <span key={i} className='inline-block w-44 align-middle font-normal'>
            <FieldInput field={field} placeholder={field.label} data={first?.[field.key] ?? { value: '', aiFilled: false }} onChange={value => group.indices.forEach(index => store.setRowField(index, field.key, value))} />
          </span>
        );
      })}
    </div>
  );
}

/** 紙本表格（metadata tables[]）：多層表頭、斜線角、斜線格、列標題合併、合計列、可新增列與序號 */
export function PaperTable({ table }: { table: ReportPaperTableDef }) {
  const store = usePaperStore();
  const [open, setOpen] = useState(false);
  const { ref: scrollRef, overflowing } = useHorizontalOverflow();

  // 可重複列的表格一進來預設有一列空白列（只在進頁時補，之後使用者可以刪光）；對帳頁不補、列欄位對不上表頭改用卡片的也不補
  useEffect(() => {
    const grid = table.repeatable && (table.rowColumnsMatch || table.rowColumns.length === 0);
    if (grid && !store.renderValue && store.rows.length === 0) store.addRow([...table.rowColumns, ...table.groupFields]);
    // 只在進頁時執行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const header = buildHeader(table.columns);
  const hasGroupCol = table.rows.some(r => r.group);
  const hasLabelCol = table.rows.some(r => r.label) || !!table.corner;
  const hasNumber = !!table.rowNumber;
  const headerDepth = header.length;

  // 可重複表但列欄位對不上表頭：資料列改用卡片，固定列（合計）仍畫成表格
  const cardFallback = table.repeatable && !table.rowColumnsMatch && table.rowColumns.length > 0;
  const gridRepeatable = table.repeatable && !cardFallback;

  const cellOf = (rowNo: string | number, columnCode: string) => table.cells[`${rowNo}|${columnCode}`];
  const rowCells = (rowNo: string | number) => table.columns.map(c => cellOf(rowNo, c.code)).filter((f): f is ReportFieldDef => !!f);
  const rowShown = (rowNo: string | number) => rowCells(rowNo).some(f => isFieldShown(f, store));
  const rowFilled = (rowNo: string | number) => rowCells(rowNo).some(f => store.isFilled(f));

  // 對帳模式只列有數字的列
  // 有分組時小計列改為每組各畫一列，固定列只留合計
  const grouped = !!table.groupBy && gridRepeatable;
  const fixedRows = table.rows.filter(r => (grouped && r.rowNo === 'SUBTOTAL' ? false : store.renderValue ? rowShown(r.rowNo) : true));
  const canCollapse = store.canCollapse && fixedRows.length > ROW_COLLAPSE_THRESHOLD;
  const isCollapsible = (rowNo: string | number) => !TOTAL_ROW_NOS.includes(String(rowNo)) && !rowFilled(rowNo);
  const collapsedRows = fixedRows.filter(r => !isCollapsible(r.rowNo));
  // 整張表都沒填而被收合時，至少先露出第一列，使用者才看得到表長什麼樣；其餘照舊收起
  const visibleRows = canCollapse && !open ? (collapsedRows.length > 0 || store.renderValue ? collapsedRows : fixedRows.slice(0, 1)) : fixedRows;
  const hiddenCount = fixedRows.length - visibleRows.length;

  const dataRows = gridRepeatable ? store.rows : [];
  const showGrid = (store.renderValue ? visibleRows.length : fixedRows.length) > 0 || gridRepeatable;
  if (!showGrid && !cardFallback) return null;

  // 合併列標題：rowGroup 相同且相鄰的列，第一列放群組格並 rowSpan
  const groupSpan = (index: number) => {
    const g = visibleRows[index].group;
    if (!g || (index > 0 && visibleRows[index - 1].group === g)) return 0;
    let n = 1;
    while (index + n < visibleRows.length && visibleRows[index + n].group === g) n++;
    return n;
  };

  // 表名本身已以「明細」結尾（如「投資人明細」）就不再重複加字
  const addLabel = `新增一列${table.title ?? ''}${table.title?.endsWith('明細') ? '' : '明細'}`;
  /** 手機橫向捲動時，左側標籤欄黏在左邊（不透明底色），往右捲仍看得到這一列是什麼項目；桌機表格不捲動、不需要 */
const STICKY_LABEL = 'sticky left-0 z-[1] bg-white nav:static nav:z-auto';
const border = 'border border-neutral-blue-gray/30';

  const leadCols = (hasNumber ? 1 : 0) + (hasGroupCol ? 1 : 0) + (hasLabelCol ? 1 : 0);

  const renderDataRow = (row: Record<string, { value: string | number; aiFilled: boolean }>, index: number) => (
    <tr key={`data-${index}`}>
      {hasNumber && <td className={cn(border, 'px-2 text-center tabular-nums text-neutral-mid')}>{String(index + 1).padStart(table.rowNumber?.pad || 1, '0')}</td>}
      {hasGroupCol && <td className={border} />}
      {hasLabelCol && <td className={cn(border, STICKY_LABEL)} />}
      {table.columns.map(c => {
        const col = table.rowColumns.find(f => f.columnCode === c.code);
        return (
          <td key={c.code} className={cn(border, col ? cellMinWidthClass(col) : 'min-w-[144px]', 'p-1.5 align-middle')}>
            {col && <FieldInput field={col} data={row[col.key] ?? { value: '', aiFilled: false }} autoValue={computeRowFieldValue(col, table.rowColumns, row)} onChange={value => store.setRowField(index, col.key, value)} />}
          </td>
        );
      })}
      <td className={cn(border, 'px-1 text-center')}>
        <button type='button' onClick={() => store.removeRow(index)} aria-label='刪除此列' className='rounded-full p-3.5 text-neutral-mid hover:bg-surface-cream hover:text-neutral-dark nav:p-1'>
          <X size={16} />
        </button>
      </td>
    </tr>
  );

  // 新增一列：有分組時沿用最後一組的分組欄位值（加進同一組）；新增類別則分組欄位留空，自成一組
  const addDataRow = (inheritGroup: boolean) => {
    const at = store.rows.length;
    const last = [...store.rows].reverse().find(r => !isSubtotalRow(r));
    store.addRow([...table.rowColumns, ...table.groupFields]);
    if (inheritGroup && last) {
      for (const f of table.groupFields) store.setRowField(at, f.key, last[f.key]?.value ?? '');
      store.setRowField(at, GROUP_MARK, last[GROUP_MARK]?.value ?? '');
    }
    // 新增類別：給新的群組標記，類別編號、名稱留空也會自成一組
    if (!inheritGroup) store.setRowField(at, GROUP_MARK, `${Date.now()}`);
  };

  // 在某一組（類別）的最後一列後面插入新的一列，沿用該組的類別編號、名稱與群組標記
  const addRowToGroup = (group: RowGroup) => {
    const lastIndex = group.indices[group.indices.length - 1];
    const source = store.rows[group.indices[0]];
    const at = lastIndex + 1;
    store.addRow([...table.rowColumns, ...table.groupFields], at);
    for (const f of table.groupFields) store.setRowField(at, f.key, source?.[f.key]?.value ?? '');
    store.setRowField(at, GROUP_MARK, source?.[GROUP_MARK]?.value ?? '');
  };


  return (
    <div className='flex min-w-0 flex-col gap-2'>
      {/* 表格的說明文字（table.note）是純說明，不顯示 */}
      {(table.title || (showGrid && overflowing)) && (
        <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1'>
          {table.title && <h3 className='text-base font-bold text-neutral-dark'>{table.title}</h3>}
          {showGrid && overflowing && (
            <span className='flex items-center gap-1 text-xs text-neutral-mid'>
              <MoveHorizontal size={14} aria-hidden='true' className='shrink-0' />
              表格較寬，可左右捲動看其餘欄位
            </span>
          )}
        </div>
      )}

      {showGrid && (
        <div ref={scrollRef} className='overflow-x-auto rounded-lg border border-neutral-blue-gray/30'>
          <table className='w-full border-collapse text-sm'>
            <thead className='bg-surface-cream text-xs font-bold text-neutral-dark'>
              {header.map((cells, level) => (
                <tr key={level}>
                  {level === 0 && hasNumber && (
                    <th rowSpan={headerDepth} className={cn(border, 'w-14 px-2 py-2 text-center')}>
                      {table.rowNumber?.title}
                    </th>
                  )}
                  {level === 0 && hasGroupCol && <th rowSpan={headerDepth} className={cn(border, 'px-2 py-2')} />}
                  {level === 0 && hasLabelCol && (
                    <th rowSpan={headerDepth} className={cn(border, 'min-w-[96px] p-0 nav:min-w-[140px]', hasLabelCol && 'sticky left-0 z-[2] bg-surface-cream nav:static nav:z-auto', table.corner && CORNER_SLASH_CLASS)}>
                      {table.corner && (
                        <div className='flex h-full min-h-14 flex-col justify-between px-2 py-1'>
                          <span className='text-right'>{table.corner.column}</span>
                          <span className='text-left'>{table.corner.row}</span>
                        </div>
                      )}
                    </th>
                  )}
                  {cells.map((c, i) => (
                    <th key={i} colSpan={c.colSpan} rowSpan={c.rowSpan} className={cn(border, 'px-2 py-2 text-center align-middle')}>
                      {c.text}
                      {!store.renderValue && c.official && <span className='ml-1 text-brand-blue'>({c.official})</span>}
                      {!store.renderValue && c.refNo && <span className='ml-1 text-brand-blue'>{c.refNo}</span>}
                    </th>
                  ))}
                  {level === 0 && gridRepeatable && !store.renderValue && <th rowSpan={headerDepth} className={cn(border, 'w-14 nav:w-10')} />}
                </tr>
              ))}
            </thead>
            <tbody>
              {grouped
                ? buildRowGroups(dataRows, table.groupBy!.fieldCodes).map((group, gi) => (
                    <Fragment key={`group-${gi}`}>
                      <tr className='bg-surface-cream/60'>
                        <td colSpan={leadCols + table.columns.length + 1} className={cn(border, 'px-2 py-2')}>
                          {table.groupBy!.headerTemplate && <GroupHeader template={table.groupBy!.headerTemplate} fields={table.groupFields} group={group} />}
                        </td>
                      </tr>
                      {group.indices.map(index => renderDataRow(dataRows[index], index))}
                      {!store.renderValue && (
                        <tr>
                          <td colSpan={leadCols + table.columns.length + 1} className={cn(border, 'px-2 py-1')}>
                            <button type='button' onClick={() => addRowToGroup(group)} className='flex min-h-11 items-center gap-1 px-1 py-1 text-[13px] font-medium text-brand-blue hover:underline nav:min-h-0'>
                              <Plus size={14} />
                              在此類別新增一列
                            </button>
                          </td>
                        </tr>
                      )}
                      <tr className='font-bold'>
                        {Array.from({ length: leadCols }).map((_, i) => (
                          <td key={i} className={cn(border, i === leadCols - 1 && STICKY_LABEL, 'px-2 py-1.5 align-middle text-neutral-dark')}>
                            {i === leadCols - 1 ? table.groupBy!.subtotalLabel : null}
                          </td>
                        ))}
                        {table.columns.map(c => {
                          const sub = table.subtotalColumns.find(f => f.columnCode === c.code);
                          return sub ? (
                            <td key={c.code} className={cn(border, 'p-1.5 align-middle')}>
                              <GroupSubtotalCell table={table} group={group} sub={sub} />
                            </td>
                          ) : (
                            <td key={c.code} className={cn(border, SLASH_CLASS)} />
                          );
                        })}
                        <td className={border} />
                      </tr>
                    </Fragment>
                  ))
                : dataRows.map((row, index) => renderDataRow(row, index))}
              {visibleRows.map((row, index) => {
                const total = TOTAL_ROW_NOS.includes(String(row.rowNo));
                const span = groupSpan(index);
                return (
                  <tr key={String(row.rowNo)} className={cn(total && 'font-bold')}>
                    {hasNumber && <td className={border} />}
                    {hasGroupCol && span > 0 && (
                      <td rowSpan={span} className={cn(border, 'px-2 py-1.5 align-middle font-medium text-neutral-dark')}>
                        {row.group}
                      </td>
                    )}
                    {/* 沒有分組標題的列（如免稅收入、減：退回及折讓、合計）：標題放在最左邊那格，跨過分組欄與標籤欄 */}
                    {hasGroupCol && !row.group && hasLabelCol && row.label ? (
                      <td colSpan={2} className={cn(border, 'px-2 py-1.5 align-middle text-neutral-dark')}>
                        {row.label}
                      </td>
                    ) : (
                      <>
                        {hasGroupCol && !row.group && <td className={border} />}
                        {hasLabelCol && <td className={cn(border, STICKY_LABEL, 'px-2 py-1.5 align-middle text-neutral-dark')}>{row.label}</td>}
                      </>
                    )}
                    {table.columns.map(c => {
                      const f = cellOf(row.rowNo, c.code);
                      // 紙本斜線：沒有欄位的格子畫斜線；對帳模式下有欄位但沒有數字的格子留白
                      if (!f || f.hidden) return <td key={c.code} className={cn(border, SLASH_CLASS)} />;
                      return (
                        <td key={c.code} className={cn(border, 'p-1.5 align-middle')}>
                          {isFieldShown(f, store) && <Cell field={f} hideCode={!!(c.refNo || c.officialCode)} />}
                        </td>
                      );
                    })}
                    {gridRepeatable && !store.renderValue && <td className={border} />}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {canCollapse && (hiddenCount > 0 || (open && fixedRows.some(r => isCollapsible(r.rowNo)))) && (
        <button type='button' onClick={() => setOpen(v => !v)} className='flex min-h-11 items-center gap-1 self-start px-1 py-1 text-[13px] font-medium text-brand-blue hover:underline nav:min-h-0'>
          <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
          {open ? '收合沒有金額的列' : `顯示其餘 ${hiddenCount} 列沒有金額的項目`}
        </button>
      )}

      {cardFallback && <RowCards columns={table.rowColumns} addLabel={addLabel} />}

      {gridRepeatable && !store.renderValue && (
        <div className='grid grid-cols-1 gap-2'>
          {/* 有分組時，新增明細按鈕在每一組裡（在此類別新增一列），這裡只留新增類別 */}
          {!grouped && (
            <button
              type='button'
              onClick={() => addDataRow(true)}
              className='flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-blue-gray/50 py-3 text-sm font-medium text-brand-blue hover:border-brand-blue hover:bg-brand-blue/5'
            >
              <Plus size={16} />
              {addLabel}
            </button>
          )}
          {grouped && (
            <button
              type='button'
              onClick={() => addDataRow(false)}
              className='flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-blue-gray/50 py-3 text-sm font-medium text-brand-blue hover:border-brand-blue hover:bg-brand-blue/5'
            >
              <Plus size={16} />
              新增類別
            </button>
          )}
        </div>
      )}
    </div>
  );
}
