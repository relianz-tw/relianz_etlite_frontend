import { fmtNt, type Totals } from '../calc';
import DetailsTable from '../components/DetailsTable';
import type { DetailRow, DistributionMode } from '../types';

interface SubmitStepProps {
  mode: DistributionMode;
  details: DetailRow[];
  totals: Totals;
}

export default function SubmitStep({ mode, details, totals }: SubmitStepProps) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-neutral-blue-gray/30 bg-white p-6">
      <h2 className="font-notoSerif text-[22px] font-semibold text-neutral-dark">確認分配內容</h2>
      {mode === 'retain' ? (
        <p className="text-[15px] leading-relaxed text-neutral-dark">
          您選擇<b>保留盈餘，不進行分配</b>，並已勾選「我已瞭解，我選擇不進行盈餘分配」。隔年度營所稅將額外加徵 5% 未分配盈餘稅，試算{' '}
          <b className="text-semantic-error">{fmtNt(totals.leftoverTax)}</b>。
        </p>
      ) : (
        <>
          <div className="flex justify-between border-b border-neutral-blue-gray/30 py-2 text-[15px]">
            <span>法定盈餘公積（10%）</span>
            <b className="tabular-nums">{fmtNt(totals.reserve)}</b>
          </div>
          <DetailsTable details={details} distributable={totals.distributable} />
          {totals.remaining > 0 && (
            <p className="rounded-md bg-surface-warm px-4 py-3 text-sm text-neutral-dark">
              尚有 <b>{fmtNt(totals.remaining)}</b> 未分配，這部分視為保留盈餘，將加徵 5% 未分配盈餘稅，試算{' '}
              <b className="text-semantic-error">{fmtNt(totals.leftoverTax)}</b>。
            </p>
          )}
        </>
      )}
    </div>
  );
}
