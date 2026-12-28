'use client';

import ImportDropSection from '@/components/ImportDropSection';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SectionCard from '@/components/ui/SectionCard';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { JournalImportController } from '../useJournalImport';
import { FieldMappingCard } from './FieldMappingCard';

/** 後端單檔上限 100 MiB */
const MAX_FILE_MB = 100;

function sizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function ResultRow({ label, children, ok = true }: { label: string; children: React.ReactNode; ok?: boolean }) {
  const Icon = ok ? CircleCheck : TriangleAlert;
  return (
    <div className='flex items-start gap-2.5 text-sm'>
      <Icon size={16} className={`mt-0.5 shrink-0 ${ok ? 'text-semantic-success' : 'text-semantic-warm-dark'}`} />
      <span className='w-24 shrink-0 text-neutral-mid'>{label}</span>
      <strong className='font-semibold text-neutral-dark'>{children}</strong>
    </div>
  );
}

/** 步驟一：上傳檔案、看辨識結果；系統看不懂的欄位在這裡請使用者指定用途 */
export function UploadStep({ controller }: { controller: JournalImportController }) {
  const { batch, parseStatus, uploadFile, resumedBatchId, removeFile, mapping, fieldSchema, columnsResolved } = controller;
  const mappedCount = fieldSchema.groups.filter(g => g.fields.some(id => mapping[id])).length;
  // 已經有批次時再選檔：換檔會讓舊檔的欄位對應、補資料、科目選擇全部作廢，先請使用者確認
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  // 取消換檔時要讓上傳區回到沒選檔的狀態（它自己記著剛選的檔名），靠換 key 重建
  const [dropKey, setDropKey] = useState(0);
  const handleSelect = (file: File) => (batch ? setPendingFile(file) : uploadFile(file));

  return (
    <>
      <SectionCard title='上傳日記帳檔案'>
        <ImportDropSection
          key={`${dropKey}-${resumedBatchId ?? ''}`}
          title=''
          hint={`支援 PDF、Excel、CSV，單檔上限 ${MAX_FILE_MB}MB。格式不同也沒關係，系統會自動辨識欄位與內容。檔案較大時處理需要一些時間，上傳後可以離開此頁，回來會接續進度。`}
          accept='.pdf,.xlsx,.xls,.csv'
          maxSizeMB={MAX_FILE_MB}
          // 沒有確認按鈕，不需要「匯入功能尚未開放」這類提示
          disabledHint=''
          onFileSelect={handleSelect}
          onRemove={removeFile}
          status={parseStatus === 'busy' ? 'busy' : 'idle'}
        />
      </SectionCard>

      {batch && batch.columns && batch.columns.length > 0 && (
        <SectionCard title='辨識結果'>
          <div className='flex flex-col gap-3'>
            <ResultRow label='檔案'>
              {batch.fileName}
              <span className='ml-2 text-xs font-normal text-neutral-mid'>{sizeLabel(batch.sizeBytes)}</span>
            </ResultRow>
            <ResultRow label='欄位對應' ok={columnsResolved}>
              {fieldSchema.groups.length} 個系統欄位中，{mappedCount} 個已對應{columnsResolved ? '' : '，請見下方欄位對應'}
            </ResultRow>
          </div>
        </SectionCard>
      )}

      <FieldMappingCard key={batch?.batchId} controller={controller} />

      <ConfirmDialog
        open={pendingFile !== null}
        onClose={() => {
          setPendingFile(null);
          setDropKey(k => k + 1);
        }}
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
    </>
  );
}
