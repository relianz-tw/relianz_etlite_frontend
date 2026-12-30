'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { useInitialization } from '../state/InitializationContext';
import { useRegistrationFiles } from '../hooks/useRegistrationFiles';
import { syncDocValues, useRegistrationIdentify } from '../hooks/useRegistrationIdentify';
import { PARTNERSHIP_AGREEMENT_CODE, classifyEntity, inferOrgType, registrationDocsFor } from '../reports/registrationDocs';
import { IDENTIFY_MAX_SIZE_MB, ORG_TYPE_LABEL, getIdentifiableDoc, missingRequiredKeys } from '../reports';
import { CombinedDocsUpload } from './CombinedDocsUpload';
import { MismatchAlert } from './MismatchAlert';
import { RegistrationSummaryCard } from './RegistrationSummaryCard';
import { FilePreviewModal } from './UploadedFilePreview';
import { StepPageHeader } from '@/components/initialization/StepPageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { CircleCheck, Eye, FileText, Loader2, Trash2, TriangleAlert, Upload } from 'lucide-react';

/** 與辨識 API 的上限一致（IDENTIFY_MAX_SIZE_MB），登記事項表才不會傳得進來卻辨識不了 */
const MAX_SIZE_MB = IDENTIFY_MAX_SIZE_MB;

const KIND_LABEL = { company: '公司', business: '商號' } as const;

