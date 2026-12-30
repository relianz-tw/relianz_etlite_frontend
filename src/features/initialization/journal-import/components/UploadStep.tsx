'use client';

import ImportDropSection, { checkUploadFile } from '@/components/ImportDropSection';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SectionCard from '@/components/ui/SectionCard';
import { formatYyyymmddRoc } from '@/lib/utils';
import { CalendarDays, FileCheck2, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { JournalImportController } from '../useJournalImport';
import { FieldMappingCard } from './FieldMappingCard';

/** 後端單檔上限 100 MiB */
const MAX_FILE_MB = 100;
const ACCEPT = '.pdf,.xlsx,.xls,.csv';

function sizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** 已上傳的檔案：檔名、欄位對應狀況，與換檔、刪除的小按鈕 */
function UploadedFile({ controller, onSelect, onDelete }: { controller: JournalImportController; onSelect: (file: File) => void; onDelete: () => void }) {
  const { batch, parseStatus, mapping, fieldSchema, columnsResolved } = controller;
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  if (!batch) return null;
  const mappedCount = fieldSchema.groups.filter(g => g.fields.some(id => mapping[id])).length;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 清空才能再選同一個檔案
    e.target.value = '';
    if (!file) return;
    const problem = checkUploadFile(file, ACCEPT, MAX_FILE_MB);
    setError(problem);
    if (!problem) onSelect(file);
  };

  return (
    <div>
      <div className='flex flex-col gap-3 rounded-lg border border-neutral-blue-gray/30 bg-white px-4 py-3 nav:flex-row nav:items-center'>
        <div className='flex min-w-0 flex-1 items-center gap-3'>
          <FileCheck2 size={20} className='shrink-0 text-semantic-success' aria-hidden='true' />
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex min-w-0 items-baseline gap-2'>
              <span className='truncate text-sm font-medium text-neutral-dark' title={batch.fileName}>
                {batch.fileName}
              </span>
              <span className='shrink-0 text-xs text-neutral-mid'>{sizeLabel(batch.sizeBytes)}</span>
            </span>
            {batch.columns && batch.columns.length > 0 && (
              <span className={`text-xs ${columnsResolved ? 'text-neutral-mid' : 'text-semantic-warm-dark'}`}>
                {fieldSchema.groups.length} 個系統欄位中，{mappedCount} 個已對應{columnsResolved ? '' : '，請見下方欄位對應'}
              </span>
            )}
          </div>
        </div>
        <input ref={inputRef} type='file' accept={ACCEPT} className='hidden' onChange={handleChange} />
        <div className='flex shrink-0 gap-2'>
          <Button variant='outline' size='sm' icon={Upload} disabled={parseStatus === 'busy'} onClick={() => inputRef.current?.click()}>
            上傳新檔案
          </Button>
          <Button variant='ghost' size='sm' icon={Trash2} disabled={parseStatus === 'busy'} onClick={onDelete}>
            刪除
          </Button>
        </div>
      </div>
      {error && (
        <p role='alert' className='mt-2 text-xs text-semantic-error'>
          {error}
        </p>
      )}
    </div>
  );
}

/** 步驟一：上傳檔案、看辨識結果；系統看不懂的欄位在這裡請使用者指定用途 */
export function UploadStep({ controller, openingDate }: { controller: JournalImportController; openingDate?: string }) {
  const { batch, parseStatus, uploadFile, resumedBatchId, removeFile } = controller;
  // 已經有批次時再選檔：換檔會讓舊檔的欄位對應、補資料、科目選擇全部作廢，先請使用者確認
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <>
      <SectionCard title={batch ? '日記帳檔案' : '上傳日記帳檔案'}>
        {openingDate !== undefined && (
          <p className='flex items-start gap-2 text-[13px] leading-relaxed text-neutral-mid'>
            <CalendarDays size={16} aria-hidden='true' className='mt-[3px] shrink-0 text-brand-blue' />
            {openingDate ? (
              <span>
                目前開帳基準日：<strong className='text-neutral-dark'>民國 {formatYyyymmddRoc(openingDate)}</strong>。僅匯入當日及之後的傳票。
              </span>
            ) : (
              <span>尚未設定開帳基準日，請先完成開帳設定。</span>
            )}
          </p>
        )}
        {batch ? (
          <UploadedFile controller={controller} onSelect={setPendingFile} onDelete={() => setConfirmingDelete(true)} />
        ) : (
          <ImportDropSection
            key={resumedBatchId ?? ''}
            title=''
            hint={`支援 PDF、Excel、CSV，單檔上限 ${MAX_FILE_MB}MB。格式不同也沒關係，系統會自動辨識欄位與內容。檔案較大時處理需要一些時間，上傳後可以離開此頁，回來會接續進度。`}
            accept={ACCEPT}
            maxSizeMB={MAX_FILE_MB}
            // 沒有確認按鈕，不需要「匯入功能尚未開放」這類提示
            disabledHint=''
            onFileSelect={uploadFile}
            onRemove={removeFile}
            status={parseStatus === 'busy' ? 'busy' : 'idle'}
          />
        )}
      </SectionCard>

      <FieldMappingCard key={batch?.batchId} controller={controller} />

      <ConfirmDialog
        open={pendingFile !== null}
        onClose={() => setPendingFile(null)}
        onConfirm={() => pendingFile && uploadFile(pendingFile)}
        title='要用新檔案覆蓋嗎？'
        message={
          <>
            已上傳過「{batch?.fileName}」。改用新檔案會<strong>覆蓋</strong>目前的內容：欄位對應、已補的傳票資料與科目對應都會作廢，需要重新處理。舊檔案仍由系統保留。
          </>
        }
        confirmLabel='覆蓋並上傳新檔案'
        cancelLabel='保留目前的檔案'
      />

      <ConfirmDialog
        open={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={removeFile}
        title='要刪除這個檔案嗎？'
        message={
          <>
            刪除「{batch?.fileName}」後，欄位對應、已補的傳票資料與科目對應都會<strong>作廢</strong>，需要重新上傳檔案。
          </>
        }
        confirmLabel='刪除檔案'
        cancelLabel='保留檔案'
      />
    </>
  );
}
