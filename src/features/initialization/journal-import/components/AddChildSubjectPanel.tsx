'use client';

import type { OfficialSubjectDto } from '@/api/types';
import Button from '@/components/ui/Button';
import Label from '@/components/ui/Label';
import TextInput from '@/components/ui/TextInput';
import { canAddChild, type ChildSubjectsManager } from '@/components/ui/useChildSubjects';
import { ChevronLeft, ChevronRight, CircleAlert, Search, SearchX, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { searchSubjects } from '../subjectSearch';

/** 後端限制：含「母科目名稱-」合計最多 128 字 */
const NAME_MAX = 128;

export interface AddChildDraft {
  /** 選好的母科目；null 為還在選擇母科目 */
  parent: OfficialSubjectDto | null;
  /** 輸入中的名稱，不含「母科目名稱-」；更換母科目時保留 */
  name: string;
}

export const addChildStepTitle = (draft: AddChildDraft) => (draft.parent ? '新增子科目' : '選擇母科目');

interface AddChildSubjectPanelProps {
  draft: AddChildDraft;
  onDraftChange: (draft: AddChildDraft) => void;
  /** 退回上一步 */
  onBack: () => void;
  /** 回到科目列表 */
  onCancel: () => void;
  subjects: OfficialSubjectDto[];
  loading: boolean;
  /** 科目讀取失敗的原因 */
  error: string;
  onReload: () => void;
  manager: ChildSubjectsManager;
  isDesktop: boolean;
}

/** 科目選單內的新增子科目：先選母科目，再取名。新增或重新啟用成功後由選單關閉面板並選用 */
export function AddChildSubjectPanel({ draft, onDraftChange, onBack, onCancel, subjects, loading, error, onReload, manager, isDesktop }: AddChildSubjectPanelProps) {
  const { parent, name } = draft;
  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div className='flex h-14 shrink-0 items-center border-b border-neutral-blue-gray/30 pr-3 nav:h-11'>
        <button
          type='button'
          aria-label='返回上一步'
          disabled={manager.busy}
          onClick={onBack}
          className='flex h-full w-11 shrink-0 items-center justify-center text-neutral-mid transition-colors hover:text-neutral-dark disabled:cursor-not-allowed disabled:opacity-45'
        >
          <ChevronLeft aria-hidden='true' size={18} />
        </button>
        <span className='truncate font-notoSerif text-base font-semibold text-neutral-dark nav:font-notoSans nav:text-sm'>{addChildStepTitle(draft)}</span>
      </div>
      {parent ? (
        <NameStep
          parent={parent}
          name={name}
          onNameChange={next => onDraftChange({ parent, name: next })}
          onChangeParent={() => onDraftChange({ parent: null, name })}
          onCancel={onCancel}
          manager={manager}
        />
      ) : (
        <ParentStep subjects={subjects} loading={loading} error={error} onReload={onReload} onPick={next => onDraftChange({ parent: next, name })} isDesktop={isDesktop} />
      )}
    </div>
  );
}