/** 登記文件上傳頁（付款資料的下一步）：每項可上傳 PDF 或圖片，也可以一次上傳合併檔再拆開 */
export function RegistrationDocsPage() {
  const { state, dispatch } = useInitialization();
  const identify = useRegistrationIdentify();
  const files = useRegistrationFiles();
  const [preview, setPreview] = useState<File | null>(null);
  // 公司或商號由付款資料的公司名稱判斷；判斷不出來（沒有名稱）就讓使用者自己選公司型態
  const nameKind = classifyEntity(state.payment.companyName);
  const chosenKind = !state.orgType ? null : state.orgType === 'share' || state.orgType === 'limited' ? 'company' : 'business';
  const kind = nameKind ?? chosenKind;
  const isShare = nameKind ? state.payment.companyName.includes('股份有限公司') : state.orgType === 'share';
  // 股東名簿只有股份有限公司要，判準與 inferOrgType 一樣看公司名稱
  const docs = registrationDocsFor(kind, state.registrationFiles, isShare);

  // 還沒選公司型態時列的是兩類文件的聯集，標必填會誤導（公司不需要商業抄本），所以只有判定出來才標
  const showMarks = !!kind;
  const requiredDocs = docs.filter(doc => !doc.optional);
  const requiredReady = requiredDocs.filter(doc => state.registrationFiles[doc.code]).length;
  const optionalPending = docs.filter(doc => doc.optional && !state.registrationFiles[doc.code]).length;
  // 必填與選填分開數，與步驟 4 的文件備齊清單同一套講法
  const countText =
    requiredReady === requiredDocs.length && optionalPending === 0
      ? '文件已全部備齊'
      : optionalPending > 0
        ? `必填 ${requiredReady} / ${requiredDocs.length} 份已上傳・另有 ${optionalPending} 份選填未傳`
        : `必填 ${requiredReady} / ${requiredDocs.length} 份已上傳`;

  // 付款資料有的欄位先帶進可辨識文件（只補空白）；刪除文件後也會重新帶入
  useEffect(() => {
    for (const doc of docs) {
      const spec = getIdentifiableDoc(doc.code);
      if (!spec) continue;
      for (const [key, from] of Object.entries(spec.fromPayment)) {
        const value = state.payment[from].trim();
        if (!value || (state.reports[spec.formCode]?.fields[key]?.value ?? '') !== '') continue;
        dispatch({ type: 'SET_REPORT_FIELD', payload: { reportId: spec.formCode, key, value } });
      }
    }
    // docs 每次 render 都是新陣列；依賴列出清空欄位的來源即可（只在進頁與換文件時帶，手動清空不會被立刻填回）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, isShare, state.registrationFiles]);

  // 必填只看這一類清單本身（另一類補進來的已上傳文件不擋）
  const mustDocs = kind ? registrationDocsFor(kind, {}, isShare).filter(doc => !doc.optional) : [];
  const missingFiles = mustDocs.filter(doc => !state.registrationFiles[doc.code]).length;
  const incompleteDoc = mustDocs.find(doc => {
    const spec = getIdentifiableDoc(doc.code);
    return !!spec && missingRequiredKeys(spec, state.reports).length > 0;
  });
  const recognizingAny = docs.some(doc => identify.stateOf(doc.code).status === 'recognizing');
  const blockedHint = !kind
    ? '請先選擇公司型態'
    : missingFiles > 0 ? `還有 ${missingFiles} 份必填文件未上傳` : incompleteDoc ? `「${incompleteDoc.title}」還有必填欄位未填` : undefined;

  const handleNext = () => {
    // 沒動過的預帶值還沒寫到封面與公司資料，離開前補上（只補空白）
    for (const doc of docs) {
      const spec = getIdentifiableDoc(doc.code);
      const report = spec && state.reports[spec.formCode];
      if (!spec || !report) continue;
      const toValues = (row: typeof report.fields) => Object.fromEntries(Object.entries(row).map(([key, field]) => [key, field.value]));
      syncDocValues(spec, toValues(report.fields), report.rows.map(toValues), state, dispatch, true);
    }
    dispatch({ type: 'NEXT_STEP' });
  };

  const nav = {
    onPrev: () => dispatch({ type: 'PREV_STEP' }),
    onNext: handleNext,
    nextLabel: '下一頁',
    nextDisabled: !!blockedHint || recognizingAny,
    hint: blockedHint,
  };

  /** 合夥契約有沒有上傳會改變商號的組織型態預選（公司名稱判得出公司時，推論結果與它無關） */
  const inferFromFiles = (hasPartnershipAgreement: boolean) =>
    dispatch({ type: 'INFER_ORG_TYPE', payload: inferOrgType(state.payment.companyName, hasPartnershipAgreement) });

  const handlePick = (docCode: string, file: File) => {
    files.attach(docCode, file);
    // 不是可辨識的文件時 run 會直接略過
    identify.run(docCode, file);
    if (docCode === PARTNERSHIP_AGREEMENT_CODE) inferFromFiles(true);
  };

  const handlePreview = async (docCode: string) => {
    try {
      setPreview(await files.open(docCode));
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, '檔案讀取失敗，請稍後再試'));
    }
  };

  return (
    <>
      <StepPageHeader kicker='登記資料' title='上傳登記文件' badges={['客戶提供']} nav={nav}>
        <p className='text-sm text-neutral-mid'>
          請上傳下列最新登記文件，供事務所核對公司（行號）資料。檔案格式 PDF（{MAX_SIZE_MB}MB 以內）或圖片，圖片會自動壓縮。
          其中登記事項表、商業抄本與統一發票購票證上傳後會自動辨識並帶入欄位，董監事（合夥人）名單與稅籍編號會帶入後面的頁面。
        </p>
        {!nameKind && (
          <div className='flex flex-col gap-2 rounded-md bg-surface-cream p-3'>
            <p className='text-[13px] text-neutral-mid'>無法從公司名稱判斷型態，請選擇公司型態，下方會列出需要的文件。</p>
            <SegmentedControl
              fit
              // 還沒選時給空字串，四個選項都不亮
              value={state.orgType ?? ''}
              options={(Object.entries(ORG_TYPE_LABEL) as [string, string][]).map(([value, label]) => ({ value, label }))}
              onChange={value => dispatch({ type: 'SET_ORG_TYPE', payload: value as keyof typeof ORG_TYPE_LABEL })}
            />
          </div>
        )}
        {/* 依公司名稱判定公司或商號，決定下面列哪幾份文件；判定結果與修正入口收在同一塊，見 DESIGN.md「情境摘要區塊」 */}
        {nameKind && (
          <div className='flex flex-col gap-3 rounded-md bg-surface-cream p-3'>
            <p className='text-[13px] text-neutral-mid'>
              依公司名稱<span className='font-bold text-neutral-dark'>「{state.payment.companyName}」</span>
              列出<span className='font-bold text-neutral-dark'>{KIND_LABEL[nameKind]}</span>需要的文件。名稱有誤請回上一頁修改。
            </p>
            {/* 獨資與合夥從名稱分不出來，唯一的判準是最下面那份合夥契約 */}
            {nameKind === 'business' && (
              <p className='text-[13px] text-neutral-mid'>
                目前視為<span className='font-bold text-neutral-dark'>{ORG_TYPE_LABEL[state.orgType === 'partnership' ? 'partnership' : 'sole']}</span>
                。合夥請上傳最下方的「最新合夥契約」，上傳後會改為合夥商號。
              </p>
            )}
          </div>
        )}
        {showMarks && <p className='text-[13px] font-medium text-neutral-dark'>{countText}</p>}
      </StepPageHeader>
      <CombinedDocsUpload docs={docs} uploaded={state.registrationFiles} disabled={recognizingAny} onSplit={handlePick} />
      <SectionCard>
        <div className='flex flex-col divide-y divide-neutral-blue-gray/30'>
          {docs.map(doc => {
            // 三份可辨識文件各自有自己的辨識狀態與摘要卡，不互相干擾
            const spec = doc.identifiable ? getIdentifiableDoc(doc.code) : undefined;
            const docState = identify.stateOf(doc.code);
            const recognizing = docState.status === 'recognizing';
            const conflictRows = identify.conflictsOf(doc.code);
            return (
              <DocRow
                key={doc.code}
                title={doc.title}
                hint={doc.hint ?? (showMarks && doc.optional ? '沒有這份文件可以不傳。' : undefined)}
                required={showMarks ? !doc.optional : undefined}
                fileName={state.registrationFiles[doc.code]}
                recognizing={recognizing}
                saveError={files.errorOf(doc.code)}
                onPreview={files.canPreview(doc.code) ? () => handlePreview(doc.code) : undefined}
                onPick={file => handlePick(doc.code, file)}
                onClear={() => {
                  files.remove(doc.code);
                  // 連同辨識結果一併丟棄，卡片才不會留著一份沒有來源的資料；已帶到後面頁面的值不回收
                  if (spec) {
                    dispatch({ type: 'CLEAR_REPORT', payload: { reportId: spec.formCode } });
                    identify.clear(doc.code);
                  }
                  if (doc.code === PARTNERSHIP_AGREEMENT_CODE) inferFromFiles(false);
                }}
                extra={
                  spec && (
                    <>
                      {docState.message && (
                        <p className={`flex items-start gap-1.5 text-xs ${docState.status === 'error' ? 'text-semantic-error' : 'text-semantic-warm-dark'}`}>
                          <TriangleAlert size={14} className='mt-0.5 shrink-0' />
                          <span>{docState.message}</span>
                        </p>
                      )}
                      {conflictRows.length > 0 && (
                        <MismatchAlert
                          title={`這份文件有${conflictRows.length > 1 ? '幾個' : '一個'}地方跟原本的資料不一樣，請確認是不是傳錯文件：`}
                          rows={conflictRows}
                          note='欄位已改用文件上的內容，如有誤可直接修改。'
                        />
                      )}
                      <RegistrationSummaryCard spec={spec} uploaded={!!state.registrationFiles[doc.code]} />
                    </>
                  )
                }
              />
            );
          })}
        </div>
      </SectionCard>
      <FilePreviewModal file={preview} onClose={() => setPreview(null)} />
    </>
  );
}

