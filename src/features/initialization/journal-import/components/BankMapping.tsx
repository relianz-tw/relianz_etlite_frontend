'use client';

import Button from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import Select from '@/components/ui/Select';
import StepNumber from '@/components/ui/StepNumber';
import type { BankAccountRecord } from '@/features/settings/data';
import type { JournalImportController } from '../useJournalImport';

interface BankMappingProps {
  controller: JournalImportController;
  bankAccounts: BankAccountRecord[];
  /** 回到銀行帳戶步驟新增帳戶（日記帳匯入緊接在銀行帳戶之後，上一步即是） */
  onAddBankAccount: () => void;
}

/** 檢查結果③：原檔的銀行存款科目要歸到上一步建立的哪個銀行帳戶（自動比對得出的先帶入，比不到的請使用者選） */
export function BankMapping({ controller, bankAccounts, onAddBankAccount }: BankMappingProps) {
  const { bankRows, unmappedBankCount, chooseBankAccount } = controller;
  if (bankRows.length === 0) return null;
  const activeAccounts = bankAccounts.filter(a => a.isActive);

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={3} />
        <h2 className='text-base font-semibold text-neutral-dark'>{bankRows.length} 個銀行存款科目要對應銀行帳戶</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        檔案裡的銀行存款依帳戶分開記，請確認各科目對應到您前一步設定的哪個銀行帳戶。匯入後，這些傳票會成為該帳戶的銀行交易。
        {unmappedBankCount > 0 && <strong className='text-semantic-warm-dark'>尚有 {unmappedBankCount} 個沒有對應。</strong>}
      </p>
      {activeAccounts.length === 0 ? (
        <p className='text-sm font-semibold text-semantic-error'>目前沒有啟用中的銀行帳戶，請按「上一頁」回到銀行帳戶步驟新增。</p>
      ) : (
        bankRows.map(({ subject, account, auto }) => (
          <div key={subject.code} className='grid grid-cols-1 gap-2 rounded-md bg-surface-off-white p-3 nav:grid-cols-[1fr_1fr] nav:items-center nav:gap-4'>
            <div className='flex flex-col gap-0.5'>
              <span className='text-sm font-semibold text-neutral-dark'>{subject.name}</span>
              <span className='font-mono text-xs text-neutral-mid'>{subject.code}</span>
            </div>
            <Select widthClassName='w-full' value={account?.id ?? ''} onValueChange={value => chooseBankAccount(subject.code, value)} aiFilled={auto}>
              <option value='' disabled>
                請選擇銀行帳戶
              </option>
              {activeAccounts.map(a => (
                <option key={a.id} value={a.id}>
                  {a.nickname}（{a.bankName} {a.accountNumber}）
                </option>
              ))}
            </Select>
          </div>
        ))
      )}
      <div className='flex flex-wrap items-center gap-2'>
        <Button variant='ghost' size='sm' onClick={onAddBankAccount}>
          找不到帳戶？新增銀行帳戶
        </Button>
        <span className='text-xs text-neutral-mid'>會回到上一步，新增後按「下一步」回來，目前的進度都會保留。</span>
      </div>
    </SectionCard>
  );
}
