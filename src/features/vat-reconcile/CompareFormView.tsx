'use client';

import { getFormMetadata } from '@/api/peit';
import type { VatCompareDiff } from '@/api/peit';
import { buildReportPage } from '@/features/initialization/reports';
import type { ReportFieldDef, ReportPageDef } from '@/features/initialization/reports';
import { PaperForm } from '@/features/initialization/components/paper/PaperForm';
import type { PaperStore } from '@/features/initialization/components/paper/PaperStore';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { cn, formatTWD } from '@/lib/utils';
import { CircleCheck, Triangle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { hasDelta } from './derive';

/** 申報書類型 → GET /ael/peit/form/metadata 的 formNo（11＝401、12＝403） */
const FORM_NO: Record<string, number> = { '401': 11, '403': 12 };

/** 同一年度、同一種申報書的欄位排版只取一次；失敗時移除快取，下次重試 */
const pageCache = new Map<string, Promise<ReportPageDef>>();
function loadPage(formKind: string, taxYear: number): Promise<ReportPageDef> {
  const key = `${formKind}-${taxYear}`;
  let promise = pageCache.get(key);
  if (!promise) {
    promise = getFormMetadata(FORM_NO[formKind], taxYear).then(buildReportPage);
    promise.catch(() => pageCache.delete(key));
    pageCache.set(key, promise);
  }
  return promise;
}

/** 比例欄位（0–1 小數）以百分比顯示，其餘為金額元 */
const formatValue = (field: ReportFieldDef, value: number | null): string => {
  if (value === null) return '—';
  return field.type === 'decimal' ? `${(value * 100).toFixed(2)}%` : formatTWD(value);
};

/**
 * 一格的狀態：方向以 delta（帳簿 − 申報書）判斷。
 * 申報書那欄是空的（filedValue 為 null）時沒有可比的基準，不講需不需要動。
 */
function cellStatus(diff: VatCompareDiff) {
  if (diff.filedValue === null) return { label: '無申報值', icon: null, size: 0, flip: false, color: 'text-neutral-blue-gray' } as const;
  // 符合用圓圈打勾，與待完成項目已完成列同一個圖示；圓圈較小會糊，字級不變但圖示放大一點
  if (!hasDelta(diff)) return { label: '符合', icon: CircleCheck, size: 14, flip: false, color: 'text-semantic-success' } as const;
  // 實心三角（Triangle 填滿）對齊設計稿的 ▲▼；向下的狀態把同一個圖示轉 180°
  return (diff.delta as number) > 0
    ? ({ label: '需減少', icon: Triangle, size: 11, flip: false, color: 'text-semantic-warm-dark' } as const)
    : ({ label: '需補登', icon: Triangle, size: 11, flip: true, color: 'text-brand-primary' } as const);
}

/** 申報書（溫暖米底＝已存檔鎖定）與目前帳簿（白底細框）各一格，兩格等寬、框線粗細一致 */
function ValueBox({ label, value, locked }: { label: string; value: string; locked?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-0.5 rounded-md border px-2 py-1.5',
        locked ? 'border-surface-cream bg-surface-cream' : 'border-neutral-blue-gray/30 bg-white',
      )}
    >
      <span className='text-[11px] leading-none text-neutral-mid'>{label}</span>
      <span className={cn('text-[13px] tabular-nums', locked ? 'text-neutral-dark' : 'font-semibold text-neutral-dark')}>{value}</span>
    </div>
  );
}

/** 一個欄位的比對格：上排狀態與差額，下排申報書／目前帳簿兩個數字，列與表格格子共用 */
function CompareCells({ field, diff }: { field: ReportFieldDef; diff: VatCompareDiff }) {
  const { label, icon: Icon, size, flip, color } = cellStatus(diff);
  const changed = hasDelta(diff);
  return (
    <div className='flex min-w-[200px] flex-col gap-1.5'>
      <div className='flex items-baseline justify-between gap-2'>
        <span className={cn('flex items-center gap-0.5 text-[13px] font-medium', color)}>
          {Icon && (
            <Icon
              size={size}
              aria-hidden='true'
              className={cn('shrink-0 self-center', Icon === Triangle && 'fill-current', flip && 'rotate-180')}
            />
          )}
          {label}
        </span>
        <span className={cn('text-lg font-semibold tabular-nums', changed ? color : 'text-neutral-blue-gray')}>
          {changed ? formatValue(field, Math.abs(diff.delta as number)) : '—'}
        </span>
      </div>
      <div className='grid grid-cols-2 gap-1.5'>
        <ValueBox label='申報書' value={formatValue(field, diff.filedValue)} locked />
        <ValueBox label='目前帳簿' value={formatValue(field, diff.invoiceValue)} />
      </div>
    </div>
  );
}

interface CompareFormViewProps {
  /** 401 或 403 */
  formKind: string;
  taxYear: number;
  diffs: VatCompareDiff[];
}

const EMPTY_FIELD = { value: '', aiFilled: false };
const noop = () => {};

/**
 * 比對表：與開帳 401／403 表單共用同一套紙本對照版面（PaperForm），每個欄位改為唯讀的狀態卡片
 * （狀態與差額在上、申報書與目前帳簿兩個數字在下）。區塊、表格、列配對都取自 metadata，數字一律用 compare 回傳值，前端不加總。
 */
export default function CompareFormView({ formKind, taxYear, diffs }: CompareFormViewProps) {
  const [page, setPage] = useState<ReportPageDef | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setPage(null);
    setError('');
    loadPage(formKind, taxYear)
      .then(p => !cancelled && setPage(p))
      .catch(err => !cancelled && setError(getFriendlyErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [formKind, taxYear]);

  const store = useMemo<PaperStore | null>(() => {
    if (!page) return null;
    const diffMap = new Map(diffs.map(d => [d.fieldCode, d]));
    return {
      page,
      get: () => EMPTY_FIELD,
      set: noop,
      rows: [],
      addRow: noop,
      removeRow: noop,
      setRowField: noop,
      // 帳簿與申報皆為 0／空且沒有差額的欄位視為沒有數字，預設收合避免上百列雜訊
      isFilled: field => {
        const d = diffMap.get(field.key);
        return !!d && (d.invoiceValue !== 0 || (d.filedValue ?? 0) !== 0 || hasDelta(d));
      },
      collapseThreshold: 0,
      canCollapse: true,
      // 只列 compare 有回傳的欄位
      renderValue: field => {
        const d = diffMap.get(field.key);
        return d ? <CompareCells field={field} diff={d} /> : null;
      },
      valueWidthClass: '240px',
    };
  }, [page, diffs]);

  if (error) return <div className='rounded-md bg-surface-cream p-6 text-center text-sm text-semantic-error'>{error}</div>;
  if (!page || !store) return <div className='rounded-md bg-surface-cream p-6 text-center text-sm text-neutral-mid'>載入中…</div>;

  return <PaperForm sections={page.sections} store={store} />;
}
