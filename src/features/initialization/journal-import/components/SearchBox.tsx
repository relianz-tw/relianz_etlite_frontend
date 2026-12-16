'use client';

import TextInput from '@/components/ui/TextInput';
import { Search } from 'lucide-react';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

/** 清單上方的關鍵字搜尋框（輸入框內左側放放大鏡圖示） */
export function SearchBox({ value, onChange, placeholder }: SearchBoxProps) {
  return (
    <div className='relative w-full'>
      <Search aria-hidden='true' size={16} className='pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-neutral-mid' />
      <TextInput value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className='pl-9' />
    </div>
  );
}
