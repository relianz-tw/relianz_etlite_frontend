'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocument } from 'pdf-lib';
import { classifyRegistrationDocs } from '@/api/peit';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import SectionCard from '@/components/ui/SectionCard';
import Select from '@/components/ui/Select';
import { pdfToImages } from '@/lib/pdfToImages';
import { extractPages, openPdf } from '@/lib/splitPdf';
import { Loader2, TriangleAlert, Upload } from 'lucide-react';
import type { RegistrationDoc } from '../reports/registrationDocs';

/** 與後端認頁 API 的上限一致 */
const MAX_SIZE_MB = 14;
const MAX_PAGES = 50;

interface Draft {
  pdf: PDFDocument;
  /** 索引＝頁碼 − 1，值為文件代碼；空字串＝不使用這一頁 */
  assigned: string[];
  /** 認頁失敗；使用者仍可自己指定每一頁 */
  failed: boolean;
}

interface CombinedDocsUploadProps {
  docs: RegistrationDoc[];
  /** 已經有檔案的文件（key 為文件代碼），確認前提醒會被取代 */
  uploaded: Record<string, string>;
  disabled?: boolean;
  /** 使用者確認後，每一份拆好的檔案各呼叫一次 */
  onSplit: (docCode: string, file: File) => void;
}

