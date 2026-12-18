import { fmtNt, type Totals } from '../calc';

interface BalanceBarProps {
  companyName: string;
  yearRoc: number;
  earnings: number;
  totals: Totals;
  /** 步驟 3 才顯示已分配與仍可分配餘額 */
  showAllocation: boolean;
}

function Figure({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[13px] text-neutral-mid">{label}</div>
      <div className={`font-mono text-xl font-semibold tabular-nums text-neutral-dark ${tone}`}>{value}</div>
    </div>
  );
}

/** 盈餘金額、法定公積與可分配盈餘列；分配步驟時另顯示已分配與仍可分配餘額（隨輸入動態更新） */
export default function BalanceBar({ companyName, yearRoc, earnings, totals, showAllocation }: BalanceBarProps) {
  const over = totals.remaining < 0;
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-lg border border-neutral-blue-gray/30 border-l-4 border-l-brand-blue bg-white px-5 py-4 nav:px-8">
      <div className="min-w-[240px] flex-1">
        <div className="text-[13px] text-neutral-mid">
          您 {companyName} {yearRoc} 年度尚有盈餘
        </div>
        <div className="font-notoSerif text-[28px] font-semibold tabular-nums text-neutral-dark">{fmtNt(earnings)}</div>
      </div>
      <Figure label="先提列法定盈餘公積（10%）" value={`- ${fmtNt(totals.reserve)}`} />
      <Figure label="可分配盈餘" value={fmtNt(totals.distributable)} />
      {showAllocation && (
        <>
          <Figure label="已分配" value={fmtNt(totals.allocated)} />
          <Figure label="仍可分配餘額" value={fmtNt(Math.max(totals.remaining, 0))} tone={over ? 'text-semantic-error' : 'text-semantic-success'} />
        </>
      )}
    </div>
  );
}
