'use client';

import { AlertTriangle } from 'lucide-react';
import { GROUP_ORDER, fmtNt, type Totals } from '../calc';
import AllocationGroupCard from '../components/AllocationGroupCard';
import DetailsTable from '../components/DetailsTable';
import type { CompanyInfo, DetailRow, DistributionRecord, GroupDraft, GroupKey } from '../types';

interface AllocateStepProps {
  company: CompanyInfo;
  record: DistributionRecord;
  details: DetailRow[];
  totals: Totals;
  signedCount: number;
  onGroupChange: (key: GroupKey, next: GroupDraft) => void;
}

export default function AllocateStep({ company, record, details, totals, signedCount, onGroupChange }: AllocateStepProps) {
  return (
    <div className="flex flex-col gap-4">
      {signedCount > 0 && (
        <p className="flex items-start gap-2 rounded-md bg-surface-warm px-4 py-3 text-sm text-neutral-dark">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-semantic-warm-dark" />
          已有 {signedCount} 位董事簽署議事錄。修改任何內容，已簽署的名會全部作廢，需重新簽署。
        </p>
      )}
      {record.signaturesVoided && signedCount === 0 && (
        <p className="rounded-md border border-semantic-error bg-white px-4 py-3 text-sm text-semantic-error">分配內容已修改，先前的簽名已作廢，完成後需請全體董事重新簽署。</p>
      )}

      {GROUP_ORDER.map(key => (
        <AllocationGroupCard
          key={key}
          groupKey={key}
          company={company}
          draft={record.groups[key]}
          remaining={totals.remaining}
          onChange={next => onGroupChange(key, next)}
        />
      ))}

      {totals.remaining < 0 && (
        <p className="rounded-md border border-semantic-error bg-white px-4 py-3 text-sm text-semantic-error">分配總額超過可分配盈餘 {fmtNt(-totals.remaining)}，請調整金額。</p>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-neutral-blue-gray/30 bg-white p-5">
        <div className="font-notoSerif text-lg font-semibold text-neutral-dark">分配明細（依身份、人員）</div>
        <DetailsTable details={details} distributable={totals.distributable} remaining={totals.remaining} />
      </div>
    </div>
  );
}
