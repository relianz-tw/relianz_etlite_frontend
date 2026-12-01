'use client';

import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useReference } from '../reference/ReferenceContext';
import { useInitialization } from '../state/InitializationContext';
import { FormIdentifyPanel } from './FormIdentifyPanel';
import { RequiredDocsChecklist } from './RequiredDocsChecklist';
import { SourceFileList } from './SourceFileList';
import { UploadedFilePreview } from './UploadedFilePreview';

interface SourceUploadSectionProps {
  /** 該頁的 key；401／403 用它把檔案掛在這一期上 */
  pageKey: string;
  /** 該頁必填時，上傳框文案不再寫「選填」 */
  required: boolean;
  /** 是否為 401／403 期別頁：檔案每期一份，不與營所稅共用 */
  vatPeriod: boolean;
}

/**
 * 申報書上傳區：上傳與已上傳檔案是同一塊。
 * 還沒有檔案時整行是虛線上傳框；已經有檔案時主角是檔案列，「新增檔案」排在同一排最右邊，
 * 文件備齊清單收在同一張卡片裡。
 *
 * 辨識面板固定掛在檔案列下方、不隨有沒有檔案搬家：它搬家就會重新掛載，
 * 辨識中與失敗原因都會跟著消失（上傳完成會讓檔案列冒出來，但辨識還要再跑好幾十秒）。
 */
export function SourceUploadSection({ pageKey, required, vatPeriod }: SourceUploadSectionProps) {
  const { vatUploads } = useInitialization();
  const { sourceFiles } = useReference();
  const openPickerRef = useRef<(() => void) | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  // 營所稅的上傳檔案整份共用（一份 PDF 含多張表），401／403 則看該期自己上傳的那一份
  const vatFile = vatPeriod ? vatUploads[pageKey] : undefined;
  const hasFile = vatPeriod ? !!vatFile : sourceFiles.length > 0;

  const addButton = (
    <Button
      variant='outline'
      size='sm'
      icon={Plus}
      disabled={recognizing}
      onClick={() => openPickerRef.current?.()}
      className='min-h-11 shrink-0 nav:min-h-0'
    >
      {vatPeriod ? '重新上傳' : '新增檔案'}
    </Button>
  );
  const checklist = <RequiredDocsChecklist onlyTaxType={vatPeriod ? 'vat' : undefined} />;

  return (
    <div className='flex flex-col gap-3'>
      {vatPeriod
        ? vatFile && <UploadedFilePreview file={vatFile} actions={addButton} footer={checklist} />
        : <SourceFileList actions={addButton} footer={checklist} />}
      <FormIdentifyPanel
        required={required}
        vatPeriod={vatPeriod}
        pageKey={pageKey}
        variant={hasFile ? 'status' : 'dropzone'}
        openPickerRef={openPickerRef}
        onRecognizingChange={setRecognizing}
      />
      {/* 還沒有檔案時清單沒有卡片可以收，接在上傳框下面 */}
      {!hasFile && checklist}
    </div>
  );
}
