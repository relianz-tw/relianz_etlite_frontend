/**
 * 匯入處理進度（階段式）。後端以 SSE 推送各階段進度，這裡先用假的計時器代替。
 * TODO: 後端 SSE 上線後，把 runMockProgress 換成 EventSource 訂閱；事件格式（階段代碼、百分比、錯誤）待後端確認，
 * 畫面只依賴下面的 ProgressState，不依賴事件細節。
 */
export interface ProgressState {
  /** 目前進行中的階段（0 起算）；等於 stages.length 表示全部完成 */
  current: number;
  /** 目前階段的完成百分比（0–100） */
  stagePercent: number;
  stages: string[];
}

/** 整體完成百分比：已完成的階段加上目前階段的進度，各階段平均分配 */
export function overallPercent({ current, stagePercent, stages }: ProgressState): number {
  if (current >= stages.length) return 100;
  return Math.floor(((current + stagePercent / 100) / stages.length) * 100);
}

export const PARSE_STAGES = ['讀取檔案', '辨識欄位', '切分傳票', '檢查借貸平衡', '對應會計科目', '分類帳簿與銀行交易'];
export const IMPORT_STAGES = ['建立子科目', '寫入日記帳', '寫入銷項與進項帳簿', '建立銀行交易'];

/** 每個階段約這麼久（毫秒）與更新間隔，僅供假資料模擬 */
const MOCK_STAGE_MS = 400;
const MOCK_TICK_MS = 80;

/** 依序推進各階段與百分比，全部完成後呼叫 onDone；回傳取消函式（元件卸載時呼叫） */
export function runMockProgress(stages: string[], onUpdate: (state: ProgressState) => void, onDone: () => void): () => void {
  let current = 0;
  let stagePercent = 0;
  onUpdate({ current, stagePercent, stages });
  const timer = window.setInterval(() => {
    stagePercent += (MOCK_TICK_MS / MOCK_STAGE_MS) * 100;
    if (stagePercent >= 100) {
      current += 1;
      stagePercent = 0;
    }
    onUpdate({ current, stagePercent: Math.floor(stagePercent), stages });
    if (current >= stages.length) {
      window.clearInterval(timer);
      onDone();
    }
  }, MOCK_TICK_MS);
  return () => window.clearInterval(timer);
}
