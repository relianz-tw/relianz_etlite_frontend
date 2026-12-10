'use client';

import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { fmtCurrency } from '@/lib/utils';
import { useEffect, useState } from 'react';

interface VoidConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  /** 呼叫端負責實際送出 API；失敗時 throw Error，對話框會攔截並顯示錯誤訊息、不關閉 */
  onConfirm: () => Promise<void>;
  transactionId: string;
  amount: number;
  /** 銷項為「作廢」、進項為「刪除」 */
  actionLabel?: '作廢' | '刪除';
}

// 作廢：發票保留但號碼不回收；刪除：發票整筆移除。兩者的原單都會從帳簿列表消失
const ACTION_NOTE: Record<'作廢' | '刪除', string> = {
  作廢: '作廢後發票號碼不會回收，此交易將從帳簿列表移除，且無法復原。',
  刪除: '刪除後此交易將從帳簿列表移除，且無法復原。',
};

export default function VoidConfirmDialog({ open, onClose, onConfirm, transactionId, amount, actionLabel = '作廢' }: VoidConfirmDialogProps) {
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`${actionLabel}交易`} widthClassName="max-w-[400px]">
      <p className="text-sm leading-relaxed text-neutral-dark">
        確定要{actionLabel}交易 <span className="font-mono font-semibold">{transactionId}</span>
        （金額 <span className="font-mono font-semibold">{fmtCurrency(amount)}</span>）嗎？
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-neutral-mid">{ACTION_NOTE[actionLabel]}</p>
      {error && <p className="mt-3 text-sm text-semantic-error">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          取消
        </Button>
        <Button variant="danger" onClick={handleConfirm} disabled={submitting}>
          {submitting ? `${actionLabel}中…` : `確定${actionLabel}`}
        </Button>
      </div>
    </Modal>
  );
}
