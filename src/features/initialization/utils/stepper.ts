import type { StepperItem } from '@/components/ui/Stepper';
import type { ReportPageSpec } from '../reports/reportPages';
import { STEP, stepRank, type InitializationState } from '../state/initializationReducer';

/** 開帳精靈 Stepper 分組：內部有 1~12 共 12 個畫面（步驟 8 是逐頁報表），對外壓縮成 10 組顯示 */
export const INITIALIZATION_STEPPER_ITEMS: StepperItem[] = [
  { label: '合約' },
  { label: '付款資料' },
  { label: '登記資料' },
  { label: '營運狀況' },
  { label: '營所稅' },
  { label: '營業稅' },
  { label: '銀行帳戶' },
  { label: '日記帳' },
  { label: '確認' },
  { label: '完成' },
];

/**
 * 目前所在畫面 → Stepper 分組 index（0-based）。
 * 負責人頁（步驟 5）歸在營運狀況，營所稅開始頁（步驟 6）與封面／公司資料（步驟 7）歸在營所稅；
 * 步驟 8 要看目前這一頁：營業稅開始頁與 401／403 期別頁算營業稅，其餘算營所稅。
 * 未滿一年沒有營業稅頁，會從營所稅直接跳到確認，營業稅那格自然顯示為已完成。
 */
export function getStepperIndex(state: Pick<InitializationState, 'currentStep' | 'currentReportIndex' | 'reportPages'>): number {
  const { currentStep, currentReportIndex, reportPages } = state;
  if (currentStep <= STEP.TERMS) return 0;
  if (currentStep === STEP.PAYMENT) return 1;
  if (currentStep === STEP.REGISTRATION_DOCS) return 2;
  if (currentStep <= STEP.PARTNERS) return 3;
  if (currentStep === STEP.CIT_INTRO || currentStep === STEP.COMPANY) return 4;
  if (currentStep === STEP.REPORTS) return isVatPage(reportPages[currentReportIndex]) ? 5 : 4;
  if (currentStep === STEP.BANK_ACCOUNTS) return 6;
  if (currentStep === STEP.JOURNAL_IMPORT) return 7;
  if (currentStep === STEP.CONFIRM) return 8;
  return 9;
}

/** 營業稅那一組的頁面：開始頁與各期別頁 */
function isVatPage(spec: ReportPageSpec | undefined): boolean {
  return !!spec && (!!spec.period || spec.kind === 'vatIntro');
}

/** 營業稅那一組的進入點：有開始頁就從開始頁進，否則第一個期別頁 */
function vatEntryIndex(reportPages: InitializationState['reportPages']): number {
  return Math.max(0, reportPages.findIndex(isVatPage));
}

/**
 * Stepper 分組 index → 要跳去的畫面（該組的第一頁）。
 *
 * **只能跳到走到過的位置**（`canGoToStepGroup`）。步驟 2（付款資料）、4（營運狀況）、7（封面）
 * 按「下一頁」時還會做資料交接（填入封面與 state.company、凍結 reportPages、
 * 把封面欄位整理進 state.company），跳過沒走過的頁會略過這些交接，產生對不起來的資料；
 * 走到過的位置交接早就跑完了，往回或跳回去都不受影響。
 */
export function getStepEntry(
  groupIndex: number,
  state: Pick<InitializationState, 'reportPages' | 'operatingStatus'>,
): { step: number; reportIndex: number } {
  switch (groupIndex) {
    case 0:
      return { step: STEP.TERMS, reportIndex: 0 };
    case 1:
      return { step: STEP.PAYMENT, reportIndex: 0 };
    case 2:
      return { step: STEP.REGISTRATION_DOCS, reportIndex: 0 };
    case 3:
      return { step: STEP.OPERATING, reportIndex: 0 };
    case 4:
      // 營所稅那一組從開始頁進（開始頁是步驟 6、封面是步驟 7，其餘各表在步驟 8）；
      // 未滿一年沒走過開始頁，那一組就從公司資料頁進
      return { step: state.operatingStatus === 'over_one_year' ? STEP.CIT_INTRO : STEP.COMPANY, reportIndex: 0 };
    case 5:
      return { step: STEP.REPORTS, reportIndex: vatEntryIndex(state.reportPages) };
    case 6:
      return { step: STEP.BANK_ACCOUNTS, reportIndex: 0 };
    case 7:
      return { step: STEP.JOURNAL_IMPORT, reportIndex: 0 };
    case 8:
      return { step: STEP.CONFIRM, reportIndex: 0 };
    default:
      return { step: STEP.DONE, reportIndex: 0 };
  }
}

/**
 * 這一組能不能點。條件是該組的進入點不晚於走到過的最遠位置（maxVisited）：
 * 往回一定可以，往前只能回到自己走過的地方。完成頁之後整個流程結束，一律不給跳。
 */
export function canGoToStepGroup(
  groupIndex: number,
  state: Pick<InitializationState, 'currentStep' | 'currentReportIndex' | 'reportPages' | 'maxVisited' | 'operatingStatus'>,
): boolean {
  if (state.currentStep === STEP.DONE) return false;
  // 未滿一年沒有營業稅頁，那一格的進入點會落在營所稅的第一份報表，點了等於跳錯地方
  if (groupIndex === 5 && !state.reportPages.some(isVatPage)) return false;
  const entry = getStepEntry(groupIndex, state);
  if (stepRank(entry) > stepRank(state.maxVisited)) return false;
  // 同一組內跳沒有意義（營業稅組內換期別走期別卡片，不走步驟列）
  return groupIndex !== getStepperIndex(state);
}
