'use client';

import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { CircleCheck, Lock } from 'lucide-react';
import { useState } from 'react';
import { fmtNt, type Totals } from './calc';
import DetailsTable from './components/DetailsTable';
import type { CompanyInfo, DetailRow, DistributionRecord } from './types';

interface SummaryViewProps {
  company: CompanyInfo;
  record: DistributionRecord;
  details: DetailRow[];
  totals: Totals;
  /** 扣繳申報已送出：內容鎖定，不可修改 */
  locked: boolean;
  justCompleted: boolean;
  onEdit: () => void;
}

/** 已完成的盈餘分配檢視：顯示分配內容與簽署狀態，申報送出前可修改（簽名作廢需重簽），送出後鎖定 */
export default function SummaryView({ company, record, details, totals, locked, justCompleted, onEdit }: SummaryViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const retain = record.mode === 'retain';
  const signedCount = company.directors.filter(d => record.signatures[d.id]).length;

  const handleEditClick = () => {
    if (signedCount > 0) setConfirmOpen(true);
    else onEdit();
  };

  return (
    <div className="flex flex-col gap-4">
      {justCompleted && (
        <div className="flex flex-col gap-2 rounded-lg bg-semantic-success-muted/40 p-5">
          <div className="flex items-center gap-2 font-notoSerif text-xl font-semibold text-semantic-success">
            <CircleCheck size={22} />
            {company.earningsYearRoc} 年度盈餘分配已完成
          </div>
          <p className="text-sm text-neutral-dark">分配內容會在隔年度各類扣繳申報時帶入。扣繳申報送出前仍可修改，修改後議事錄需重新簽署；送出後即鎖定。</p>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-lg border border-neutral-blue-gray/30 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-notoSerif text-[22px] font-semibold text-neutral-dark">{company.earningsYearRoc} 年度盈餘分配</h2>
          <Badge tone={retain ? 'neutral' : 'success'}>{retain ? '保留盈餘' : '已完成分配'}</Badge>
        </div>
        <div className="text-[13px] text-neutral-mid">
          盈餘 {fmtNt(company.earnings)}
          {record.completedAt && `　儲存於 ${new Date(record.completedAt).toLocaleString('zh-TW', { hour12: false })}`}
        </div>

        {retain ? (
          <>
            <p className="text-[15px] leading-relaxed text-neutral-dark">
              您選擇不進行盈餘分配，隔年度營所稅將額外加徵 5% 未分配盈餘稅，試算 <b className="text-semantic-error">{fmtNt(totals.leftoverTax)}</b>。
            </p>
            <div className="rounded-md border border-neutral-blue-gray/30 px-4 py-3 text-sm">
              <div className="text-[13px] text-neutral-mid">同意紀錄</div>
              <div>「我已瞭解，我選擇不進行盈餘分配」已勾選</div>
              {record.agreedAt && <div className="text-[13px] text-neutral-mid">{new Date(record.agreedAt).toLocaleString('zh-TW', { hour12: false })}</div>}
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between border-b border-neutral-blue-gray/30 py-2 text-[15px]">
              <span>法定盈餘公積（10%）</span>
              <b className="tabular-nums">{fmtNt(totals.reserve)}</b>
            </div>
            <DetailsTable details={details} distributable={totals.distributable} />
            {totals.remaining > 0 && (
              <p className="rounded-md bg-surface-warm px-4 py-3 text-sm text-neutral-dark">
                未分配 <b>{fmtNt(totals.remaining)}</b> 視為保留，將加徵 5% 未分配盈餘稅，試算 <b>{fmtNt(totals.leftoverTax)}</b>。
              </p>
            )}
          </>
        )}

        <div className="rounded-md border border-neutral-blue-gray/30 px-4 py-3 text-sm">
          議事錄：{signedCount} / {company.directors.length} 位董事已簽署
        </div>

        {locked ? (
          <div className="flex flex-col items-start gap-2">
            <p className="rounded-md bg-surface-off-white px-4 py-3 text-sm text-neutral-dark">{company.earningsYearRoc} 年度扣繳申報已送出，內容已鎖定，無法修改。</p>
            <Button variant="outline" icon={Lock} comingSoon="扣繳申報已送出，無法修改">
              已鎖定
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <Button variant="outline" onClick={handleEditClick}>
              修改分配
            </Button>
            <span className="text-[13px] text-neutral-mid">扣繳申報送出前可修改；修改後議事錄需全體董事重簽</span>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={onEdit}
        title="修改分配內容"
        message={`議事錄已有 ${signedCount} 位董事簽署。修改分配內容後，所有簽名會作廢，全體董事需重新簽署。確定要修改嗎？`}
        confirmLabel="確定修改"
      />
    </div>
  );
}
