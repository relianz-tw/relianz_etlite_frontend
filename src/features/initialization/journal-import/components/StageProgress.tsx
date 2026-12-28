import Modal from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import type { JobProgress } from '@/api/journalImportEvents';
import { Check, Loader2 } from 'lucide-react';

/** 整體完成百分比：後端有給就用後端的，沒有就用已完成階段加上目前階段的進度平均分配 */
function overallPercent({ current, stagePercent, stages, overallPercent: fromServer }: JobProgress): number {
  if (fromServer !== null) return Math.min(100, Math.max(0, Math.floor(fromServer)));
  if (current >= stages.length) return 100;
  return Math.floor(((current + stagePercent / 100) / stages.length) * 100);
}

/**
 * 階段式處理進度（彈窗）：已完成打勾、進行中轉圈、尚未開始淡色；排隊中顯示前面還有幾個任務。
 * 用彈窗是因為使用者按下辨識時頁面多半已捲到下方，放在頁首的進度區看不到。
 * 處理中不可關閉（dismissible=false），由呼叫端在工作結束時卸載或把 open 設為 false。
 */
export function StageProgress({ open, title, progress }: { open: boolean; title: string; progress: JobProgress }) {
  const percent = overallPercent(progress);
  return (
    <Modal open={open} onClose={() => undefined} title={title} dismissible={false}>
      <div className='flex flex-col gap-4'>
      <div className='flex justify-end'>
        <span className='text-sm font-semibold text-neutral-dark'>{percent}%</span>
      </div>
      <div role='progressbar' aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className='h-2 overflow-hidden rounded-full bg-surface-off-white'>
        <div className='h-full rounded-full bg-brand-primary transition-[width] duration-100' style={{ width: `${percent}%` }} />
      </div>
      {progress.queuePosition > 0 && <p className='text-[13px] text-neutral-mid'>前面還有 {progress.queuePosition} 個任務在處理，請稍候。</p>}
      <ol role='status' aria-live='polite' className='flex flex-col gap-2'>
        {progress.stages.map((label, index) => {
          const done = index < progress.current;
          const active = index === progress.current;
          return (
            <li key={`${index}-${label}`} className={cn('flex items-center gap-2 text-sm', done || active ? 'text-neutral-dark' : 'text-neutral-mid')}>
              {done ? <Check size={16} aria-hidden='true' className='text-semantic-success' /> : active ? <Loader2 size={16} aria-hidden='true' className='animate-spin text-brand-primary' /> : <span aria-hidden='true' className='size-4 rounded-full border border-neutral-blue-gray' />}
              {label}
              {active && <span className='ml-auto text-xs text-neutral-mid'>{progress.stagePercent}%</span>}
            </li>
          );
        })}
      </ol>
      {progress.warnings.length > 0 && (
        <ul className='flex flex-col gap-1 text-[13px] text-semantic-warm-dark'>
          {progress.warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}
      </div>
    </Modal>
  );
}
