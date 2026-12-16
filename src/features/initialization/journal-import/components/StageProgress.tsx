import SectionCard from '@/components/ui/SectionCard';
import { cn } from '@/lib/utils';
import { Check, Loader2 } from 'lucide-react';
import { overallPercent, type ProgressState } from '../progress';

/** 階段式處理進度：已完成打勾、進行中轉圈、尚未開始淡色 */
export function StageProgress({ title, progress }: { title: string; progress: ProgressState }) {
  const percent = overallPercent(progress);
  return (
    <SectionCard>
      <div className='flex items-baseline justify-between'>
        <h2 className='text-base font-semibold text-neutral-dark'>{title}</h2>
        <span className='text-sm font-semibold text-neutral-dark'>{percent}%</span>
      </div>
      <div role='progressbar' aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className='h-2 overflow-hidden rounded-full bg-surface-off-white'>
        <div className='h-full rounded-full bg-brand-primary transition-[width] duration-100' style={{ width: `${percent}%` }} />
      </div>
      <ol role='status' aria-live='polite' className='flex flex-col gap-2'>
        {progress.stages.map((label, index) => {
          const done = index < progress.current;
          const active = index === progress.current;
          return (
            <li key={label} className={cn('flex items-center gap-2 text-sm', done || active ? 'text-neutral-dark' : 'text-neutral-mid')}>
              {done ? <Check size={16} aria-hidden='true' className='text-semantic-success' /> : active ? <Loader2 size={16} aria-hidden='true' className='animate-spin text-brand-primary' /> : <span aria-hidden='true' className='size-4 rounded-full border border-neutral-blue-gray' />}
              {label}
              {active && <span className='ml-auto text-xs text-neutral-mid'>{progress.stagePercent}%</span>}
            </li>
          );
        })}
      </ol>
    </SectionCard>
  );
}
