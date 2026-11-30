'use client';

import { lookupPostal, type PostalLookupResult } from '@/api/postal';
import { useEffect, useRef, useState } from 'react';

/**
 * 查地址的郵遞區號：enabled 且地址非空時 debounce 300ms 查一次。
 * 結果連同「屬於哪個地址字串」一起存，地址一改就回到 loading，呼叫端不會拿舊結果去比對；
 * queryIdRef 另外擋掉慢回來的舊查詢（同 LaborFormView 姓名自動完成的機制）。
 * 查詢失敗一律當作查不到（result 為 null）：郵遞區號只用於提醒與自動帶入，不該打斷使用者。
 */
export function useAddressPostal(address: string, enabled = true): { result: PostalLookupResult | null; loading: boolean } {
  const text = address.trim();
  const willQuery = enabled && text !== '';
  const [settled, setSettled] = useState<{ text: string; result: PostalLookupResult | null } | null>(null);
  const queryIdRef = useRef(0);

  useEffect(() => {
    if (!willQuery) return;
    const id = ++queryIdRef.current;
    const timer = setTimeout(() => {
      lookupPostal(text)
        .then(result => {
          if (queryIdRef.current === id) setSettled({ text, result });
        })
        .catch(() => {
          if (queryIdRef.current === id) setSettled({ text, result: null });
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [text, willQuery]);

  const matched = willQuery && settled !== null && settled.text === text ? settled : null;
  return { result: matched?.result ?? null, loading: willQuery && matched === null };
}
