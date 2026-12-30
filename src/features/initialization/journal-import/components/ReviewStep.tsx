'use client';

import SectionCard from '@/components/ui/SectionCard';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { rocYearsOf } from '../checks';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { useRef } from 'react';
import type { JournalSummary } from '@/api/journalImport';
import type { JournalImportController } from '../useJournalImport';
import { DuplicateList } from './DuplicateList';
import { IssueList } from './IssueList';
import { SubjectMapping } from './SubjectMapping';

interface HealthCardProps {
  /** true 通過、false 有問題、null 尚無結果（例如還沒匯入，無法比對） */
  ok: boolean | null;
  title: string;
  line: string;
  note: string;
}

function HealthCard({ ok, title, line, note }: HealthCardProps) {
  const Icon = ok === null ? Info : ok ? CircleCheck : TriangleAlert;
  const iconColor = ok === null ? 'text-neutral-mid' : ok ? 'text-semantic-success' : 'text-semantic-warm-dark';
  return (
    <div className='flex flex-1 flex-col gap-1.5 rounded-lg border border-neutral-blue-gray/30 bg-white p-4'>
      <div className='flex items-center gap-2'>
        <Icon size={18} className={iconColor} />
        <strong className='text-sm text-neutral-dark'>{title}</strong>
      </div>
      <span className='text-sm text-neutral-dark'>{line}</span>
      <span className='text-xs leading-relaxed text-neutral-mid'>{note}</span>
    </div>
  );
}

/** 與開帳餘額核對的整體結果：有任何一項不通過就是 false；全部通過才是 true；沒有可比對的資料是 null（不誤報通過） */
function reconciliationOk(summary: JournalSummary): boolean | null {
  const { accounts, bankDeposits } = summary.reconciliation;
  const results = [...accounts.map(a => a.passed), bankDeposits.passed];
  if (results.includes(false)) return false;
  if (results.length === 0 || results.includes(null)) return null;
  return true;
}

/** 步驟二：整體檢查 + 需要使用者處理的三件事（重複的傳票、有問題的傳票、科目對應） */
interface ReviewStepProps {
  controller: JournalImportController;
  onAddBankAccount: () => void;
  addBankAccountHint: string;
}

export function ReviewStep({ controller, onAddBankAccount, addBankAccountHint }: ReviewStepProps) {
  const { summary, issues, batch } = controller;
  // 出現過的區塊處理完仍保留（顯示已處理完、可清除修改），不會做到一半突然消失
  const hadDuplicates = useRef(false);
  const hadIssues = useRef(false);
  if (issues.duplicateCount > 0) hadDuplicates.current = true;
  if (issues.toFix.length > 0) hadIssues.current = true;
  if (!summary) return null;
  const { balance, period, subjects, reconciliation } = summary;
  const issueStep = hadDuplicates.current ? 2 : 1;
  const subjectStep = issueStep + (hadIssues.current ? 1 : 0);
  const duplicateInvoices = issues.toFix.filter(v => v.issues.includes('DUPLICATE_INVOICE')).length;
  const reconOk = reconciliationOk(summary);
  const failedAccounts = reconciliation.accounts.filter(a => a.passed === false);
  const fileYears = rocYearsOf(period.years);
  // 沒有任何傳票會匯入時不必對應科目；補正日期後有可匯入的傳票，就會再出現
  const needsSubjects = period.importable > 0;

  if (batch?.frozen) {
    return (
      <>
        <div className='rounded-md bg-surface-cream p-4'>
          <p className='text-sm font-bold text-neutral-dark'>已有一部分傳票匯入帳簿</p>
          <p className='mt-1.5 text-[13px] leading-relaxed text-neutral-mid'>還沒匯入的傳票如果重複，請在這裡決定，再{controller.deferred ? '回到「確認」步驟按「確認開帳」' : '到下一步按「確認匯入」'}接續。已經匯入的不會重複寫入，也不能再改。</p>
        </div>
        <DuplicateList controller={controller} stepNumber={1} />
      </>
    );
  }

  return (
    <>
      <SectionCard title='整體檢查'>
        <div className='flex flex-col gap-3 nav:flex-row'>
          <HealthCard
            ok={balance.unbalanced === 0}
            title='借貸平衡'
            line={`${balance.balanced.toLocaleString()} 張平衡　${balance.unbalanced.toLocaleString()} 張不平衡`}
            note={balance.unbalanced > 0 ? `不平衡的傳票需處理，差額合計 ${fmtCurrency(balance.difference)}，見下方「需要補資料」` : '每張傳票的借方與貸方合計相等'}
          />
          <HealthCard
            ok={reconOk}
            title='與開帳餘額核對'
            line={`預期銀行存款　${fmtCurrency(reconciliation.bankDeposits.expected)}`}
            note={
              failedAccounts.length > 0
                ? `${failedAccounts.map(a => `${a.accountName}差 ${fmtCurrency(a.difference ?? 0)}`).join('、')}，請確認匯入內容是否正確（僅提醒，不影響匯入）`
                : reconOk === null
                  ? '匯入後，銀行存款餘額會與銀行帳戶、資產負債表比對'
                  : '銀行存款餘額與銀行帳戶、資產負債表一致'
            }
          />
          <HealthCard
            ok={needsSubjects ? subjects.unmapped === 0 : null}
            title='科目對應'
            line={needsSubjects ? `${subjects.mapped.toLocaleString()} 個已對應　${subjects.unmapped.toLocaleString()} 個待處理` : '不需對應'}
            note={!needsSubjects ? '沒有傳票會匯入' : subjects.unmapped > 0 ? '未對應的科目見下方「會計科目」' : '所有科目都已對應系統科目'}
          />
        </div>
      </SectionCard>

      {!period.includesOpeningYear && fileYears.length > 0 && (
        <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span className='text-[13px] leading-relaxed'>檔案年度為民國 {fileYears.join('、')} 年，不包含開帳年度，請確認是否上傳正確的檔案。</span>
        </div>
      )}

      {duplicateInvoices > 0 && (
        <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span className='text-[13px] leading-relaxed'>有 {duplicateInvoices.toLocaleString()} 張傳票的發票已存在於系統，需在下方補資料處理後才能匯入。</span>
        </div>
      )}

      <div className='rounded-md bg-surface-cream p-4'>
        <p className='text-sm font-bold text-neutral-dark'>僅匯入開帳基準日之後的資料</p>
        <p className='mt-1.5 text-[13px] leading-relaxed text-neutral-mid'>
          您的開帳基準日為 <strong className='text-neutral-dark'>民國 {formatYyyymmddRoc(period.openingDate)}</strong>。基準日以前的交易已包含在期初餘額中，重複匯入會造成重複計算，因此僅匯入基準日之後的{' '}
          <strong className='text-neutral-dark'>{period.importable.toLocaleString()} 張</strong>傳票
          {period.beforeOpening > 0 && `，基準日以前的 ${period.beforeOpening.toLocaleString()} 張不會匯入`}。
        </p>
      </div>

      {issues.error && (
        <p role='alert' className='rounded-md border border-semantic-error/40 bg-semantic-error/10 p-3 text-[13px] text-semantic-error'>
          讀取待處理的傳票失敗：{issues.error}。請重新整理頁面再試。
        </p>
      )}
      {hadDuplicates.current && <DuplicateList controller={controller} stepNumber={1} />}
      {hadIssues.current && <IssueList controller={controller} stepNumber={issueStep} />}
      {needsSubjects && <SubjectMapping controller={controller} stepNumber={subjectStep} onAddBankAccount={onAddBankAccount} addBankAccountHint={addBankAccountHint} />}
    </>
  );
}
