'use client';

import SectionCard from '@/components/ui/SectionCard';
import { BANK_DEPOSIT_KEY } from '../../reports/balanceSheetLayout';
import { useInitialization } from '../../state/InitializationContext';
import { fmtCurrency } from '@/lib/utils';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { JournalImportController } from '../useJournalImport';
import type { BankAccountRecord } from '@/features/settings/data';
import { BankMapping } from './BankMapping';
import { IssueList } from './IssueList';
import { SubjectQuestions } from './SubjectQuestions';

interface HealthCardProps {
  /** true 通過、false 有問題、null 尚無結果（等後端串接） */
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

/** 步驟二：整體檢查 + 需要使用者處理的兩件事（有問題的傳票、待確認的科目） */
interface ReviewStepProps {
  controller: JournalImportController;
  bankAccounts: BankAccountRecord[];
  onAddBankAccount: () => void;
}

export function ReviewStep({ controller, bankAccounts, onAddBankAccount }: ReviewStepProps) {
  const { state } = useInitialization();
  const { inPeriodCount, issues, unresolvedIssues, parsed, pendingQuestions } = controller;
  const bankDeposit = Number(state.reports.CIT_BALANCE_SHEET?.fields[BANK_DEPOSIT_KEY]?.value) || 0;
  const questionCount = parsed?.questions.length ?? 0;

  return (
    <>
      <SectionCard title='整體檢查'>
        <div className='flex flex-col gap-3 nav:flex-row'>
          <HealthCard
            ok={unresolvedIssues.length === 0}
            title='借貸平衡'
            line={`${(inPeriodCount - issues.length).toLocaleString()} 張平衡　${issues.length.toLocaleString()} 張有問題`}
            note={issues.length > 0 ? '有問題的傳票需處理，見下方①' : '每張傳票的借方與貸方合計相等'}
          />
          {/* TODO: 與開帳餘額核對的結果正式版由後端回傳；目前沒有匯入 API，這裡只顯示資產負債表的銀行存款作為核對基準 */}
          <HealthCard
            ok={null}
            title='與開帳餘額核對'
            line={bankDeposit !== 0 ? `銀行存款　${fmtCurrency(bankDeposit)}` : '資產負債表沒有銀行存款可核對'}
            note={bankDeposit !== 0 ? '匯入後的銀行存款餘額，將與資產負債表比對（後端串接後顯示結果）' : '請自行確認匯入的銀行存款是否正確'}
          />
          <HealthCard
            ok={pendingQuestions.length === 0}
            title='科目對應'
            line={`${parsed?.autoMappedSubjectCount ?? 0} 個已對應　${pendingQuestions.length} 個待確認`}
            note={questionCount > 0 ? '待確認的科目見下方②' : '所有科目都已自動對應'}
          />
        </div>
      </SectionCard>
      <IssueList controller={controller} />
      <SubjectQuestions controller={controller} />
      <BankMapping controller={controller} bankAccounts={bankAccounts} onAddBankAccount={onAddBankAccount} />
    </>
  );
}
