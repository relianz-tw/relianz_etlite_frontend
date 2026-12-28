import { useState } from 'react';

/** 已整份載入的清單在畫面上分頁；項目變少時自動退回最後一頁 */
export function useLocalPage<T>(items: T[], pageSize: number) {
  const [requested, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, totalPages);
  const start = (page - 1) * pageSize;
  return {
    page,
    setPage,
    totalPages,
    items: items.slice(start, start + pageSize),
    rangeStart: items.length === 0 ? 0 : start + 1,
    rangeEnd: Math.min(start + pageSize, items.length),
  };
}
