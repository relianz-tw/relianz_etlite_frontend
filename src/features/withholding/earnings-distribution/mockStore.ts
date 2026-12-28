'use client';

import { contentKey } from './calc';
import { MOCK_COMPANY, createEmptyRecord } from './mockData';
import type { CompanyInfo, DistributionRecord, Signature } from './types';
import { useCallback, useEffect, useState } from 'react';

/**
 * 盈餘分配尚無後端 API，暫以 localStorage 模擬「伺服器端狀態」，
 * 讓精靈頁與董事簽署頁（不同路由）看到同一份資料。
 * 日後接 API 時，只需把本檔的 load／save／sign 換成 API 呼叫，頁面元件不用動。
 */
const STORAGE_KEY = 'mock:earnings-distribution:v1';

function load(): DistributionRecord {
  if (typeof window === 'undefined') return createEmptyRecord();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DistributionRecord) : createEmptyRecord();
  } catch {
    return createEmptyRecord();
  }
}

function persist(record: DistributionRecord) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
}

export interface UseEarningsDistribution {
  company: CompanyInfo;
  record: DistributionRecord;
  /** 資料尚在讀取（避免 SSR 與 client 內容不一致） */
  ready: boolean;
  /** 更新分配內容；內容有變且已有簽名時，簽名全部作廢 */
  update: (next: (prev: DistributionRecord) => DistributionRecord) => void;
  /** 董事簽署（簽署頁使用） */
  sign: (directorId: string, signature: Signature) => void;
  /** 示範用：清除全部資料重來 */
  reset: () => void;
}

export function useEarningsDistribution(): UseEarningsDistribution {
  const [record, setRecord] = useState<DistributionRecord>(createEmptyRecord);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setRecord(load());
    setReady(true);
  }, []);

  const update = useCallback((next: (prev: DistributionRecord) => DistributionRecord) => {
    setRecord(prev => {
      let updated = next(prev);
      // 議事錄是依分配內容產生的，內容一改，已簽的名就不再對應，全部作廢
      if (Object.keys(updated.signatures).length > 0 && contentKey(updated) !== contentKey(prev)) {
        updated = { ...updated, signatures: {}, signaturesVoided: true };
      }
      persist(updated);
      return updated;
    });
  }, []);

  const sign = useCallback((directorId: string, signature: Signature) => {
    setRecord(() => {
      // 簽署頁在另一個路由，需重新讀最新資料再寫入
      const latest = load();
      const updated: DistributionRecord = { ...latest, signatures: { ...latest.signatures, [directorId]: signature }, signaturesVoided: false };
      persist(updated);
      return updated;
    });
  }, []);

  const reset = useCallback(() => {
    const fresh = createEmptyRecord();
    persist(fresh);
    setRecord(fresh);
  }, []);

  return { company: MOCK_COMPANY, record, ready, update, sign, reset };
}
