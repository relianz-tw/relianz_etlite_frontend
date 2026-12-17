import { BANK_CODES } from './mockData';
import type { AnalyzedVoucher, ImportVoucher, VoucherKind } from './types';

/**
 * 逐張傳票判斷分類與問題。openDate 是公司設立日（YYYY-MM-DD，沒填就不檢查）。
 * TODO: 這些判斷（借貸平衡、缺日期、銷項／進項分類）正式版以後端回傳為準；
 * 目前後端沒有匯入 API，先在前端對假資料算，只作畫面開發用，不是正式的合計規則。
 */
export function analyzeVoucher(voucher: ImportVoucher, openDate = ''): Omit<AnalyzedVoucher, 'id'> {
  const debitTotal = voucher.lines.filter(l => l.side === 'debit').reduce((sum, l) => sum + l.amount, 0);
  const creditTotal = voucher.lines.filter(l => l.side === 'credit').reduce((sum, l) => sum + l.amount, 0);
  const codes = voucher.lines.map(l => l.subjectCode);
  const kind: VoucherKind = codes.some(c => BANK_CODES.has(c)) ? 'bank' : codes.includes('4100') ? 'sales' : codes.includes('1290') ? 'purchase' : 'other';
  const issue =
    debitTotal !== creditTotal
      ? ({ kind: 'unbalanced', diff: Math.abs(debitTotal - creditTotal) } as const)
      : voucher.date === ''
        ? ({ kind: 'missingDate' } as const)
        : openDate && voucher.date < openDate
          ? ({ kind: 'beforeOpen' } as const)
          : null;
  return { ...voucher, kind, debitTotal, creditTotal, issue };
}
