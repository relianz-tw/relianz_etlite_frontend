'use client';

import { FileText, ListChecks, ScanLine } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import { StepPageHeader } from '@/components/initialization/StepPageHeader';
import { FORM_LIST, describePeriods, formatPeriodLabel, getCurrentOpenYear, isFormApplicable, resolveToday } from '../../reports';
import { useInitialization } from '../../state/InitializationContext';
import type { InitializationState } from '../../state/initializationReducer';

/**
 * 營所稅／營業稅的開始頁：先講接下來要做什麼、要準備哪些文件、怎麼操作，
 * 讓使用者知道自己進到新的一段，而不是在一長串表單裡繼續往下翻。
 *
 * 不佔步驟列的格子：營所稅這頁是該組的第一個畫面（STEP.CIT_INTRO），
 * 營業稅那頁則是逐頁清單裡的一張說明頁（ReportPageSpec.kind = 'vatIntro'）。
 */
export function TaxIntroPage({ taxType }: { taxType: 'cit' | 'vat' }) {
  const { state, dispatch } = useInitialization();
  const openYear = state.openYear ?? getCurrentOpenYear(resolveToday(state.simulatedDate));
  const nav = {
    onPrev: () => dispatch({ type: 'PREV_STEP' }),
    onNext: () => dispatch({ type: 'NEXT_STEP' }),
    nextLabel: taxType === 'cit' ? '開始填寫營所稅' : '開始填寫營業稅',
  };

  const content = taxType === 'cit' ? citContent(state, openYear) : vatContent(state);

  return (
    <>
      <StepPageHeader kicker={content.kicker} title={content.title} badges={content.badges} nav={nav}>
        <p className='text-sm leading-relaxed text-neutral-mid'>{content.summary}</p>
      </StepPageHeader>

      <SectionCard className='gap-5'>
        <IntroBlock icon={<FileText size={18} className='shrink-0 text-brand-blue' />} title='請先準備這些文件'>
          <ol className='flex flex-col gap-1.5'>
            {content.docs.map((doc, index) => (
              <li key={doc.label} className='flex items-start gap-2 text-[13px] text-neutral-dark'>
                <span className='w-5 shrink-0 text-right tabular-nums text-neutral-mid'>{index + 1}</span>
                <span className='min-w-0 flex-1'>
                  {doc.label}
                  {doc.note && <span className='text-neutral-mid'>（{doc.note}）</span>}
                </span>
              </li>
            ))}
          </ol>
          <p className='text-xs text-neutral-mid'>沒有的文件可以略過，後面每一頁也都能直接手動輸入。</p>
        </IntroBlock>

        <IntroBlock icon={<ScanLine size={18} className='shrink-0 text-brand-blue' />} title='怎麼操作'>
          <ol className='flex flex-col gap-2'>
            {OPERATION_STEPS.map((step, index) => (
              <li key={step} className='flex items-start gap-2 text-[13px] text-neutral-dark'>
                <span className='flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-blue/10 text-xs font-semibold text-brand-blue'>
                  {index + 1}
                </span>
                <span className='min-w-0 flex-1 leading-relaxed'>{step}</span>
              </li>
            ))}
          </ol>
        </IntroBlock>
      </SectionCard>
    </>
  );
}

/** 兩頁共用的操作說明；上傳與手填的入口在每一頁都一樣，所以文字也共用一份 */
const OPERATION_STEPS = [
  '上傳申報書的 PDF 或照片，系統會自動辨識並把數字填進欄位。一份檔案含多張表也沒關係，會各自對到自己那一頁。',
  '左右對照原件檢查數字，有錯直接在欄位上修改，改過的欄位會標記成手動調整。',
  '確認無誤按「下一頁」。沒有的文件可以留白跳過，最後的確認頁會再提醒你哪幾份還沒填。',
];

/** 說明區塊：標題一行（圖示＋文字），內容接在下面 */
function IntroBlock({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className='flex flex-col gap-3 rounded-md bg-surface-cream p-3 nav:p-4'>
      <span className='flex items-center gap-2 text-sm font-bold text-neutral-dark'>
        {icon}
        {title}
      </span>
      {children}
    </div>
  );
}

interface IntroContent {
  kicker: string;
  title: string;
  badges: string[];
  summary: string;
  /** note：名稱後面括號裡的補充，如「如有」「選填」 */
  docs: { label: string; note?: string }[];
}

/** 營所稅：要核對的各表依組織型態與設立年度增減（與 buildReportPages 同一套判斷） */
function citContent(state: InitializationState, openYear: number): IntroContent {
  const reportYear = openYear - 1;
  const docs = FORM_LIST.filter(
    form => form.taxType === 'cit' && isFormApplicable(form.formCode, state.orgType, { openYear, establishYear: state.establishYear })
  ).map(form => ({ label: form.title, note: form.optional ? '如有' : undefined }));

  return {
    kicker: '營所稅',
    title: '接下來核對營所稅結算申報書',
    badges: [`民國 ${reportYear} 年度`],
    summary: `接下來會一頁一頁呈現民國 ${reportYear} 年度營利事業所得稅結算申報書的各張表，從封面開始，共 ${docs.length} 份。每一頁都可以上傳文件快速帶入資料，也可以直接手動輸入。`,
    docs,
  };
}

/** 營業稅：期別由開帳基準日與今天算出（見 buildVatPeriods），所以文件清單就是各期的申報書 */
function vatContent(state: InitializationState): IntroContent {
  const periodPages = state.reportPages.filter(spec => spec.period);
  const docs = periodPages.map(spec => ({
    label: `${formatPeriodLabel(spec.period!.rocYear, spec.period!.phase)} 401 或 403 申報書`,
    note: spec.required ? undefined : '選填',
  }));

  return {
    kicker: '營業稅',
    title: '接下來核對營業稅申報書',
    badges: [`共 ${periodPages.length} 期`],
    summary: `營所稅的部分完成了。接下來要逐期核對營業稅申報書（${describePeriods(periodPages)}），每一期填 401 或 403 其中一種。進去之後頁面上方會有期別方塊，可以直接跳到任何一期。`,
    docs,
  };
}
