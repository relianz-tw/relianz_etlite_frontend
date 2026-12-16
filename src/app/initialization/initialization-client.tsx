'use client';

import { isFillingStep, useInitialization } from '@/features/initialization/state/InitializationContext';
import { STEP, type InitializationState } from '@/features/initialization/state/initializationReducer';
import { DraftEntryDialog } from '@/features/initialization/components/DraftEntryDialog';
import { PartnersPage } from '@/features/initialization/components/PartnersPage';
import { RegistrationDocsPage } from '@/features/initialization/components/RegistrationDocsPage';
import { PaymentInfoPage } from '@/features/initialization/components/steps/PaymentInfoPage';
import { Step1Terms } from '@/features/initialization/components/steps/Step1Terms';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

function StepLoading() {
  return (
    <div className='flex justify-center py-16'>
      <Loader2 size={24} className='animate-spin text-brand-blue' />
    </div>
  );
}

const Step2Operating = dynamic(
  () => import('@/features/initialization/components/steps/Step2Operating').then(m => ({ default: m.Step2Operating })),
  { loading: StepLoading }
);
const Step3Cover = dynamic(
  () => import('@/features/initialization/components/steps/Step3Cover').then(m => ({ default: m.Step3Cover })),
  { loading: StepLoading }
);
const Step3CompanyInfo = dynamic(
  () => import('@/features/initialization/components/steps/Step3CompanyInfo').then(m => ({ default: m.Step3CompanyInfo })),
  { loading: StepLoading }
);
const TaxIntroPage = dynamic(
  () => import('@/features/initialization/components/steps/TaxIntroPage').then(m => ({ default: m.TaxIntroPage })),
  { loading: StepLoading }
);
const Step4Reports = dynamic(
  () => import('@/features/initialization/components/steps/Step4Reports').then(m => ({ default: m.Step4Reports })),
  { loading: StepLoading }
);
const BankAccountsPage = dynamic(
  () => import('@/features/initialization/components/BankAccountsPage').then(m => ({ default: m.BankAccountsPage })),
  { loading: StepLoading }
);
const JournalImportPage = dynamic(
  () => import('@/features/initialization/journal-import/JournalImportPage').then(m => ({ default: m.JournalImportPage })),
  { loading: StepLoading }
);
const Step5Confirm = dynamic(
  () => import('@/features/initialization/components/steps/Step5Confirm').then(m => ({ default: m.Step5Confirm })),
  { loading: StepLoading }
);
const Step6Done = dynamic(
  () => import('@/features/initialization/components/steps/Step6Done').then(m => ({ default: m.Step6Done })),
  { loading: StepLoading }
);

export function InitializationClient() {
  const { state, dispatch, ready, hasUnsavedChanges, hasRestorableDraft } = useInitialization();
  const { currentStep, currentReportIndex } = state;
  const searchParams = useSearchParams();
  const uuid = searchParams.get('uuid');
  // 開發測試入口（側欄「導入」）會帶 ?entry=ask，進場時問要接續還是重新開始。
  // 進來就把參數收下並從網址移除，所以只有「剛按下導入」的這一次會問：之後重新整理、按瀏覽器上一頁
  // 都不會再跳同一個視窗（流程的步驟記在 history.state，所以換網址時要原樣保留）
  const [entryAsk, setEntryAsk] = useState(false);
  useEffect(() => {
    if (searchParams.get('entry') !== 'ask') return;
    setEntryAsk(true);
    const url = new URL(window.location.href);
    url.searchParams.delete('entry');
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [searchParams]);
  // 有沒有草稿可接續要等還原完成才知道
  const askEntry = entryAsk && ready && hasRestorableDraft;

  // 登入機制上線前，userUuid 由 URL ?uuid= 帶入（見 /onboarding/payment/success 的「前往開帳設定」按鈕）
  useEffect(() => {
    if (uuid && uuid !== state.userUuid) {
      dispatch({ type: 'SET_USER_UUID', payload: uuid });
    }
  }, [uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  // 步驟切換時捲回頂部（InitializationLayout 的捲動層）
  useEffect(() => {
    const scroller = document.getElementById('initialization-scroll');
    if (scroller) scroller.scrollTop = 0;
  }, [currentStep, currentReportIndex]);

  // 正在填資料、且真的有還沒存上雲端的修改時，關閉分頁或重新整理前讓瀏覽器跳出「確定要離開」確認；
  // 合約與完成頁沒有待保存的內容，不攔。瀏覽器只會顯示內建文字，無法自訂。
  // 有沒有未儲存修改要在事件當下才算（剛按過儲存就不該再攔），所以在 handler 裡呼叫而不是放進 deps
  const hasUnsavedProgress = isFillingStep(currentStep);
  useEffect(() => {
    if (!hasUnsavedProgress) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedProgress, hasUnsavedChanges]);

  // 新分頁／換裝置要先等雲端草稿回來，避免先閃出第一步再跳到上次的進度
  if (!ready) return <StepLoading />;

  return (
    <>
      {askEntry && <DraftEntryDialog onClose={() => setEntryAsk(false)} />}
      {renderStep(currentStep, state.operatingStatus)}
    </>
  );
}

/** 步驟順序的權威定義見 initializationReducer 的「步驟導航邏輯」註解 */
function renderStep(currentStep: number, operatingStatus: InitializationState['operatingStatus']) {
  if (currentStep === STEP.TERMS) return <Step1Terms />;
  if (currentStep === STEP.PAYMENT) return <PaymentInfoPage />;
  if (currentStep === STEP.REGISTRATION_DOCS) return <RegistrationDocsPage />;
  if (currentStep === STEP.OPERATING) return <Step2Operating />;
  if (currentStep === STEP.PARTNERS) return <PartnersPage />;
  if (currentStep === STEP.CIT_INTRO) return <TaxIntroPage taxType='cit' />;
  // 尚未結算申報過沒有申報書，改填固定的公司資料表單；穩定經營一年以上沿用封面頁
  if (currentStep === STEP.COMPANY) return operatingStatus === 'over_one_year' ? <Step3Cover /> : <Step3CompanyInfo />;
  if (currentStep === STEP.REPORTS) return <Step4Reports />;
  if (currentStep === STEP.BANK_ACCOUNTS) return <BankAccountsPage />;
  if (currentStep === STEP.JOURNAL_IMPORT) return <JournalImportPage />;
  if (currentStep === STEP.CONFIRM) return <Step5Confirm />;
  if (currentStep === STEP.DONE) return <Step6Done />;

  return <Step1Terms />;
}
