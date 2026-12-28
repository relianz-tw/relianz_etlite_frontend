'use client';

import { getFriendlyErrorMessage } from '@/lib/errors';
import { useEffect, useRef, useState } from 'react';

interface PageResult<T> {
  total: number;
  items: T[];
}

/** 搜尋輸入停下來多久才送後端 */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * 後端分頁＋搜尋的清單：搜尋條件改變回第 1 頁，清空搜尋則回到搜尋前那一頁；refreshKey 改變（補正、選科目後）就重新取目前這一頁。
 * 重新載入期間保留舊資料，避免畫面閃空白。fetchPage 由呼叫端定義，每次都以最新的為準。
 */
export function useServerPage<T>(
  enabled: boolean,
  pageSize: number,
  refreshKey: unknown,
  fetchPage: (params: { page: number; pageSize: number; q: string }) => Promise<PageResult<T>>,
) {
  const [query, setQueryState] = useState('');
  // 搜尋字和頁碼要一起換：分開換的話，會用舊搜尋字的筆數去檢查新頁碼，把要回去的頁碼擠掉
  const [{ page, q: appliedQuery }, setRequest] = useState({ page: 1, q: '' });
  const setPage = (next: number) => setRequest(prev => ({ ...prev, page: next }));
  /** 開始搜尋前停在哪一頁 */
  const pageBeforeSearch = useRef(1);
  const [data, setData] = useState<PageResult<T>>({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  useEffect(() => {
    const next = query.trim();
    if (next === appliedQuery) return;
    const timer = window.setTimeout(() => {
      if (!appliedQuery) pageBeforeSearch.current = page;
      setRequest({ q: next, page: next ? 1 : pageBeforeSearch.current });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, appliedQuery, page]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);
    fetchRef
      .current({ page, pageSize, q: appliedQuery })
      .then(result => {
        if (cancelled) return;
        setData(result);
        setError('');
        // 刪到最後一頁沒資料時退回上一頁
        const lastPage = Math.max(1, Math.ceil(result.total / pageSize));
        if (page > lastPage) setPage(lastPage);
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
  }, [enabled, page, pageSize, appliedQuery, refreshKey]);

  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  return {
    query,
    setQuery: setQueryState,
    page,
    setPage,
    totalPages,
    total: data.total,
    items: data.items,
    loading,
    error,
    rangeStart: data.total === 0 ? 0 : (page - 1) * pageSize + 1,
    rangeEnd: Math.min(page * pageSize, data.total),
  };
}
