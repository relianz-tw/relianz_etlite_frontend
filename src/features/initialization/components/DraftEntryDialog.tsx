'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { toast } from 'sonner';
import { useReference } from '../reference/ReferenceContext';
import { useInitialization } from '../state/InitializationContext';
import { formatDraftDateTime } from './draftTime';

/**
 * 開發測試入口（側欄「導入」，網址帶 ?entry=ask）進場時問一次：接續上次的草稿，還是整份丟掉重走。
 * 正式入口（付款完成頁）不帶這個參數，行為與以前完全一樣——直接接續草稿，不打擾使用者。
 *
 * 判斷「有沒有草稿可接續」要等還原完成（ready），所以掛在 InitializationClient 裡、ready 之後才畫。
 */
export function DraftEntryDialog({ onClose }: { onClose: () => void }) {
  const { savedAt, resetFlow } = useInitialization();
  const { resetSourceFiles } = useReference();
  const [resetting, setResetting] = useState(false);

  const handleRestart = async () => {
    setResetting(true);
    try {
      await resetFlow();
      // 營所稅原件列表在另一個 context（ReferenceProvider 包在 InitializationProvider 裡面），要在這一層一起清
      resetSourceFiles();
      toast('已清除草稿，從第一步重新開始');
      onClose();
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, '清除草稿失敗，請稍後再試'));
    } finally {
      setResetting(false);
    }
  };

  return (
    // 不給關：兩個選項都是明確的決定，隨手關掉會讓使用者不確定自己接續的是哪一份
    <Modal open onClose={() => {}} dismissible={false} title='繼續上次的開帳設定？' widthClassName='max-w-[480px]'>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        這間公司已經有填到一半的開帳草稿{savedAt ? `（最後儲存於 ${formatDraftDateTime(new Date(savedAt).toISOString())}）` : ''}。
        重新開始會把草稿與已上傳的原件全部刪除，無法復原。
      </p>
      <div className='mt-6 flex flex-col-reverse gap-3 nav:flex-row nav:justify-end'>
        <Button variant='outline' onClick={handleRestart} disabled={resetting}>
          {resetting ? '清除中…' : '重新開始'}
        </Button>
        {/* 預設選項：接續比較安全，誤按也不會弄丟東西 */}
        <Button onClick={onClose} disabled={resetting}>
          接續之前的步驟
        </Button>
      </div>
    </Modal>
  );
}
