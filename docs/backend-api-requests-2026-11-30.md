# 郵遞區號查詢 API（GET /ael/tool/postal）請後端確認兩項

整理日期：2026-11-30。依 dev 環境（`https://dev.relianz.tw/ael/tool/postal`）實測。
前端已先做相容並上線使用（開帳流程的地址檢查），以下兩項請後端確認。

## 實測結果

```
GET https://dev.relianz.tw/ael/tool/postal?address=臺北市內湖區南京東路6段109號5樓
→ {"postal":"114","correct":true}
```

| 輸入 | 回應 |
|------|------|
| `臺北市內湖區南京東路6段109號5樓` | `{"postal":"114","correct":true}` |
| `台北市內湖區南京東路六段109號五樓` | `{"postal":"114","correct":true}` |
| `臺北市中山區南京西路10號十樓` | `{"postal":"104","correct":true}` |
| `內湖區南京東路6段109號`（缺縣市） | `{"postal":"","correct":false}` |
| 空字串 / 非地址字串 | `{"postal":"","correct":false}` |

寫法差異（臺／台、六段／6段、十樓／10樓、全形數字）後端都吃得下，這部分沒問題。

## 請確認

| # | 項目 | 現況 | 請後端 |
|---|------|------|--------|
| 1 | 回應信封 | 直接回 `{"postal":"114","correct":true}`，**沒有**其他端點的固定信封 `{ success, data, errorCode, message }` | 確認是刻意的還是漏了。目前前端不能用共用的 `apiFetch`（它讀不到 `success` 會一律 throw），改在 `src/api/postal.ts` 自己 fetch，並寫成「有信封也讀得到」，所以後端日後補上信封不會壞 |
| 2 | 郵遞區號碼數 | 只回 3 碼（行政區層級） | 確認是否能回 5 碼或 6 碼。3 碼只到行政區，無法區分同區不同路（「中山區南京西路10號」和「中山區南京東路1段3號」都是 104），前端目前得再自己做字串正規化比對（見 `src/features/initialization/utils/addressCompare.ts`）。若能回 5／6 碼，跨文件地址比對會可靠得多 |
