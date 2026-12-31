'use client';

import { filterOfficialSubjects } from '@/api/subjects';
import type { OfficialSubjectDto, SubjectChildDto } from '@/api/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import type { SubjectOption } from '@/components/ui/SubjectPicker';
import { useChildSubjects } from '@/components/ui/useChildSubjects';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { useIsNavDesktop } from '@/lib/useNavBreakpoint';
import { ChevronDown, Search, SearchX, X, Zap } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { JournalSubjectGroup } from './JournalSubjectGroup';

/** 銀行存款的公版母科目代號 */
const BANK_DEPOSIT_PARENT_CODE = '0201112';

/** 只留下「銀行存款」母科目，與底下已綁銀行帳戶的子科目 */
const keepBankDeposit = (subjects: OfficialSubjectDto[]): OfficialSubjectDto[] =>
  subjects.filter(s => s.subjectCode === BANK_DEPOSIT_PARENT_CODE).map(s => ({ ...s, children: s.children?.filter(c => c.bankAccountUuid) }));

interface JournalSubjectPickerProps {
  value: SubjectOption | null;
  /** subject 是選中的母科目（選子科目時為它的母科目），含底下的子科目 */
  onChange: (value: SubjectOption, subject: OfficialSubjectDto) => void;
  /** 目前的值就是系統推薦的，標綠框 */
  suggested: boolean;
  /** 只列出「銀行存款」與底下的銀行帳戶 */
  bankDepositOnly: boolean;
  /** 子科目改名後通知呼叫端，讓已選用它的列重新讀取 */
  onChildrenChanged: () => void;
  /** 手機全螢幕頁的標題 */
  title: string;
}

/**
 * 日記帳匯入「科目對應」專用的科目選單：只有搜尋與完整科目表，打開時定位到目前選的科目。
 * 桌機為下拉面板，手機為全螢幕選擇頁。其他頁面用的是共用的 SubjectPicker，兩者互不影響。
 */
