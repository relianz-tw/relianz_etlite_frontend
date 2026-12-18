'use client';

import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { fmtNt } from './calc';

interface LeftoverDialogProps {
  open: boolean;
  remaining: number;
  tax: number;
  onBack: () => void;
  onConfirm: () => void;
}

/** 分配後仍有餘額：視為保留盈餘，需讓使用者知道會加徵多少未分配盈餘稅才能往下 */
export default function LeftoverDialog({ open, remaining, tax, onBack, onConfirm }: LeftoverDialogProps) {
  return (
    <Modal open={open} onClose={onBack} title="尚有金額未分配" widthClassName="max-w-[480px]">
      <p className="text-[15px] leading-relaxed text-neutral-dark">
        尚有 <b>{fmtNt(remaining)}</b> 未分配，將視為保留盈餘，並加徵 5% 未分配盈餘稅，試算 <b className="text-semantic-error">{fmtNt(tax)}</b>。
      </p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onBack}>
          返回修改
        </Button>
        <Button onClick={onConfirm}>確認，視為保留</Button>
      </div>
    </Modal>
  );
}
