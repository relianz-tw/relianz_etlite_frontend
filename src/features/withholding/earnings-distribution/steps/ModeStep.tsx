'use client';

import Checkbox from '@/components/ui/Checkbox';
import { cn } from '@/lib/utils';
import { fmtNt, type Totals } from '../calc';
import type { DistributionMode } from '../types';

interface ModeStepProps {
  mode: DistributionMode | null;
  retainAgreed: boolean;
  totals: Totals;
  onModeChange: (mode: DistributionMode) => void;
  onAgreeChange: (agreed: boolean) => void;
}

const OPTIONS: { value: DistributionMode; title: string; desc: string }[] = [
  { value: 'distribute', title: '進行盈餘分配', desc: '依董事、監察人、股東、母公司、員工分配，可複合分配。' },
  { value: 'retain', title: '保留盈餘（不進行分配）', desc: '盈餘留在公司，不分配給任何對象。' },
];

export default function ModeStep({ mode, retainAgreed, totals, onModeChange, onAgreeChange }: ModeStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 nav:grid-cols-2">
        {OPTIONS.map(o => (
          <button
            key={o.value}
            type="button"
            aria-pressed={mode === o.value}
            onClick={() => onModeChange(o.value)}
            className={cn(
              'flex min-h-11 flex-col gap-2 rounded-lg bg-white p-6 text-left transition-colors',
              mode === o.value ? 'border-2 border-brand-blue' : 'border border-neutral-blue-gray/30 hover:bg-surface-off-white',
            )}
          >
            <span className="font-notoSerif text-xl font-semibold text-neutral-dark">{o.title}</span>
            <span className="text-sm text-neutral-mid">{o.desc}</span>
          </button>
        ))}
      </div>

      {mode === 'retain' && (
        <div className="flex flex-col gap-4 rounded-lg border border-neutral-blue-gray/30 bg-white p-6">
          <p className="text-[15px] leading-relaxed text-neutral-dark">
            依《所得稅法》第 66 條之 9 規定，營利事業當年度盈餘若未作分配，會額外加徵 5% 未分配盈餘營利事業所得稅（試算金額：
            <b className="text-semantic-error">{fmtNt(totals.leftoverTax)}</b>）。
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-neutral-dark">
            <Checkbox checked={retainAgreed} onChange={() => onAgreeChange(!retainAgreed)} aria-label="我已瞭解，我選擇不進行盈餘分配" />
            我已瞭解，我選擇不進行盈餘分配
          </label>
        </div>
      )}
    </div>
  );
}