export function JournalSubjectPicker({ value, onChange, suggested, bankDepositOnly, onChildrenChanged, title }: JournalSubjectPickerProps) {
  const isDesktop = useIsNavDesktop();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [subjects, setSubjects] = useState<OfficialSubjectDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /** 手機第一次點選、等待確認的列（母科目代號或子科目 uuid） */
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const childManager = useChildSubjects({
    updateChildren: (parentId, update) => setSubjects(list => list.map(s => (s.id === parentId ? { ...s, children: update(s.children ?? []) } : s))),
    onCreated: (parent, child) => commitChild(parent, child),
    onChanged: onChildrenChanged,
  });

  // 每次打開都重新讀取：同一頁有多個選單，子科目可能剛在別列新增或改名
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    filterOfficialSubjects({ calculationType: 0 })
      .then(list => {
        if (!cancelled) setSubjects(bankDepositOnly ? keepBankDeposit(list) : list);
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
  }, [open, bankDepositOnly]);

  // 打開（或清掉搜尋）時捲到目前選的科目，上方留兩列讓人看得到前後文；搜尋時回到最上面
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || loading) return;
    const row = query ? null : list.querySelector<HTMLElement>('[data-selected="true"]');
    list.scrollTop = row ? list.scrollTop + row.getBoundingClientRect().top - list.getBoundingClientRect().top - row.offsetHeight * 2 : 0;
  }, [open, loading, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
    setArmedKey(null);
    childManager.reset();
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) return close();
    setLoading(true);
    setError('');
    setOpen(true);
  };

  // 監聽只在開關時註冊，用 ref 讀取最新的狀態
  const onEscapeRef = useRef(close);
  onEscapeRef.current = () => (childManager.editing ? childManager.startEdit(null) : close());
  useEffect(() => {
    if (!open) return;
    // 正在輸入子科目名稱時 Escape 只取消輸入；在 capture 階段攔下，避免外層一起被關掉
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onEscapeRef.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  // 手機全螢幕頁開啟時鎖住背景捲動
  useEffect(() => {
    if (!open || isDesktop) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, isDesktop]);

  const q = query.trim();
  const options = useMemo(() => {
    if (!q) return subjects;
    const matches = (s: { subjectCode: string; name: string }) => s.subjectCode.includes(q) || s.name.includes(q);
    return subjects.filter(s => matches(s) || s.children?.some(matches));
  }, [subjects, q]);

  const commit = (subject: OfficialSubjectDto) => {
    onChange({ id: subject.id, subjectCode: subject.subjectCode, name: subject.name }, subject);
    close();
  };

  /** 選子科目時 id 仍是母科目的，另帶子科目 uuid */
  function commitChild(subject: OfficialSubjectDto, child: SubjectChildDto) {
    onChange({ id: subject.id, subjectCode: child.subjectCode, name: child.name, companyAccountingSubjectUuid: child.uuid, bankAccountUuid: child.bankAccountUuid || undefined }, subject);
    close();
  }

  const handlePick = (subject: OfficialSubjectDto, child?: SubjectChildDto) => {
    const key = child?.uuid ?? subject.subjectCode;
    // 手機要點兩次才選定，避免誤觸
    if (!isDesktop && armedKey !== key) setArmedKey(key);
    else if (child) commitChild(subject, child);
    else commit(subject);
  };

  const changeQuery = (next: string) => {
    setQuery(next);
    setArmedKey(null);
  };

  const showSuggested = suggested && value !== null;
  const trigger = (
    <button
      type='button'
      aria-haspopup='dialog'
      aria-expanded={open}
      // 桌機的開關由 PopoverTrigger 處理
      onClick={isDesktop ? undefined : () => handleOpenChange(true)}
      className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border-[1.5px] bg-white px-3 text-sm text-neutral-dark outline-none transition-colors focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 ${
        showSuggested ? 'border-semantic-success' : 'border-neutral-blue-gray/50'
      }`}
    >
      {showSuggested && <Zap aria-hidden='true' size={14} className='shrink-0 fill-semantic-success text-semantic-success' />}
      <span className={`min-w-0 flex-1 truncate text-left ${value ? '' : 'text-neutral-mid'}`}>{value ? `${value.subjectCode} ${value.name}` : '請選擇科目'}</span>
      <ChevronDown aria-hidden='true' size={15} className={`shrink-0 text-neutral-mid transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );

  const panel = (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div className='flex shrink-0 items-center gap-2 border-b border-neutral-blue-gray/30 px-3 py-2'>
        <Search aria-hidden='true' size={15} className='shrink-0 text-neutral-mid' />
        <input
          // 手機不自動聚焦，避免鍵盤一打開就遮住清單
          autoFocus={isDesktop}
          type='text'
          value={query}
          onChange={e => changeQuery(e.target.value)}
          aria-label='搜尋科目代碼或名稱'
          placeholder='搜尋科目代碼或名稱'
          className='w-full min-w-0 bg-transparent text-base text-neutral-dark outline-none placeholder:text-neutral-mid nav:text-sm'
        />
        {query && (
          <button type='button' aria-label='清除搜尋' onClick={() => changeQuery('')} className='relative shrink-0 text-neutral-mid before:absolute before:-inset-2.5 hover:text-neutral-dark'>
            <X aria-hidden='true' size={14} />
          </button>
        )}
      </div>

      {/* 桌機清單固定高度：高度隨載入或搜尋結果變動時，下拉面板會在按鈕上下跳動，也捲不準。銀行列只有幾筆，照內容高度 */}
      <div ref={listRef} className={`min-h-0 overflow-y-auto overscroll-contain ${!isDesktop ? 'flex-1' : bankDepositOnly ? 'max-h-80' : 'h-80'}`}>
        {loading && <p className='px-3 py-3 text-sm text-neutral-mid'>載入中…</p>}
        {!loading && error && (
          <p role='alert' className='px-3 py-3 text-sm text-semantic-error'>
            {error}
          </p>
        )}
        {!loading &&
          !error &&
          options.map(subject => <JournalSubjectGroup key={subject.subjectCode} subject={subject} value={value} armedKey={armedKey} manager={childManager} onPick={handlePick} />)}
        {!loading && !error && options.length === 0 && (
          <div className='flex flex-col items-center gap-2 px-6 py-10 text-center'>
            <SearchX aria-hidden='true' size={20} className='text-neutral-blue-gray' />
            <p className='text-sm font-semibold text-neutral-dark'>{q ? `找不到「${q}」` : '沒有可選的科目'}</p>
            {q && <p className='text-xs leading-relaxed text-neutral-mid'>沒有相符的科目，請換個關鍵字。</p>}
          </div>
        )}
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent aria-label={title} className='w-[max(var(--radix-popover-trigger-width),320px)]' onEscapeKeyDown={e => e.preventDefault() /* Escape 統一由上方監聽處理 */}>
          {panel}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      {trigger}
      {open &&
        createPortal(
          <div role='dialog' aria-modal='true' aria-labelledby={titleId} className='fixed inset-0 z-[90] flex flex-col bg-white'>
            <div className='flex h-14 shrink-0 items-center justify-between border-b border-neutral-blue-gray/30 px-4'>
              <span id={titleId} className='truncate font-notoSerif text-base font-semibold text-neutral-dark'>
                {title}
              </span>
              <button type='button' onClick={close} className='min-h-11 shrink-0 px-2 text-sm text-neutral-mid hover:text-neutral-dark'>
                取消
              </button>
            </div>
            {panel}
          </div>,
          document.body,
        )}
    </>
  );
}
