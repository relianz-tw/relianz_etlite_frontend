'use client';

import type { LedgerEntryRevision } from '@/api/types';
import Badge from '@/components/ui/Badge';
import { formatRocDate } from '@/components/ui/DatePicker';

interface TransactionRevisionsCardProps {
  revisions: LedgerEntryRevision[];
  error?: string;
}

/** ISO 時間 → 民國日期＋時分，如「115/12/11 14:44」 */
function formatRevisionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${formatRocDate(date)} ${time}`;
}

/** 交易細節頁的「修改紀錄」：由新到舊列出每次修改改了哪些欄位（修改前 → 修改後） */
export default function TransactionRevisionsCard({ revisions, error }: TransactionRevisionsCardProps) {
  return (
    <div className="rounded-md border border-neutral-blue-gray/30 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-neutral-dark">修改紀錄（{revisions.length}）</h2>
      {error ? (
        <p className="text-sm text-semantic-error">{error}</p>
      ) : revisions.length === 0 ? (
        <p className="text-sm text-neutral-mid">尚無修改紀錄</p>
      ) : (
        <ol className="flex flex-col divide-y divide-neutral-blue-gray/20">
          {revisions.map(revision => (
            <li key={revision.revisionNo} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-neutral-dark">第 {revision.revisionNo} 次修改</span>
                <span className="text-xs text-neutral-mid">{formatRevisionTime(revision.createdAt)}</span>
                {/* 金額或科目變動時後端會迴轉原分錄再重新過帳，日記帳會多出迴轉傳票，提示使用者 */}
                {revision.reposted && <Badge tone="info">已重新過帳</Badge>}
              </div>
              <ul className="flex flex-col gap-1">
                {revision.fields.map(field => (
                  <li key={field.column} className="flex flex-wrap gap-x-2 text-[13px]">
                    <span className="text-neutral-mid">{field.columnLabel}</span>
                    <span className="break-all text-neutral-dark">
                      {field.oldValue || '（空白）'} → {field.newValue || '（空白）'}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