interface ParentStepProps {
  subjects: OfficialSubjectDto[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onPick: (parent: OfficialSubjectDto) => void;
  isDesktop: boolean;
}

function ParentStep({ subjects, loading, error, onReload, onPick, isDesktop }: ParentStepProps) {
  const [query, setQuery] = useState('');
  const q = query.trim();
  const options = useMemo(() => searchSubjects(subjects, q, true), [subjects, q]);
  return (
    <>
      <div className='flex shrink-0 items-center gap-2 border-b border-neutral-blue-gray/30 px-3 py-2'>
        <Search aria-hidden='true' size={15} className='shrink-0 text-neutral-mid' />
        <input
          // 手機不自動聚焦，避免鍵盤一打開就遮住清單
          autoFocus={isDesktop}
          type='text'
          value={query}
          onChange={e => setQuery(e.target.value)}
          aria-label='搜尋母科目代碼或名稱'
          placeholder='搜尋科目代碼或名稱'
          className='w-full min-w-0 bg-transparent text-base text-neutral-dark outline-none placeholder:text-neutral-mid nav:text-sm'
        />
        {query && (
          <button type='button' aria-label='清除搜尋' onClick={() => setQuery('')} className='relative shrink-0 text-neutral-mid before:absolute before:-inset-2.5 hover:text-neutral-dark'>
            <X aria-hidden='true' size={14} />
          </button>
        )}
      </div>
      {!loading && !error && options.length > 0 && <p className='shrink-0 bg-surface-cream px-3 py-1.5 text-xs text-neutral-mid'>新的子科目會放在您選的科目底下</p>}

      {/* key：搜尋條件改變就回到最上面。桌機固定高度，和科目列表切換時面板才不會明顯跳動 */}
      <div key={q} className='min-h-0 flex-1 overflow-y-auto overscroll-contain nav:h-72 nav:flex-initial'>
        {loading && <p className='px-3 py-3 text-sm text-neutral-mid'>載入中…</p>}
        {!loading && error && (
          <div role='alert' className='flex flex-col items-center gap-2 px-6 py-10 text-center'>
            <CircleAlert aria-hidden='true' size={20} className='text-semantic-error' />
            <p className='text-sm font-semibold text-neutral-dark'>科目讀取失敗</p>
            <p className='text-xs leading-relaxed text-neutral-mid'>{error}</p>
            <Button type='button' variant='ghost' size='sm' onClick={onReload}>
              重新讀取
            </Button>
          </div>
        )}
        {!loading &&
          !error &&
          options.map(subject => {
            const allowed = canAddChild(subject);
            return (
              <button
                key={subject.subjectCode}
                type='button'
                disabled={!allowed}
                onClick={() => onPick(subject)}
                className='flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm text-neutral-dark transition-colors enabled:hover:bg-surface-cream disabled:cursor-not-allowed disabled:text-neutral-mid nav:min-h-10'
              >
                <span className='w-24 shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-neutral-mid'>{subject.subjectCode}</span>
                <span className='min-w-0 flex-1 truncate'>{subject.name}</span>
                {allowed ? (
                  <ChevronRight aria-hidden='true' size={14} className='shrink-0 text-neutral-mid' />
                ) : (
                  <span className='shrink-0 whitespace-nowrap text-xs'>由銀行帳戶產生</span>
                )}
              </button>
            );
          })}
        {!loading && !error && options.length === 0 && (
          <div className='flex flex-col items-center gap-2 px-6 py-10 text-center'>
            <SearchX aria-hidden='true' size={20} className='text-neutral-blue-gray' />
            <p className='text-sm font-semibold text-neutral-dark'>{q ? `找不到「${q}」` : '沒有可選的科目'}</p>
            {q && <p className='text-xs leading-relaxed text-neutral-mid'>換個關鍵字，或清除搜尋看完整科目</p>}
          </div>
        )}
      </div>
    </>
  );
}

interface NameStepProps {
  parent: OfficialSubjectDto;
  name: string;
  onNameChange: (name: string) => void;
  /** 回到選擇母科目，保留已輸入的名稱 */
  onChangeParent: () => void;
  onCancel: () => void;
  manager: ChildSubjectsManager;
}

function NameStep({ parent, name, onNameChange, onChangeParent, onCancel, manager }: NameStepProps) {
  const { busy } = manager;
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  /** 最近一次送出的動作；名稱改掉後，那次的失敗原因就不再顯示 */
  const [submitted, setSubmitted] = useState<{ type: 'add' | 'enable'; fullName: string } | null>(null);

  const prefix = `${parent.name}-`;
  const trimmed = name.trim();
  const fullName = `${prefix}${trimmed}`;
  const saving = busy && submitted?.type === 'add';
  const enabling = busy && submitted?.type === 'enable';

  // 後端的重名錯誤不分啟用或停用，失敗後拿清單比對才知道是哪一種
  const failed = submitted?.fullName === fullName && !saving;
  const disabledTwin = failed ? manager.inactive.find(s => s.parentOfficialAccountingSubjectId === parent.id && s.name === fullName) : undefined;
  const activeTwin = failed && parent.children?.some(c => c.name === fullName);
  const reason = manager.error?.message ?? '';
  let message = '';
  if (disabledTwin) message = submitted?.type === 'enable' && reason ? reason : '已停用的子科目用過這個名稱，請換一個名稱，或重新啟用它';
  else if (activeTwin) message = '這個母科目底下已有相同名稱，請換一個名稱';
  else if (failed) message = reason;

  // 送出時輸入框停用會失去焦點，失敗後放回去讓使用者直接修改
  useEffect(() => {
    if (!busy && submitted) formRef.current?.querySelector('input')?.focus();
  }, [busy, submitted]);

  const canSubmit = !busy && trimmed !== '' && !disabledTwin;
  const submit = () => {
    if (!canSubmit) return;
    setSubmitted({ type: 'add', fullName });
    void manager.add(parent, fullName);
  };

  return (
    <form
      ref={formRef}
      onSubmit={e => {
        e.preventDefault();
        // 選單以 portal 掛載，React 事件仍會冒泡到外層表單
        e.stopPropagation();
        submit();
      }}
      className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-3 py-4'
    >
      <div>
        <p className='mb-1.5 text-sm font-semibold text-neutral-dark'>母科目</p>
        <div className='flex items-center gap-2 rounded-md bg-surface-off-white pl-3 text-sm text-neutral-dark'>
          <span className='shrink-0 font-mono text-xs tabular-nums text-neutral-mid'>{parent.subjectCode}</span>
          <span className='min-w-0 flex-1 break-words py-2'>{parent.name}</span>
          <button
            type='button'
            aria-label='更換母科目'
            disabled={busy}
            onClick={onChangeParent}
            className='min-h-11 shrink-0 px-3 text-[13px] font-semibold text-brand-blue hover:underline disabled:cursor-not-allowed disabled:opacity-45 nav:min-h-10'
          >
            更換
          </button>
        </div>
      </div>

      <div>
        <Label htmlFor={`${id}-name`} required>
          子科目名稱
        </Label>
        <TextInput
          id={`${id}-name`}
          autoFocus
          autoComplete='off'
          placeholder='例如：國內'
          maxLength={NAME_MAX - prefix.length}
          value={name}
          disabled={busy}
          onChange={e => onNameChange(e.target.value)}
          onKeyDown={e => {
            // 輸入法選字的 Enter 不是送出；Safari 選字結束的那次 isComposing 已是 false，要看 keyCode 229
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
          }}
          aria-required
          aria-invalid={message !== ''}
          aria-describedby={`${id}-message ${id}-preview`}
          className={message ? '!border-semantic-error' : ''}
        />
        <p id={`${id}-message`} role='alert' className={message ? 'mt-1 text-xs text-semantic-error' : ''}>
          {message}
        </p>
        <p id={`${id}-preview`} className='mt-1 break-words text-xs text-neutral-mid'>
          會建立為「{prefix}
          {trimmed || '…'}」
        </p>
      </div>

      {disabledTwin && (
        <div className='flex flex-wrap items-center gap-2 rounded-md bg-surface-off-white px-3 py-2 text-sm text-neutral-dark'>
          <span className='shrink-0 font-mono text-xs tabular-nums text-neutral-mid'>{disabledTwin.subjectCode}</span>
          <span className='min-w-0 flex-1 break-words'>{disabledTwin.name}</span>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={busy}
            onClick={() => {
              setSubmitted({ type: 'enable', fullName });
              void manager.enable(parent, disabledTwin);
            }}
          >
            {enabling ? '啟用中…' : '重新啟用並選用'}
          </Button>
        </div>
      )}

      <div className='flex gap-2 nav:justify-end'>
        <Button type='button' variant='ghost' size='sm' disabled={busy} onClick={onCancel} className='flex-1 nav:flex-none'>
          取消
        </Button>
        <Button type='submit' size='sm' disabled={!canSubmit} className='flex-1 nav:flex-none'>
          {saving ? '儲存中…' : '新增並選用'}
        </Button>
      </div>
    </form>
  );
}
