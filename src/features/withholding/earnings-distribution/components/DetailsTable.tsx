import { fmtNt } from '../calc';
import type { DetailRow } from '../types';

interface DetailsTableProps {
  details: DetailRow[];
  /** 占比的分母（可分配盈餘） */
  distributable: number;
  /** 有傳才在表尾顯示「仍可分配餘額」 */
  remaining?: number;
}

/** 依身份、人員列出每個人分到多少錢；步驟 3 總表與確認頁共用 */
export default function DetailsTable({ details, distributable, remaining }: DetailsTableProps) {
  const total = details.reduce((sum, d) => sum + d.amount, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm text-neutral-dark">
        <thead>
          <tr className="border-b-[1.5px] border-neutral-blue-gray text-[13px] text-neutral-mid">
            <th className="w-20 py-2 font-normal">身份</th>
            <th className="py-2 font-normal">姓名</th>
            <th className="py-2 font-normal">備註</th>
            <th className="w-40 py-2 text-right font-normal">金額</th>
            <th className="w-20 py-2 text-right font-normal">占比</th>
          </tr>
        </thead>
        <tbody>
          {details.length === 0 && (
            <tr>
              <td colSpan={5} className="py-4 text-neutral-mid">
                尚未加入任何分配對象。
              </td>
            </tr>
          )}
          {details.map(d => (
            <tr key={`${d.groupKey}-${d.personId}`} className="border-b border-neutral-blue-gray/30">
              <td className="py-2">{d.role}</td>
              <td className="py-2">{d.name}</td>
              <td className="py-2 text-[13px] text-neutral-mid">{d.note}</td>
              <td className="py-2 text-right font-semibold tabular-nums">{fmtNt(d.amount)}</td>
              <td className="py-2 text-right text-[13px] text-neutral-mid tabular-nums">{distributable > 0 ? `${((d.amount / distributable) * 100).toFixed(1)}%` : '-'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="py-2 font-semibold">
              合計
            </td>
            <td className="py-2 text-right font-semibold tabular-nums">{fmtNt(total)}</td>
            <td />
          </tr>
          {remaining !== undefined && (
            <tr className="text-[13px] text-neutral-mid">
              <td colSpan={3} className="py-1">
                仍可分配餘額（未分配視為保留）
              </td>
              <td className={`py-1 text-right font-semibold tabular-nums ${remaining < 0 ? 'text-semantic-error' : ''}`}>{fmtNt(remaining)}</td>
              <td />
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  );
}
