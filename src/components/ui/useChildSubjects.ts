'use client';

import { createCompanySubject, listCompanySubjects, renameCompanySubject, setCompanySubjectActive } from '@/api/subjects';
import type { CompanySubjectDto, OfficialSubjectDto, SubjectChildDto } from '@/api/types';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { useCallback, useRef, useState } from 'react';

/** 子科目由銀行帳戶連動產生的母科目：銀行存款、銀行短期借款、銀行長期借款；後端不接受手動新增 */
const BANK_LINKED_PARENT_CODES = ['0201112', '0202112', '0202220'];

export const isBankLinkedParent = (subjectCode: string) => BANK_LINKED_PARENT_CODES.includes(subjectCode);

export const canAddChild = (parent: OfficialSubjectDto) => !isBankLinkedParent(parent.subjectCode);

/** 正在新增（key 為母科目代號）或改名（key 為子科目 uuid）的那一列 */
type Editing = { mode: 'add' | 'rename'; key: string } | null;

const toChild = (dto: CompanySubjectDto): SubjectChildDto => ({
  uuid: dto.uuid,
  subjectCode: dto.subjectCode,
  name: dto.name,
  bankAccountUuid: dto.bankAccountUuid ?? '',
  parentSubjectCode: dto.parentSubjectCode,
  debitCreditType: dto.debitCreditType,
});

interface Options {
  /** 更新清單上某個母科目底下的子科目 */
  updateChildren: (parentId: number, update: (children: SubjectChildDto[]) => SubjectChildDto[]) => void;
  /** 新增成功後直接選用 */
  onCreated: (parent: OfficialSubjectDto, child: SubjectChildDto) => void;
  /** 改名、停用、啟用成功：已選用該子科目的畫面需要重新讀取 */
  onChanged?: () => void;
  /** 重新啟用成功後直接選用；不傳就只更新清單。送出後面板已關閉則不會呼叫 */
  onEnabled?: (parent: OfficialSubjectDto, child: SubjectChildDto) => void;
}

/** 科目選擇器內管理自建子科目：新增、改名、停用／啟用（銀行連動的子科目由銀行帳戶管理，不在此處理） */
export function useChildSubjects({ updateChildren, onCreated, onChanged, onEnabled }: Options) {
  const [inactive, setInactive] = useState<CompanySubjectDto[]>([]);
  const [inactiveError, setInactiveError] = useState('');
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  // 面板關閉後遞增，避免送出後才關面板時，回應回來又自動選用
  const sessionRef = useRef(0);

  const loadInactive = useCallback(async () => {
    try {
      setInactive((await listCompanySubjects({ isActive: 0 })).filter(s => !s.bankAccountUuid));
      setInactiveError('');
    } catch (e) {
      setInactive([]);
      setInactiveError(`已停用的子科目讀取失敗：${getFriendlyErrorMessage(e)}`);
    }
  }, []);

  const startEdit = (next: Editing) => {
    setEditing(next);
    setError(null);
  };

  const reset = () => {
    sessionRef.current += 1;
    startEdit(null);
  };

  /** 送出一個動作；失敗訊息顯示在 key 對應的那一列 */
  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError({ key, message: getFriendlyErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const add = (parent: OfficialSubjectDto, name: string) => {
    const session = sessionRef.current;
    return run(parent.subjectCode, async () => {
      const child = toChild(await createCompanySubject(parent.id, name));
      if (sessionRef.current === session) onCreated(parent, child);
    });
  };

  const rename = (parent: OfficialSubjectDto, child: SubjectChildDto, name: string) =>
    run(child.uuid, async () => {
      const updated = await renameCompanySubject(child.uuid, name);
      updateChildren(parent.id, children => children.map(c => (c.uuid === child.uuid ? { ...c, name: updated.name } : c)));
      setEditing(null);
      onChanged?.();
    });

  const disable = (parent: OfficialSubjectDto, child: SubjectChildDto) =>
    run(child.uuid, async () => {
      const updated = await setCompanySubjectActive(child.uuid, false);
      updateChildren(parent.id, children => children.filter(c => c.uuid !== child.uuid));
      setInactive(prev => [...prev, updated]);
      onChanged?.();
    });

  const enable = (parent: OfficialSubjectDto, subject: CompanySubjectDto) => {
    const session = sessionRef.current;
    return run(subject.uuid, async () => {
      const updated = await setCompanySubjectActive(subject.uuid, true);
      setInactive(prev => prev.filter(s => s.uuid !== subject.uuid));
      updateChildren(parent.id, children =>
        [...children, toChild(updated)].sort((a, b) => a.subjectCode.localeCompare(b.subjectCode, undefined, { numeric: true })),
      );
      onChanged?.();
      if (sessionRef.current === session) onEnabled?.(parent, toChild(updated));
    });
  };

  return { inactive, inactiveError, loadInactive, editing, startEdit, reset, busy, error, add, rename, disable, enable };
}

export type ChildSubjectsManager = ReturnType<typeof useChildSubjects>;
