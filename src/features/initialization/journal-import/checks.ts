import type { BankAccountRecord } from '@/features/settings/data';

/** 銀行名稱常見的尾綴，比對時去掉，「國泰世華商業銀行」與「國泰世華」才對得上 */
const BANK_NAME_SUFFIX = /(商業銀行|銀行|股份有限公司)$/;

function normalizeBankName(name: string): string {
  return name.trim().replace(BANK_NAME_SUFFIX, '');
}

/**
 * 依原檔銀行存款科目名稱，找出開帳時建立的銀行帳戶。
 * 比對順序：帳戶暱稱出現在科目名稱裡 → 帳號末四碼出現在科目名稱裡 → 銀行名稱出現在科目名稱裡（只有唯一一個帳戶符合才採用，
 * 同一家銀行開了多個帳戶時無法判斷，交給使用者選）。找不到回傳 null。
 */
export function matchBankAccount(subjectName: string, accounts: BankAccountRecord[]): BankAccountRecord | null {
  const active = accounts.filter(a => a.isActive);
  const byNickname = active.find(a => a.nickname && subjectName.includes(a.nickname));
  if (byNickname) return byNickname;
  const byLast4 = active.find(a => a.accountNumber.length >= 4 && subjectName.includes(a.accountNumber.slice(-4)));
  if (byLast4) return byLast4;
  const byBank = active.filter(a => {
    const bank = normalizeBankName(a.bankName);
    return bank !== '' && subjectName.includes(bank);
  });
  return byBank.length === 1 ? byBank[0] : null;
}

/** 傳票日期（YYYY-MM-DD）涵蓋的民國年，小到大 */
export function rocYearsOf(dates: string[]): number[] {
  const years = new Set<number>();
  dates.forEach(date => {
    const year = Number(date.slice(0, 4));
    if (year) years.add(year - 1911);
  });
  return [...years].sort((a, b) => a - b);
}
