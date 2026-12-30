'use client';

import type { DuplicateResolution, JournalVoucher, SimilarLedgerEntry } from '@/api/journalImport';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { CircleCheck, Lock } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { DUPLICATE_GROUPS, type DuplicateGroup } from '../checks';
import type { JournalImportController } from '../useJournalImport';
import { CompareDialog } from './CompareDialog';
import { ImportedEntryList } from './ImportedEntryList';
import { OverwriteDialog } from './OverwriteDialog';
import { SameNumberPicker } from './SameNumberPicker';
import { useLocalPage } from './useLocalPage';
import { VoucherFixModal } from './VoucherFixModal';

const PAGE_SIZE = 5;

/** 檔案裡同號的傳票後端會先併成一張，這種傳票後端不認為有重複、不接受「不匯入」，只能改號碼或刪明細 */
const MERGED_VOUCHER_MESSAGE = '檔案裡同號的傳票已合併成這一張，不能直接不匯入。請按「改號碼或明細」，刪掉重複的明細或改成新的號碼。';

const GROUP_TEXT: Record<DuplicateGroup, { title: string; description: string }> = {
  inFile: {
    title: '檔案內重複',
    description: '同一份檔案裡，有相同號碼、相同日期的傳票。一個號碼只能有一張，請選一張匯入，其他的不會匯入；如果都要匯入，請改其中一張的號碼。',
  },
  inLedger: {
    title: '帳簿已有同號傳票',
    description: '帳簿裡已經有相同號碼、相同日期的傳票。請改號碼、用這張覆寫原本那張，或不匯入（帳簿維持原本那張）。',
  },
  similar: {
    title: '疑似重複',
    description: '傳票號碼不同，但日期、科目和金額都和另一筆相同。請對照後確認是不是同一筆。',
  },
};

interface BulkAction {
  resolution: DuplicateResolution;
  label: string;
  message: (count: string) => ReactNode;
}

/** 一鍵處理：檔案內重複不提供，同號的每一張都不匯入會兩張都沒進帳，必須逐張看 */
const BULK_ACTIONS: Record<DuplicateGroup, BulkAction[]> = {
  inFile: [],
  inLedger: [
    {
      resolution: 'overwrite',
      label: '全部覆寫',
      message: count => (
        <>
          確認匯入後，帳簿裡和這 {count} 張同號的<strong>原交易與發票都會作廢</strong>（包含同號的每一筆，以及共用同一張發票的其他交易），改用檔案裡的。銷項需要換新發票號碼的不會被覆寫，會留在清單上讓您逐張處理。
        </>
      ),
    },
    { resolution: 'skip', label: '全部不匯入', message: count => `這 ${count} 張都不匯入，帳簿維持原本的內容。` },
  ],
  similar: [
    { resolution: 'notDuplicate', label: '全部不是重複', message: count => `這 ${count} 張都會當成新的傳票匯入。如果其實是同一筆，帳簿會重複計算。` },
    { resolution: 'skip', label: '全部不匯入', message: count => `這 ${count} 張都不匯入，帳簿維持原本的內容。` },
  ],
};

type Dialog = { type: 'edit' | 'overwrite'; voucher: JournalVoucher } | { type: 'compare'; voucher: JournalVoucher; entry: SimilarLedgerEntry };

interface GroupProps {
  group: DuplicateGroup;
  vouchers: JournalVoucher[];
  /** 前面還有哪一類沒處理完；有值時只能看不能操作 */
  waitingFor: string | null;
  controller: JournalImportController;
  openDialog: (dialog: Dialog) => void;
}

