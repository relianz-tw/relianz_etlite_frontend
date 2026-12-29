'use client';

import type { OfficialSubjectDto, SubjectChildDto } from '@/api/types';
import Button from '@/components/ui/Button';
import TextInput from '@/components/ui/TextInput';
import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ChildSubjectsManager } from './useChildSubjects';

/** 後端限制：去空白後 1 至 128 字 */
const NAME_MAX = 128;

/** 清單列右側的文字操作（新增子科目、改名、停用、啟用） */
export function RowAction({ onClick, disabled, label, children }: { onClick: () => void; disabled?: boolean; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-xs text-neutral-mid transition-colors hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-45 nav:min-h-0 nav:py-1.5"
    >
      {children}
    </button>
  );
}

export function RowError({ manager, rowKey }: { manager: ChildSubjectsManager; rowKey: string }) {
  if (manager.error?.key !== rowKey) return null;
  return (
    <p role="alert" className="pb-2 pl-11 pr-3 text-xs text-semantic-error">
      {manager.error.message}
    </p>
  );
}

interface NameFormProps {
  label: string;
  initialName?: string;
  submitText: string;
  busy: boolean;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

function NameForm({ label, initialName = '', submitText, busy, onSubmit, onCancel }: NameFormProps) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        // 選擇器以 portal 掛載，React 事件仍會冒泡到外層表單
        e.stopPropagation();
        if (trimmed && !busy) onSubmit(trimmed);
      }}
      className="flex flex-wrap items-center gap-2 py-2 pl-11 pr-3"
    >
      <TextInput
        autoFocus
        aria-label={label}
        placeholder="子科目名稱"
        maxLength={NAME_MAX}
        value={name}
        onChange={e => setName(e.target.value)}
        widthClassName="min-w-40 flex-1"
      />
      <Button type="submit" size="sm" disabled={busy || !trimmed || trimmed === initialName}>
        {busy ? '儲存中…' : submitText}
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
        取消
      </Button>
    </form>
  );
}

/** 母科目底下的新增表單（按下「新增子科目」後出現） */
export function AddChildForm({ manager, parent }: { manager: ChildSubjectsManager; parent: OfficialSubjectDto }) {
  if (manager.editing?.mode !== 'add' || manager.editing.key !== parent.subjectCode) return null;
  return (
    <>
      <NameForm
        label={`在「${parent.name}」底下新增子科目`}
        submitText="新增並選用"
        busy={manager.busy}
        onSubmit={name => manager.add(parent, name)}
        onCancel={() => manager.startEdit(null)}
      />
      <RowError manager={manager} rowKey={parent.subjectCode} />
    </>
  );
}

/** 取代子科目列的改名表單 */
export function RenameChildForm({ manager, parent, child }: { manager: ChildSubjectsManager; parent: OfficialSubjectDto; child: SubjectChildDto }) {
  return (
    <NameForm
      label={`「${child.name}」的新名稱`}
      initialName={child.name}
      submitText="儲存"
      busy={manager.busy}
      onSubmit={name => manager.rename(parent, child, name)}
      onCancel={() => manager.startEdit(null)}
    />
  );
}

/** 母科目底下已停用的子科目：預設收合，展開後可再啟用 */
export function InactiveChildren({ manager, parent }: { manager: ChildSubjectsManager; parent: OfficialSubjectDto }) {
  const [open, setOpen] = useState(false);
  const items = manager.inactive.filter(s => s.parentOfficialAccountingSubjectId === parent.id);
  if (items.length === 0) return null;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
        className="flex min-h-11 items-center gap-1 pl-11 pr-3 text-xs text-neutral-mid hover:text-neutral-dark nav:min-h-0 nav:py-1.5"
      >
        已停用 {items.length} 個
        <ChevronDown size={12} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        items.map(item => (
          <div key={item.uuid}>
            <div className="flex items-center justify-between gap-2 pl-11 pr-1 text-xs text-neutral-mid">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-20 shrink-0 whitespace-nowrap font-mono tabular-nums">{item.subjectCode}</span>
                <span className="truncate">{item.name}</span>
              </span>
              <RowAction label={`啟用「${item.name}」`} disabled={manager.busy} onClick={() => manager.enable(parent, item)}>
                啟用
              </RowAction>
            </div>
            <RowError manager={manager} rowKey={item.uuid} />
          </div>
        ))}
    </div>
  );
}
