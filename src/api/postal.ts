/**
 * 依台灣地址查郵遞區號（GET /ael/tool/postal）。
 *
 * 這支端點直接回 `{ "postal": "114", "correct": true }`，沒有包其他端點的固定信封
 * `{ success, data, errorCode, message }`，所以不能用 apiFetch（它會因為讀不到 success 而一律 throw）。
 * 下方自行 fetch，並相容兩種格式：body 直接有 postal 就用 body，否則取 body.data，
 * 後端日後補上信封也不會壞。錯誤碼沿用 client.ts 的慣例（斷網 F0001、回應非 JSON F0002）。
 */
import { API_BASE_URL, buildQuery } from '@/api/client';
import { ApiError } from '@/lib/errors';

export interface PostalLookupResult {
  /** 郵遞區號，目前後端只回 3 碼（行政區層級）；查不到為空字串 */
  postal: string;
  /** 是否查到 */
  correct: boolean;
}

/** 查地址的郵遞區號；地址需含縣市與區，不完整時後端回 correct: false */
export async function lookupPostal(address: string): Promise<PostalLookupResult> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/ael/tool/postal${buildQuery({ address })}`);
  } catch {
    throw new ApiError('F0001', '網路連線失敗', 0);
  }

  let body: Partial<PostalLookupResult> & { data?: Partial<PostalLookupResult> | null };
  try {
    body = await res.json();
  } catch {
    throw new ApiError('F0002', `HTTP ${res.status} 回應非 JSON`, res.status);
  }

  const result = body.postal === undefined ? body.data : body;
  return { postal: result?.postal ?? '', correct: result?.correct ?? false };
}
