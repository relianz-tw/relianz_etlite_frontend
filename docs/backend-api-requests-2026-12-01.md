# 開帳流程後端需求（2026-12-01）

整理日期：2026-12-01。依 dev 環境（`https://dev.relianz.tw`）與 Apidog openapi（projectId 1214272）實測整理。
共四項，第 1 項擋住開發測試，優先度最高。

---

## 1. `POST /ael/initialization/complete` 請加「不刪草稿」開關

### 現況

這支會刪掉草稿並封存原件（見 `docs/後端需求-草稿儲存與原件座標.md` 第 7 行、`src/api/initializationDraft.ts` 檔頭註解）。
前端從頭到尾**沒有**呼叫過 `DELETE /ael/initialization/draft`，所以這個刪除行為前端擋不掉。

### 問題

開發與驗收需要反覆走完整條開帳流程。現在每走完一次草稿就沒了，下一次得從合約頁開始把
登記文件、13 份申報書、銀行帳戶全部重建一遍，一輪要花很久。

### 需求

| 項目 | 內容 |
|------|------|
| 參數 | `keepDraft`（query 或 body 皆可，boolean，預設 `false`） |
| 行為 | 帶 `true` 時只標記開帳完成，**草稿與原件原封不動** |
| 不帶／帶 false | 維持現行行為（刪草稿、封存原件） |

前端呼叫點：`src/features/initialization/components/steps/Step6Done.tsx`（進入完成頁時自動呼叫）。

---

## 2. `POST /ael/peit/cit/identify` 追加兩張表與 errorCode 0006

### 2-1. `data.forms[]` 由 14 張擴為 16 張

`GET /ael/peit/form/metadata` 已經有這兩份的欄位表（實測可取得），但 identify 的回應還沒有：

| formNo | formCode | formName | 欄位數 |
|--------|----------|----------|--------|
| 15 | `COMMERCIAL_TRANSCRIPT` | 商業登記抄本 | 20 |
| 16 | `INVOICE_PURCHASE_CERT` | 統一發票購票證 | 8 |

請在 `data.forms[]` 加入這兩筆，規則比照既有各表（沒辨識到則 `present=false`）。
openapi 的 `forms` 目前寫死 `minItems: 14 / maxItems: 14`，請一併更新。

前端已先做好相容：一律用 `formCode` 比對、找不到就顯示「這份檔案沒有辨識到…」的提示，
所以後端上線後前端不用改版就會生效。

### 2-2. `data.forms[].errorCode` 請補上 `0006`

目前 openapi 的 enum 是 `0003 / 0004 / 0019 / 0025 / 0029`。
依口頭說明，**metadata 規格類的錯誤會回 `0006`**，請補進 enum，並在 `errorMessage` 的說明裡
補上實際會出現的文案（前端是直接顯示後端的 `errorMessage`，所以文案要能給使用者看）。

另請確認：整支請求層級（HTTP 400、`data: null`）會不會也回 `0006`？若會，請一併補進
400 回應的 `errorCode` enum（目前是 `0002 / 0003 / 0004 / 0018 / 0019`）。

---

## 3. `GET /ael/peit/form/metadata` 參數說明文字有誤

`formNo` 的 description 有兩處與實測不符：

| # | 文件寫的 | 實測回傳 |
|---|----------|----------|
| 1 | 「文件編號 **1–14**」 | 實際支援到 **16** |
| 2 | 第 16 筆 formCode 寫 `COMPANY_REGISTRATION` | 實際是 `INVOICE_PURCHASE_CERT` |

（第 2 項看起來是從第 14 筆複製貼上時漏改。`data.formCode` 的說明也有同樣的重複。）

實測指令：

```
GET https://dev.relianz.tw/ael/peit/form/metadata?formNo=16&taxYear=114
→ {"success":true,"errorCode":"0000","data":{"formNo":16,"formCode":"INVOICE_PURCHASE_CERT",
   "formName":"統一發票購票證","taxType":4, ...}}
```

---

## 4. 公司登記事項表（formNo 14）請確認兩件事

實測 `formNo=14&taxYear=114` 回傳 97 個欄位，`formName` 為
**「公司登記事項表（股份有限公司變更登記表）」**、`officialFormCode` 為 `商1302`。

| # | 項目 | 請後端確認 |
|---|------|-----------|
| 1 | **有限公司適用哪一張？** | 表名寫明是「股份有限公司變更登記表」，但前端對有限公司也送 formNo 14。有限公司的登記事項表沒有股份、董監事結構也不同。是另有表單編號，還是 14 可共用、有限公司那些欄位留空即可？ |
| 2 | **年度** | 目前只有 114 年版，其他年度回 0004，所以前端寫死 114。後續會出 115 版嗎？若會，請先說一聲前端好改成跟著開帳年度走 |

前端目前用到的欄位碼（實測都存在，供後端改版時留意不要動）：

- 基本：`HDR_TAX_ID`、`NAME_ZH`、`ADDR`、`REPRESENTATIVE`、`HDR_PHONE`、`APPROVED_ON`
- 股本：`PAID_IN_CAPITAL`、`AUTHORIZED_CAPITAL`、`PAR_VALUE`、`TOTAL_SHARES`
- 董監事列（`sectionCode: OFFICERS`）：`ROW_TITLE`、`ROW_NAME`、`ROW_ID_NO`、`ROW_SHARES`、`ROW_ADDRESS`

---

## 附：前端這次一起做的事（不需後端配合）

- 商業登記抄本、統一發票購票證改為可辨識文件，辨識結果比照登記事項表往後帶
  （購票證的 `TAX_REG_NO` 正好補上封面「稅籍編號」目前無辨識來源的缺口）。
- 開帳流程在營所稅、營業稅各表之前加一頁說明頁。
- 文件備齊清單分「營所稅／營業稅」兩段顯示。