function DuplicateGroupList({ group, vouchers, waitingFor, controller, openDialog }: GroupProps) {
  const { setDuplicateAction, acknowledgeSimilar, resolveDuplicates, issues, batch } = controller;
  // 已寫入一部分的批次，後端不接受修改傳票內容，只能選覆寫或不匯入
  const frozen = batch?.frozen ?? false;
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<BulkAction | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const failedCount = vouchers.filter(v => failures[v.voucherKey]).length;
  // 檔案內重複：同號同日的放在一起選；其他種類一張一列
  const sets = useMemo(() => {
    if (group !== 'inFile') return vouchers.map(v => [v]);
    const byNumber = new Map<string, JournalVoucher[]>();
    vouchers.forEach(v => {
      const key = `${v.date}|${v.voucherNo}`;
      byNumber.set(key, [...(byNumber.get(key) ?? []), v]);
    });
    return Array.from(byNumber.values());
  }, [group, vouchers]);
  const page = useLocalPage(sets, PAGE_SIZE);
  const disabled = waitingFor !== null || pendingKey !== null || bulkRunning || issues.loading;

  const run = async (key: string, action: () => Promise<string | null>) => {
    setPendingKey(key);
    setFailures({});
    const message = await action();
    setPendingKey(null);
    if (message) setFailures({ [key]: group === 'inFile' && message.includes('沒有重複') ? MERGED_VOUCHER_MESSAGE : message });
  };

  const keepOne = async (keep: JournalVoucher, set: JournalVoucher[]) => {
    setPendingKey(keep.voucherKey);
    setFailures({});
    const failed = await resolveDuplicates(
      set.filter(v => v !== keep).map(v => v.voucherKey),
      'skip',
    );
    setPendingKey(null);
    setFailures(failed);
  };

  const runBulk = async ({ resolution }: BulkAction) => {
    setFailures({});
    setBulkRunning(true);
    const failed = await resolveDuplicates(vouchers.map(v => v.voucherKey), resolution);
    setBulkRunning(false);
    setFailures(failed);
  };

  return (
    <section className='flex flex-col gap-3 border-t border-neutral-blue-gray/20 pt-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <h3 className='text-sm font-semibold text-neutral-dark'>{GROUP_TEXT[group].title}</h3>
        <Badge tone={waitingFor ? 'neutral' : 'error'}>{vouchers.length.toLocaleString()} 張</Badge>
        {waitingFor && (
          <span className='flex items-center gap-1 text-[13px] text-neutral-mid'>
            <Lock size={14} aria-hidden='true' />
            請先處理完「{waitingFor}」
          </span>
        )}
      </div>
      <p className='text-[13px] leading-relaxed text-neutral-mid'>{GROUP_TEXT[group].description}</p>
      {vouchers.length > 1 && BULK_ACTIONS[group].length > 0 && (
        <div className='flex flex-wrap items-center gap-2'>
          {BULK_ACTIONS[group].map(action => (
            <Button key={action.resolution} variant='ghost' size='sm' disabled={disabled} onClick={() => setConfirming(action)}>
              {action.label}
            </Button>
          ))}
          {bulkRunning && (
            <span role='status' className='text-[13px] text-neutral-dark'>
              處理中…
            </span>
          )}
        </div>
      )}
      {failedCount > 1 && (
        <p role='alert' className='text-[13px] font-semibold text-semantic-error'>
          有 {failedCount.toLocaleString()} 張沒有處理成功，原因列在各張傳票下方。
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          open
          onClose={() => setConfirming(null)}
          onConfirm={() => void runBulk(confirming)}
          title={`${confirming.label}（${vouchers.length.toLocaleString()} 張）`}
          message={confirming.message(vouchers.length.toLocaleString())}
          confirmLabel={confirming.label}
        />
      )}

      <ul className='flex flex-col gap-3'>
        {page.items.map(set => {
          const voucher = set[0];
          const key = voucher.voucherKey;
          if (set.length > 1) {
            return (
              <SameNumberPicker
                key={key}
                vouchers={set}
                disabled={disabled}
                frozen={frozen}
                failures={failures}
                onKeep={keep => void keepOne(keep, set)}
                onEdit={v => openDialog({ type: 'edit', voucher: v })}
              />
            );
          }
          return (
            <li key={key} className='flex flex-col gap-3 rounded-md bg-surface-off-white p-3'>
              <div className='flex flex-col gap-3 nav:flex-row nav:items-center nav:justify-between'>
                <div className='min-w-0'>
                  <p className='flex flex-wrap items-baseline gap-x-3 text-sm text-neutral-dark'>
                    <strong className='font-mono'>{voucher.voucherNo || '（無號碼）'}</strong>
                    <span className='text-[13px] text-neutral-mid'>{voucher.date ? formatYyyymmddRoc(voucher.date) : '—'}</span>
                    <span className='tabular-nums'>{fmtCurrency(voucher.debitTotal)}</span>
                  </p>
                  <p className='truncate text-[13px] text-neutral-mid'>{voucher.lines[0]?.summary}</p>
                </div>
                <div className='flex shrink-0 flex-wrap gap-2'>
                  {group === 'inFile' && (
                    <Button variant='outline' size='sm' disabled={disabled || frozen} onClick={() => openDialog({ type: 'edit', voucher })}>
                      改號碼或明細
                    </Button>
                  )}
                  {group === 'inLedger' && (
                    <>
                      <Button variant='outline' size='sm' disabled={disabled || frozen} onClick={() => openDialog({ type: 'edit', voucher })}>
                        改號碼
                      </Button>
                      <Button variant='outline' size='sm' disabled={disabled || voucher.importedEntriesTruncated} onClick={() => openDialog({ type: 'overwrite', voucher })}>
                        覆寫原本那張
                      </Button>
                    </>
                  )}
                  {group === 'similar' && (
                    <Button variant='outline' size='sm' disabled={disabled} onClick={() => run(key, () => acknowledgeSimilar(key, true))}>
                      不是重複，要匯入
                    </Button>
                  )}
                  <Button variant='ghost' size='sm' disabled={disabled} onClick={() => run(key, () => setDuplicateAction(key, 'skip'))}>
                    不匯入這張
                  </Button>
                </div>
              </div>

              {group === 'inLedger' && <ImportedEntryList entries={voucher.importedEntries} truncated={voucher.importedEntriesTruncated} />}
              {group === 'similar' && (
                <ul className='flex flex-col gap-1.5 border-l-[3px] border-brand-tan pl-3 text-[13px] text-neutral-dark'>
                  {voucher.similarEntries?.map(entry => (
                    <li key={entry.ledgerEntryUuid} className='flex flex-wrap items-center gap-x-3'>
                      <span>帳簿交易 {entry.orderCode}</span>
                      {entry.sourceVoucherNo && <span>傳票 {entry.sourceVoucherNo}</span>}
                      <span className='text-neutral-mid'>{formatYyyymmddRoc(entry.transactionDate)}</span>
                      <span className='tabular-nums'>{fmtCurrency(entry.amount)}</span>
                      <button type='button' onClick={() => openDialog({ type: 'compare', voucher, entry })} className='min-h-9 font-semibold text-brand-blue hover:underline'>
                        對照明細
                      </button>
                    </li>
                  ))}
                  {voucher.similarVouchers?.map(peer => (
                    <li key={peer.voucherKey} className='flex flex-wrap gap-x-3'>
                      <span>檔案第 {peer.rowNo} 列，沒有傳票號碼</span>
                      <span className='text-neutral-mid'>{formatYyyymmddRoc(peer.date)}</span>
                      <span className='tabular-nums'>{fmtCurrency(peer.debitTotal)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {failures[key] && (
                <p role='alert' className='text-[13px] font-semibold text-semantic-error'>
                  {failures[key]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {page.totalPages > 1 && <Pagination page={page.page} totalPages={page.totalPages} onPageChange={page.setPage} />}
    </section>
  );
}

/** 檢查結果：重複傳票。依「檔案內重複 → 帳簿已有同號 → 疑似重複」的順序處理，前一類沒清完，後一類不能操作 */
export function DuplicateList({ controller, stepNumber }: { controller: JournalImportController; stepNumber: number }) {
  const { batch, issues, fixVoucher, setDuplicateAction } = controller;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { duplicates, duplicateCount } = issues;
  const active = DUPLICATE_GROUPS.find(group => duplicates[group].length > 0);

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={stepNumber} />
        <h2 className='text-base font-semibold text-neutral-dark'>{duplicateCount > 0 ? `${duplicateCount.toLocaleString()} 張傳票重複，需要您決定` : '重複的傳票都已處理'}</h2>
      </div>
      {duplicateCount > 0 ? (
        <p className='text-sm leading-relaxed text-neutral-dark'>請由上往下處理。選好的結果可以在下一步「{controller.confirmStageLabel}」撤回。</p>
      ) : (
        <p className='flex items-center gap-2 text-sm font-semibold text-semantic-success'>
          <CircleCheck size={16} aria-hidden='true' />
          可在下一步「{controller.confirmStageLabel}」查看或撤回您的選擇
        </p>
      )}

      {DUPLICATE_GROUPS.map(
        group =>
          duplicates[group].length > 0 && (
            <DuplicateGroupList
              key={group}
              group={group}
              vouchers={duplicates[group]}
              waitingFor={active && active !== group ? GROUP_TEXT[active].title : null}
              controller={controller}
              openDialog={setDialog}
            />
          ),
      )}

      {dialog?.type === 'edit' && (
        <VoucherFixModal
          title={`修改傳票 ${dialog.voucher.voucherNo}`}
          voucher={dialog.voucher}
          baseDate={batch?.openingDate ?? ''}
          openDate={batch?.establishDate ?? ''}
          onClose={() => setDialog(null)}
          onSave={async body => {
            const message = await fixVoucher(dialog.voucher.voucherKey, body);
            if (message === null) setDialog(null);
            return message;
          }}
        />
      )}
      {dialog?.type === 'overwrite' && (
        <OverwriteDialog
          voucher={dialog.voucher}
          locked={batch?.frozen ?? false}
          onClose={() => setDialog(null)}
          onFix={body => fixVoucher(dialog.voucher.voucherKey, body)}
          onOverwrite={() => setDuplicateAction(dialog.voucher.voucherKey, 'overwrite')}
        />
      )}
      {dialog?.type === 'compare' && <CompareDialog voucher={dialog.voucher} entry={dialog.entry} onClose={() => setDialog(null)} />}
    </SectionCard>
  );
}
