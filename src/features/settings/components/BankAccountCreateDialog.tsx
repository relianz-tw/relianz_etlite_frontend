'use client';

import Modal from '@/components/ui/Modal';
import { useBankAccounts } from '../useBankAccounts';
import BankAccountCreateForm from './BankAccountCreateForm';

interface BankAccountCreateDialogProps {
  onClose: () => void;
  /** 新增成功後呼叫，由呼叫端關閉彈窗並更新畫面 */
  onCreated: () => void;
}

/** 新增銀行帳戶彈窗：不離開目前頁面就能新增（表單與設定頁「收款設定」共用） */
export default function BankAccountCreateDialog({ onClose, onCreated }: BankAccountCreateDialogProps) {
  // 既有帳戶讀完才顯示表單：勾選預設戶頭時，要先知道目前的預設是哪一戶才能解除
  const { loading, loadError, clearPreviousDefault } = useBankAccounts();
  return (
    <Modal open onClose={onClose} title="新增銀行帳戶" widthClassName="max-w-[840px]">
      {loading ? (
        <p role="status" className="py-6 text-center text-sm text-neutral-mid">載入中…</p>
      ) : loadError ? (
        <p role="alert" className="py-6 text-center text-sm text-semantic-error">{loadError}</p>
      ) : (
        <BankAccountCreateForm framed={false} onCreated={onCreated} onCancel={onClose} clearPreviousDefault={clearPreviousDefault} />
      )}
    </Modal>
  );
}
