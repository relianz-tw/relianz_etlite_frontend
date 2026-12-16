'use client';

import { useMemo, useState } from 'react';

/** 清單的關鍵字搜尋＋分頁：搜尋條件改變時回到第 1 頁。筆數多時正式版改由後端搜尋與分頁，這裡只管畫面狀態 */
export function usePagedSearch<T>(items: T[], matches: (item: T, query: string) => boolean, pageSize: number) {
  const [query, setQueryState] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter(item => matches(item, q)) : items;
    // matches 由呼叫端定義成穩定函式，不放進 deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  return {
    query,
    setQuery: (value: string) => {
      setQueryState(value);
      setPage(1);
    },
    page: safePage,
    setPage,
    totalPages,
    total: filtered.length,
    pageItems: filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    rangeStart: filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1,
    rangeEnd: Math.min(safePage * pageSize, filtered.length),
  };
}