interface DocRowProps {
  title: string;
  /** 標題下方的補充說明（如合夥契約只有合夥才要傳） */
  hint?: string;
  /** 必填／選填徽章；還判斷不出公司或商號時不給，不顯示徽章 */
  required?: boolean;
  fileName?: string;
  /** 辨識中：檔名位置改顯示進度，按鈕暫時停用 */
  recognizing?: boolean;
  /** 檔案沒存到雲端的原因；空字串代表沒有問題 */
  saveError?: string;
  /** 有檔案本體可看才給（舊草稿只有檔名） */
  onPreview?: () => void;
  onPick: (file: File) => void;
  onClear: () => void;
  /** 接在這一列下方的內容（如登記事項表的辨識摘要卡） */
  extra?: ReactNode;
}

function DocRow({ title, hint, required, fileName, recognizing, saveError, onPreview, onPick, onClear, extra }: DocRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className='flex flex-col gap-3 py-4 first:pt-0 last:pb-0'>
      <div className='flex flex-col gap-2 nav:flex-row nav:items-center nav:justify-between'>
        <div className='flex min-w-0 items-center gap-3'>
          {recognizing ? (
            <Loader2 size={20} className='shrink-0 animate-spin text-brand-blue' />
          ) : saveError ? (
            <TriangleAlert size={20} className='shrink-0 text-semantic-error' />
          ) : fileName ? (
            <CircleCheck size={20} className='shrink-0 text-semantic-success' />
          ) : (
            <FileText size={20} className='shrink-0 text-neutral-mid' />
          )}
          <div className='flex min-w-0 flex-col'>
            {/* 必填／選填徽章與期別卡片同一套（Badge tone info／neutral） */}
            <span className='flex flex-wrap items-center gap-2'>
              <span className='text-sm font-medium text-neutral-dark'>{title}</span>
              {required !== undefined && <Badge tone={required ? 'info' : 'neutral'}>{required ? '必填' : '選填'}</Badge>}
            </span>
            {hint && <span className='text-xs text-neutral-mid'>{hint}</span>}
            <span className={`truncate text-xs ${fileName ? 'text-neutral-dark' : 'text-neutral-mid'}`}>
              {recognizing ? `辨識中…${fileName ?? ''}` : fileName ?? '尚未上傳'}
            </span>
          </div>
        </div>
        <div className='flex shrink-0 gap-2'>
          {fileName && onPreview && (
            <Button variant='ghost' size='sm' icon={Eye} onClick={onPreview} className='min-h-11 nav:min-h-0'>
              預覽
            </Button>
          )}
          {fileName && (
            <Button variant='ghost' size='sm' icon={Trash2} disabled={recognizing} onClick={onClear} className='min-h-11 nav:min-h-0'>
              刪除
            </Button>
          )}
          <Button variant='outline' size='sm' icon={Upload} disabled={recognizing} onClick={() => inputRef.current?.click()} className='min-h-11 nav:min-h-0'>
            {fileName ? '更換檔案' : '選擇檔案'}
          </Button>
        </div>
        <input
          ref={inputRef}
          type='file'
          accept='.pdf,image/*'
          className='hidden'
          disabled={recognizing}
          onChange={e => {
            const file = e.target.files?.[0];
            // 圖片送出前會壓縮，大小留到壓縮後再檢查；瀏覽器對 HEIC 常給空的 type，所以只認 PDF
            const isPdf = !!file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
            if (file && (!isPdf || file.size <= MAX_SIZE_MB * 1024 * 1024)) onPick(file);
            e.target.value = '';
          }}
        />
      </div>
      {saveError && (
        <p role='alert' className='text-xs text-semantic-error'>
          {saveError}
        </p>
      )}
      {extra}
    </div>
  );
}
