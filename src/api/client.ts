/**
 * 帳簿區後端 API 共用 fetch 封裝。
 * 所有回應皆包在固定信封 { success, data, errorCode, message } 中（見 docs/api/ledger-api.md 0.2 節），
 * 這裡統一拆封：成功回傳 data，失敗一律 throw ApiError（帶 errorCode／HTTP status），
 * 由呼叫端 catch 統一呼叫 getFriendlyErrorMessage(err)（見 @/lib/errors）轉為使用者可讀訊息後呈現，
 * 避免後端訊息中可能夾帶的技術字眼（欄位名稱、旗標等）直接外洩到畫面。
 * 網路失敗／回應非 JSON 時同樣包裝為 ApiError（'F0001'／'F0002'），避免原生錯誤直接外洩到畫面。
 */
import { ApiError } from '@/lib/errors';

// 後端已開放 CORS，統一直接打 NEXT_PUBLIC_API_BASE_URL（各環境 .env 檔設定，見 next.config.js 註解），
// 不再依賴 Next.js rewrite 代理；未設定時退回相對路徑，交由 rewrite（若有設定）轉發
// 匯出給少數不走固定信封的端點自行組網址使用（如 @/api/postal）
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  errorCode: string;
  /** 少數端點（如 /ael/onboarding/salary/insurance）信封欄位為小寫 errorcode，需相容讀取 */
  errorcode?: string;
  message: string;
}

/** 組出 query string，自動略過 undefined／空字串參數 */
export function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === '') return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

/** 發送請求並拆封固定信封，回傳整個信封物件（含 pagination 等額外欄位）；失敗一律 throw ApiError */
async function fetchEnvelope<E extends ApiEnvelope<unknown>>(path: string, init?: RequestInit): Promise<E> {
  let res: Response;
  // body 為 FormData（檔案上傳）時不可手動指定 Content-Type，需讓瀏覽器自動帶上 boundary，
  // 否則後端收到的 multipart 內容會因缺少 boundary 而無法解析
  const isFormData = init?.body instanceof FormData;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...init?.headers,
      },
    });
  } catch {
    // 斷網／CORS／DNS 等 fetch 本身失敗，無 HTTP 回應可言
    throw new ApiError('F0001', '網路連線失敗', 0);
  }

  // 後端固定回傳 JSON 信封（含失敗時），故不特別依賴 HTTP status 判斷成敗，
  // 僅在 body 非合法 JSON（如 500 回 HTML）時才需要仰賴 status 組出錯誤訊息
  let body: E;
  try {
    body = await res.json();
  } catch {
    throw new ApiError('F0002', `HTTP ${res.status} 回應非 JSON`, res.status);
  }

  const code = body.errorCode ?? body.errorcode;
  if (!body.success || code !== '0000') {
    throw new ApiError(code ?? '', body.message ?? '', res.status, body.data ?? undefined);
  }
  return body;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const body = await fetchEnvelope<ApiEnvelope<T>>(path, init);
  return body.data as T;
}

/**
 * 下載檔案端點（如 GET /ael/peit/vat/media）：成功時回檔案本體（非信封），失敗時才回 JSON 信封，
 * 故以 Content-Type 判斷：JSON 視為錯誤並照信封規則 throw ApiError，其餘回傳 Blob。
 */
export async function apiFetchFile(path: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new ApiError('F0001', '網路連線失敗', 0);
  }

  if (res.headers.get('Content-Type')?.includes('application/json')) {
    let body: ApiEnvelope<unknown>;
    try {
      body = await res.json();
    } catch {
      throw new ApiError('F0002', `HTTP ${res.status} 回應非 JSON`, res.status);
    }
    throw new ApiError(body.errorCode ?? body.errorcode ?? '', body.message ?? '', res.status);
  }
  if (!res.ok) throw new ApiError('F0002', `HTTP ${res.status}`, res.status);
  return res.blob();
}

/**
 * 少數端點（如 GET /ael/employee）分頁資訊 pagination 與 data 同級、不在 data 內，
 * 無法用 apiFetch 直接拆封取得，改用此函式取得整個信封物件。
 */
export async function apiFetchEnvelope<E extends ApiEnvelope<unknown>>(path: string, init?: RequestInit): Promise<E> {
  return fetchEnvelope<E>(path, init);
}