/** 一次上傳全部登記文件：認出每一頁是哪份文件，使用者確認後拆成各自的 PDF */
export function CombinedDocsUpload({ docs, uploaded, disabled, onSplit }: CombinedDocsUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [splitting, setSplitting] = useState(false);
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => () => thumbs.forEach(url => URL.revokeObjectURL(url)), [thumbs]);

  const handlePick = async (file: File) => {
    setError('');
    if (!file.name.toLowerCase().endsWith('.pdf')) return setError('只支援 PDF，圖片請在下方逐份上傳');
    if (file.size > MAX_SIZE_MB * 1024 * 1024) return setError(`檔案超過 ${MAX_SIZE_MB}MB，請在下方逐份上傳`);
    setBusy(true);
    try {
      const pdf = await openPdf(file);
      const pageCount = pdf.getPageCount();
      if (pageCount > MAX_PAGES) throw new Error(`檔案超過 ${MAX_PAGES} 頁，請在下方逐份上傳`);
      const assigned = Array<string>(pageCount).fill('');
      const [result, images] = await Promise.all([
        classifyRegistrationDocs(file).catch(() => null),
        // 縮圖只是輔助，畫不出來不影響分類
        pdfToImages(file).catch(() => []),
      ]);
      for (const { docCode, pages } of result?.docs ?? []) {
        // 認出來但這間公司不需要的文件，畫面上沒有地方放，留給使用者決定
        if (!docs.some(doc => doc.code === docCode)) continue;
        for (const page of pages) if (page >= 1 && page <= pageCount) assigned[page - 1] = docCode;
      }
      setThumbs(images.map(image => URL.createObjectURL(image)));
      setDraft({ pdf, assigned, failed: !result });
    } catch (err) {
      setError(err instanceof Error ? err.message : '檔案讀取失敗');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setDraft(null);
    setThumbs([]);
  };

  const parts = docs.flatMap(doc => {
    const pages = (draft?.assigned ?? []).flatMap((code, index) => (code === doc.code ? [index + 1] : []));
    return pages.length > 0 ? [{ doc, pages }] : [];
  });
  const unusedCount = draft?.assigned.filter(code => !code).length ?? 0;
  const replaced = parts.filter(({ doc }) => uploaded[doc.code]).map(({ doc }) => doc.title);

  const handleConfirm = async () => {
    if (!draft) return;
    setSplitting(true);
    try {
      // 全部拆成功才交出去，避免只放進一半
      const files = await Promise.all(parts.map(({ doc, pages }) => extractPages(draft.pdf, pages, `${doc.title}.pdf`)));
      parts.forEach(({ doc }, index) => onSplit(doc.code, files[index]));
    } catch {
      setError('檔案拆分失敗，請在下方逐份上傳');
    } finally {
      setSplitting(false);
      close();
    }
  };

  return (
    <SectionCard>
      <div className='flex flex-col gap-3 nav:flex-row nav:items-center nav:justify-between'>
        <div className='flex min-w-0 flex-col gap-1'>
          <span className='text-sm font-medium text-neutral-dark'>一次上傳全部文件</span>
          <span className='text-xs text-neutral-mid'>
            全部掃描成一個 PDF 時可從這裡上傳，系統會認出每一頁是哪份文件，確認後拆開放到下方。{MAX_SIZE_MB}MB、{MAX_PAGES} 頁以內。
          </span>
        </div>
        <Button size='sm' icon={busy ? undefined : Upload} disabled={busy || disabled} onClick={() => inputRef.current?.click()} className='min-h-11 shrink-0 nav:min-h-0'>
          {busy && <Loader2 size={14} className='animate-spin' />}
          {busy ? '辨識中…' : '選擇 PDF'}
        </Button>
        <input
          ref={inputRef}
          type='file'
          accept='.pdf'
          aria-label='一次上傳全部文件'
          className='hidden'
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) handlePick(file);
            e.target.value = '';
          }}
        />
      </div>
      {error && (
        <p role='alert' className='mt-2 text-xs text-semantic-error'>
          {error}
        </p>
      )}

      <Modal open={!!draft} onClose={close} title='確認每一頁是哪份文件' widthClassName='max-w-[640px]' dismissible={!splitting}>
        {draft && (
          <div className='flex flex-col gap-4'>
            {draft.failed && <Notice>這次沒有辨識成功，請自行選擇每一頁是哪份文件。</Notice>}
            {!draft.failed && unusedCount > 0 && <Notice>有 {unusedCount} 頁沒有對應的文件，不會存檔。如果需要，請選擇是哪一份。</Notice>}
            <ul className='flex max-h-[50vh] flex-col divide-y divide-neutral-blue-gray/30 overflow-y-auto'>
              {draft.assigned.map((code, index) => (
                <li key={index} className='flex items-center gap-3 py-3 first:pt-0'>
                  {thumbs[index] && (
                    <a href={thumbs[index]} target='_blank' rel='noreferrer' title='在新分頁放大' className='shrink-0'>
                      {/* eslint-disable-next-line @next/next/no-img-element -- 來源是本地 object URL，next/image 無法最佳化 */}
                      <img src={thumbs[index]} alt={`第 ${index + 1} 頁`} className='h-20 w-16 rounded-md border border-neutral-blue-gray/30 object-contain' />
                    </a>
                  )}
                  <span className='w-16 shrink-0 text-sm text-neutral-dark'>第 {index + 1} 頁</span>
                  <Select
                    value={code}
                    disabled={splitting}
                    onValueChange={value => setDraft(prev => prev && { ...prev, assigned: prev.assigned.map((old, i) => (i === index ? value : old)) })}
                  >
                    <option value=''>不使用這一頁</option>
                    {docs.map(doc => (
                      <option key={doc.code} value={doc.code}>
                        {doc.title}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
            {replaced.length > 0 && <Notice>已上傳的「{replaced.join('」、「')}」會換成這次的檔案。</Notice>}
            <div className='flex items-center justify-end gap-3'>
              <Button variant='ghost' disabled={splitting} onClick={close}>
                取消
              </Button>
              <Button disabled={parts.length === 0 || splitting} onClick={handleConfirm}>
                {splitting ? '拆分中…' : `拆成 ${parts.length} 份文件`}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </SectionCard>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
      <TriangleAlert size={16} className='mt-0.5 shrink-0' />
      <p className='text-[13px] leading-relaxed'>{children}</p>
    </div>
  );
}
