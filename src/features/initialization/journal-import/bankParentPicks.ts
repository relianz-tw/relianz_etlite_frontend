import { listBankAccounts } from '@/api/bankAccounts';
import type { SubjectChildDto } from '@/api/types';
import { useEffect, useState } from 'react';

/**
 * 銀行連動科目選「母科目」：後端只收子科目，所以送出時改帶預設帳戶的子科目，畫面仍顯示母科目。
 * 後端不知道使用者選的是母科目，因此記在瀏覽器；記錄遺失或和後端不一致時，畫面就照實顯示子科目。
 */

/** 選母科目時實際要用的子科目：預設付款戶頭 → 預設收款戶頭 → 唯一的啟用帳戶；都沒有就請使用者自己選 */
export async function findDefaultBankChild(parentName: string, children: SubjectChildDto[]): Promise<SubjectChildDto> {
  const accounts = (await listBankAccounts()).filter(a => a.isActive);
  if (accounts.length === 0) throw new Error('還沒有啟用中的銀行帳戶，請先新增銀行帳戶');
  const account = accounts.find(a => a.isDefaultPaymentAccount) ?? accounts.find(a => a.isDefaultReceivingAccount) ?? (accounts.length === 1 ? accounts[0] : undefined);
  if (!account) throw new Error(`還沒有設定預設銀行帳戶，請改選「${parentName}」底下的銀行帳戶`);
  const child = children.find(c => c.bankAccountUuid === account.bankAccountUuid);
  if (!child) throw new Error(`「${parentName}」底下找不到預設帳戶「${account.accountName}」的子科目，請改選其他銀行帳戶`);
  return child;
}

interface ParentPick {
  /** 實際送出的子科目，用來核對後端目前存的是不是同一個 */
  childUuid: string;
  subjectCode: string;
  name: string;
}

const STORAGE_KEY = 'easytax-journal-import-bank-parents';

function load(batchId: string): Record<string, ParentPick> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    return saved?.batchId === batchId ? saved.picks ?? {} : {};
  } catch {
    return {};
  }
}

/** 記住這個批次裡哪些檔案科目選的是銀行母科目（只留最近一個批次） */
export function useBankParentPicks(batchId: string | undefined) {
  const [picks, setPicks] = useState<Record<string, ParentPick>>({});
  useEffect(() => setPicks(batchId ? load(batchId) : {}), [batchId]);

  /** pick 傳 null 代表改選了別的科目，清掉記錄 */
  const remember = (fileCode: string, pick: ParentPick | null) => {
    if (!batchId) return;
    const next = { ...load(batchId) };
    if (pick) next[fileCode] = pick;
    else delete next[fileCode];
    setPicks(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ batchId, picks: next }));
    } catch {
      // 瀏覽器不允許儲存時，重新整理後改顯示子科目，不影響匯入
    }
  };

  return { picks, remember };
}
