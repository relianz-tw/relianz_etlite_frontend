/**
 * 日記帳匯入任務的進度追蹤（SSE）。
 * 不用瀏覽器的 EventSource：改用 fetch 讀串流，才能控制重連與取消。
 * 後端單次 SSE 連線約 150 秒會正常結束、任務結束後仍可重播最後的 done／error，
 * 所以這裡的做法是：串流結束（或斷線）就用 GET jobs/{id} 確認任務真實狀態，
 * 還沒結束就帶 Last-Event-ID 重連，以最後一次查到的任務狀態為準，不依賴事件內容判斷成敗。
 * 事件 data 欄位後端文件只明確給了 queued，其餘依需求文件寫成寬鬆解析（缺欄位就略過）。
 */
import { ApiError } from '@/lib/errors';
import { API_BASE_URL, buildQuery } from './client';
import { COMPANY_UUID } from './config';
import { getJob, type JobKind, type JournalJob } from './journalImport';

/** 畫面用的進度快照 */
export interface JobProgress {
  /** 各階段顯示文字 */
  stages: string[];
  /** 目前進行中的階段（0 起算） */
  current: number;
  /** 目前階段完成百分比（0–100） */
  stagePercent: number;
  /** 整體百分比（0–100），後端有給就用後端的 */
  overallPercent: number | null;
  /** 前面還有幾個任務在排隊；沒排隊為 0 */
  queuePosition: number;
  /** 不致命的提醒（任務會繼續跑） */
  warnings: string[];
}

/** 各種任務開始前先顯示的階段名稱；後端 stage 事件帶 label 時以後端為準 */
const DEFAULT_STAGES: Record<JobKind, string[]> = {
  detect: ['讀取檔案', '辨識欄位'],
  analyze: ['讀取檔案', '辨識欄位', '切分傳票', '檢查借貸平衡', '對應會計科目', '分類帳簿與銀行交易'],
  recognize: ['辨識會計科目'],
  confirm: ['寫入日記帳', '寫入銷項與進項帳簿', '建立銀行交易'],
  retry: ['寫入日記帳', '寫入銷項與進項帳簿', '建立銀行交易'],
};

export function initialProgress(kind: JobKind): JobProgress {
  return { stages: DEFAULT_STAGES[kind], current: 0, stagePercent: 0, overallPercent: null, queuePosition: 0, warnings: [] };
}

interface SseMessage {
  id: string | null;
  event: string;
  data: unknown;
}

const asNumber = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const asString = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const asRecord = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** 把一個 SSE 事件套到進度快照上，回傳新的快照 */
export function applyEvent(prev: JobProgress, message: SseMessage): JobProgress {
  const data = asRecord(message.data);
  switch (message.event) {
    case 'queued':
      return { ...prev, queuePosition: asNumber(data.queuePosition) ?? 0 };
    case 'stage': {
      const index = asNumber(data.stageIndex);
      const total = asNumber(data.stageTotal);
      const label = asString(data.label);
      const stages = [...prev.stages];
      if (index !== undefined && label) stages[index] = label;
      if (total !== undefined && stages.length > total) stages.length = total;
      return { ...prev, queuePosition: 0, stages, current: index ?? prev.current, stagePercent: 0 };
    }
    case 'progress':
      return {
        ...prev,
        queuePosition: 0,
        stagePercent: asNumber(data.stagePercent) ?? prev.stagePercent,
        overallPercent: asNumber(data.overallPercent) ?? prev.overallPercent,
      };
    case 'warning': {
      const text = asString(data.message);
      return text ? { ...prev, warnings: [...prev.warnings, text] } : prev;
    }
    default:
      return prev;
  }
}

/** 解析 SSE 文字串流：事件以空白行分隔，data 為 JSON（解析失敗時保留原字串） */
function parseChunk(buffer: string): { messages: SseMessage[]; rest: string } {
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  const messages: SseMessage[] = [];
  blocks.forEach(block => {
    let id: string | null = null;
    let event = 'message';
    const dataLines: string[] = [];
    block.split(/\r?\n/).forEach(line => {
      if (line.startsWith(':')) return; // 註解行
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'id') id = value;
      else if (field === 'event') event = value;
      else if (field === 'data') dataLines.push(value);
    });
    if (dataLines.length === 0 && event === 'message') return;
    const raw = dataLines.join('\n');
    let data: unknown = raw;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      // 非 JSON 就保留文字
    }
    messages.push({ id, event, data });
  });
  return { messages, rest };
}

/** 連一次 SSE，讀到連線結束為止；回傳最後收到的事件 id */
async function readEvents(jobId: string, lastEventId: string | null, signal: AbortSignal | undefined, onMessage: (message: SseMessage) => void): Promise<string | null> {
  const res = await fetch(`${API_BASE_URL}/ael/initialization/journal-import/jobs/${encodeURIComponent(jobId)}/events${buildQuery({ companyUuid: COMPANY_UUID })}`, {
    headers: { Accept: 'text/event-stream', ...(lastEventId ? { 'Last-Event-ID': lastEventId } : {}) },
    signal,
  });
  if (!res.ok || !res.body || !res.headers.get('Content-Type')?.includes('text/event-stream')) {
    // 失敗時後端回 JSON 信封
    const body = await res.json().catch(() => null);
    throw new ApiError(body?.errorCode ?? 'F0002', body?.message ?? `HTTP ${res.status}`, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let latest = lastEventId;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseChunk(buffer);
    buffer = parsed.rest;
    parsed.messages.forEach(message => {
      if (message.id) latest = message.id;
      onMessage(message);
    });
  }
  return latest;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });

/** 任務失敗時，從 job.error 組出 ApiError（欄位寬鬆讀取） */
function jobFailure(job: JournalJob, fallbackMessage: string): ApiError {
  const error = asRecord(job.error);
  return new ApiError(asString(error.errorCode) ?? '', asString(error.message) ?? fallbackMessage, 200, job.result ?? job.error ?? undefined);
}

interface WatchOptions {
  onProgress: (progress: JobProgress) => void;
  /** 收到 partial 事件（例如一批科目辨識完成），畫面可以先刷新 */
  onPartial?: () => void;
  signal?: AbortSignal;
}

/**
 * 追蹤任務直到結束：成功回傳最後的任務狀態；失敗／取消 throw ApiError（message 為後端白話中文）。
 * 呼叫端取消請傳 signal（會 throw AbortError，請自行略過）。
 */
export async function watchJob(job: JournalJob, { onProgress, onPartial, signal }: WatchOptions): Promise<JournalJob> {
  let progress = initialProgress(job.kind);
  onProgress(progress);
  let lastEventId: string | null = null;
  for (;;) {
    try {
      lastEventId = await readEvents(job.jobId, lastEventId, signal, message => {
        if (message.event === 'partial') onPartial?.();
        progress = applyEvent(progress, message);
        onProgress(progress);
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      // 串流失敗（斷線、代理切線）不算任務失敗，下面用狀態查詢確認
    }
    const latest = await getJob(job.jobId);
    if (latest.status === 'DONE') {
      onProgress({ ...progress, current: progress.stages.length, stagePercent: 0, overallPercent: 100, queuePosition: 0 });
      return latest;
    }
    if (latest.status === 'FAILED') throw jobFailure(latest, '處理失敗，請稍後再試');
    if (latest.status === 'CANCELLED') throw new ApiError('', '處理已取消', 200);
    await sleep(1500, signal);
  }
}
