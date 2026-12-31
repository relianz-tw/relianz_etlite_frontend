'use client';

import type { OfficialSubjectDto, SubjectChildDto } from '@/api/types';
import { AddChildForm, RenameChildForm, RowAddButton, RowError } from '@/components/ui/SubjectChildControls';
import type { SubjectOption } from '@/components/ui/SubjectPicker';
import { canAddChild, type ChildSubjectsManager } from '@/components/ui/useChildSubjects';
import { fmtCurrency } from '@/lib/utils';
import { Check, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';

/** 延伸線的水平位置：列的左內距（0.75rem）＋代號欄（6rem）＋間距（0.5rem），剛好在名稱前面 */
const BRANCH_LEFT = 'left-[7.25rem]';
/** 子科目底下的表單與錯誤訊息，左邊對齊子科目名稱 */
const CHILD_INDENT = 'pl-[8.25rem] pr-3';

/**
 * 子科目的「L」形延伸線。直線畫在整個區塊（含改名表單、錯誤訊息）的高度上，上下區塊緊貼，線才不會斷；
 * 最後一個子科目只畫到轉角為止。
 */
function Branch({ last, cornerClassName, children }: { last: boolean; cornerClassName: string; children: ReactNode }) {
  return (
    <div className='relative'>
      {children}
      {!last && <span aria-hidden='true' className={`pointer-events-none absolute inset-y-0 border-l border-neutral-blue-gray ${BRANCH_LEFT}`} />}
      <span aria-hidden='true' className={`pointer-events-none absolute top-0 w-3 border-b border-l border-neutral-blue-gray ${BRANCH_LEFT} ${cornerClassName}`} />
    </div>
  );
}

interface SubjectRowProps {
  code: string;
  name: string;
  balance?: number;
  isChild?: boolean;
  selected: boolean;
  armed: boolean;
  onClick: () => void;
  /** 列右側的操作 */
  action?: ReactNode;
}

/** 母科目與子科目共用同一種列，字體大小、顏色、粗細才會一致 */
function SubjectRow({ code, name, balance, isChild = false, selected, armed, onClick, action }: SubjectRowProps) {
  return (
    <div data-selected={selected} className={`flex items-center transition-colors ${selected ? 'bg-brand-blue/10' : 'hover:bg-surface-cream'}`}>
      <button
        type='button'
        aria-current={selected || undefined}
        onClick={onClick}
        className={`flex min-h-12 w-full min-w-0 items-center justify-between gap-2 px-3 text-left text-sm nav:min-h-10 ${selected ? 'font-semibold text-brand-blue' : 'text-neutral-dark'}`}
      >
        <span className='flex min-w-0 flex-1 items-center gap-2'>
          <span className='w-24 shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-neutral-mid'>{code}</span>
          <span className={`truncate ${isChild ? 'pl-4' : ''}`}>{name}</span>
        </span>
        {balance != null && <span className='shrink-0 text-xs tabular-nums text-neutral-mid'>{fmtCurrency(balance)}</span>}
        {armed && <span className='shrink-0 rounded-sm bg-brand-blue px-2 py-1 text-xs font-semibold text-white'>確認</span>}
        {!armed && selected && <Check aria-hidden='true' size={14} className='shrink-0' />}
      </button>
      {action}
    </div>
  );
}

interface JournalSubjectGroupProps {
  subject: OfficialSubjectDto;
  value: SubjectOption | null;
  armedKey: string | null;
  manager: ChildSubjectsManager;
  onPick: (subject: OfficialSubjectDto, child?: SubjectChildDto) => void;
}

/** 一個母科目與底下的子科目 */
export function JournalSubjectGroup({ subject, value, armedKey, manager, onPick }: JournalSubjectGroupProps) {
  const children = subject.children ?? [];
  const selectedChildUuid = value?.companyAccountingSubjectUuid;
  const adding = manager.editing?.mode === 'add' && manager.editing.key === subject.subjectCode;
  return (
    <div>
      <SubjectRow
        code={subject.subjectCode}
        name={subject.name}
        balance={subject.balance}
        selected={!selectedChildUuid && value?.subjectCode === subject.subjectCode}
        armed={armedKey === subject.subjectCode}
        onClick={() => onPick(subject)}
        action={
          canAddChild(subject) && (
            <RowAddButton label={`在「${subject.name}」底下新增子科目`} disabled={manager.busy} onClick={() => manager.startEdit({ mode: 'add', key: subject.subjectCode })}>
              新增子科目
            </RowAddButton>
          )
        }
      />
      {adding && (
        <Branch last={children.length === 0} cornerClassName='h-7'>
          <AddChildForm manager={manager} parent={subject} indentClassName={CHILD_INDENT} />
        </Branch>
      )}
      {children.map((child, index) => {
        const renaming = manager.editing?.mode === 'rename' && manager.editing.key === child.uuid;
        return (
          <Branch key={child.uuid} last={index === children.length - 1} cornerClassName={renaming ? 'h-7' : 'h-6 nav:h-5'}>
            {renaming ? (
              <RenameChildForm manager={manager} parent={subject} child={child} indentClassName={CHILD_INDENT} />
            ) : (
              <SubjectRow
                isChild
                code={child.subjectCode}
                name={child.name}
                balance={child.balance}
                selected={selectedChildUuid === child.uuid}
                armed={armedKey === child.uuid}
                onClick={() => onPick(subject, child)}
                action={
                  // 銀行帳戶產生的子科目由銀行帳戶管理，不能在這裡改名
                  !child.bankAccountUuid && (
                    <button
                      type='button'
                      aria-label={`改名「${child.name}」`}
                      title='改名'
                      disabled={manager.busy}
                      onClick={() => manager.startEdit({ mode: 'rename', key: child.uuid })}
                      className='flex h-11 w-11 shrink-0 items-center justify-center text-neutral-mid transition-colors hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-45 nav:h-10 nav:w-10'
                    >
                      <Pencil aria-hidden='true' size={14} />
                    </button>
                  )
                }
              />
            )}
            <RowError manager={manager} rowKey={child.uuid} indentClassName={CHILD_INDENT} />
          </Branch>
        );
      })}
    </div>
  );
}
