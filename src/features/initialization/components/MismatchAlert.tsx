import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

interface MismatchAlertProps {
  title: string;
  /** 一列一個對不上的項目 */
  rows: string[];
  /** 清單下方的補充說明 */
  note?: ReactNode;
}

/** 資料對不上的紅框提醒（只提醒、不擋下一頁） */
export function MismatchAlert({ title, rows, note }: MismatchAlertProps) {
  return (
    <div role='alert' className='flex items-start gap-2.5 rounded-lg border border-semantic-error/40 bg-semantic-error/5 px-4 py-3'>
      <TriangleAlert size={18} className='mt-0.5 shrink-0 text-semantic-error' />
      <div className='flex min-w-0 flex-col gap-1 text-sm text-neutral-dark'>
        <p>{title}</p>
        <ul className='flex flex-col gap-0.5'>
          {rows.map(row => (
            <li key={row} className='break-words'>
              {row}
            </li>
          ))}
        </ul>
        {note && <p className='text-[13px] text-neutral-mid'>{note}</p>}
      </div>
    </div>
  );
}
