'use client';

import { listVouchers, type JournalVoucher, type VoucherQuery } from '@/api/journalImport';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { useEffect, useMemo, useState } from 'react';
import { duplicateGroupOf, isResolvedOverwrite, type DuplicateGroup } from './checks';

/** 逐頁讀完整份清單時每頁的張數（傳票清單後端上限 100，和科目清單的 200 不同） */
const FETCH_PAGE_SIZE = 100;

/** 逐頁讀完整份傳票清單 */
export async function fetchAllVouchers(batchId: string, filter: VoucherQuery['filter'], isCancelled: () => boolean = () => false): Promise<JournalVoucher[]> {
  const items: JournalVoucher[] = [];
  for (let page = 1; !isCancelled(); page += 1) {
    const result = await listVouchers(batchId, { filter, page, pageSize: FETCH_PAGE_SIZE });
    items.push(...result.items);
    if (result.items.length === 0 || page * FETCH_PAGE_SIZE >= result.total) break;
  }
  return items;
}

/**
 * 所有待處理的傳票，分成三類重複與其他問題。
 * 要整份讀完才能分類：後端清單不能依重複種類篩選，而「前一類沒清完，後一類不能操作」需要知道全部。
 * 重新載入期間保留舊資料，避免畫面閃空白；loaded 為 false 時還不能判斷是否處理完。
 */
export function useIssueVouchers(batchId: string | null, refreshKey: unknown) {
  const [data, setData] = useState<{ batchId: string; items: JournalVoucher[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!batchId) return;
    let cancelled = false;
    setLoading(true);
    fetchAllVouchers(batchId, 'issues', () => cancelled)
      .then(items => {
        if (cancelled) return;
        setData({ batchId, items });
        setError('');
      })
      .catch(e => {
        if (!cancelled) setError(getFriendlyErrorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, refreshKey]);

  const current = data && data.batchId === batchId ? data : null;
  const groups = useMemo(() => {
    const duplicates: Record<DuplicateGroup, JournalVoucher[]> = { inFile: [], inLedger: [], similar: [] };
    const toFix: JournalVoucher[] = [];
    current?.items.forEach(voucher => {
      // 匯到一半中斷時，已經寫入帳簿的不能再改
      if (voucher.posted) return;
      const group = duplicateGroupOf(voucher);
      if (group) duplicates[group].push(voucher);
      else if (!isResolvedOverwrite(voucher)) toFix.push(voucher);
    });
    return { duplicates, toFix, duplicateCount: duplicates.inFile.length + duplicates.inLedger.length + duplicates.similar.length };
  }, [current]);

  return { ...groups, loaded: current !== null && !error, loading, error };
}
