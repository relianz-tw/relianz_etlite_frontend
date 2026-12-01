# 開帳流程後端需求

整理日期：2026-12-01
實測環境：dev（`https://dev.relianz.tw`）
API 文件：Apidog openapi，projectId 1214272

分成三區：

- **A. 要改程式的**（3 項，A-1 最擋人）
- **B. 想跟你們確認的**（3 項）
- **C. API 文件規格要補齊的**（5 項，只動 openapi，不用碰程式）

---

## A. 要改程式的

### A-1. `POST /ael/initialization/complete` 請加一個「不刪草稿」的開關

**現在會怎樣**

呼叫完這支，草稿和已上傳的原件會一起被刪掉。

**影響**

開發與驗收要反覆走完整條開帳流程。現在每走完一次草稿就沒了，下一輪得從合約頁開始，
把登記文件、13 份申報書、銀行帳戶全部重打一遍，一輪要花很久。

**想請你們做的**

加一個參數 `keepDraft`：

| 項目 | 內容 |
|------|------|
| 位置 | query 或 body 都可以 |
| 型別 | boolean，預設 `false` |
| 帶 `true` | 只標記開帳完成，**草稿與原件原封不動** |
| 不帶／帶 `false` | 維持現行行為（刪草稿、封存原件） |

**前端這邊**

沒辦法自己繞過：我們從頭到尾沒有呼叫過 `DELETE /ael/initialization/draft`，
刪除是這支 API 自己做的。前端呼叫點在進入完成頁時（`Step6Done`）。

---

### A-2. `POST /ael/peit/cit/identify` 的 `data.forms[]` 請從 14 張加到 16 張

**現在會怎樣**

`GET /ael/peit/form/metadata` 已經查得到這兩份的欄位表，但 identify 回傳的 `forms[]` 裡還沒有：

| formNo | formCode | 名稱 | 欄位數 |
|--------|----------|------|--------|
| 15 | `COMMERCIAL_TRANSCRIPT` | 商業登記抄本 | 20 |
| 16 | `INVOICE_PURCHASE_CERT` | 統一發票購票證 | 8 |

**想請你們做的**

把這兩筆加進 `data.forms[]`，規則比照既有各表（沒辨識到就 `present=false`）。

**前端這邊**

已經先做好相容：我們是用 `formCode` 去找，找不到就顯示「這份檔案沒有辨識到這份文件的資料」，
所以你們上線後前端不用改版就會生效。

這兩份文件對應到的畫面是開帳流程的「上傳登記文件」頁。辨識成功後前端會：

- 商業登記抄本 → 帶出商號名稱、統編、地址、負責人、核准設立日期、合夥人名單
- 統一發票購票證 → 帶出稅籍編號（這是申報書封面 `HDR_TAX_REG_NO` 唯一的辨識來源）、
  營業人名稱、負責人、營業地址

---

### A-3. identify 的 `errorCode` `0006` 要能實際回得出來

口頭有提到「metadata 規格類的錯誤會回 `0006`」，但目前實測還沒遇到過。
請確認這個行為已經上線；若還沒，請一併補上。

前端是把後端的 `errorMessage` **原樣顯示給使用者看**，所以文案請寫成一般人看得懂的中文。

> openapi 上的 enum 也要補，見 C-2、C-3。

---

## B. 想跟你們確認的

### B-1. 整支請求層級會不會也回 `0006`？

也就是 HTTP 400、`data: null` 的那種失敗。
會的話，400 回應的 `errorCode` enum 也要補上（目前是 `0002 / 0003 / 0004 / 0018 / 0019`）。

### B-2. 公司登記事項表（formNo 14）：有限公司要用哪一張？

實測 `formNo=14&taxYear=114` 回 97 個欄位，
`formName` 是「公司登記事項表（股份有限公司變更登記表）」、`officialFormCode` 是 `商1302`。

表名寫明是**股份有限公司**變更登記表，但前端對**有限公司**也是送 formNo 14。
有限公司的登記事項表沒有股份、董監事結構也不一樣。

請問是另有表單編號，還是 14 可以共用、有限公司沒有的欄位留空就好？

### B-3. 公司登記事項表會不會出 115 年版？

目前只有 114 年版，其他年度回 `0004`，所以前端把年度寫死成 114。
之後若要出 115 年版，請先說一聲，前端好改成跟著開帳年度走。

**順帶一提**，前端目前用到這張表的欄位碼（實測都在，之後改版請留意不要動到）：

- 基本：`HDR_TAX_ID`、`NAME_ZH`、`ADDR`、`REPRESENTATIVE`、`HDR_PHONE`、`APPROVED_ON`
- 股本：`PAID_IN_CAPITAL`、`AUTHORIZED_CAPITAL`、`PAR_VALUE`、`TOTAL_SHARES`
- 董監事列（`sectionCode: OFFICERS`）：`ROW_TITLE`、`ROW_NAME`、`ROW_ID_NO`、`ROW_SHARES`、`ROW_ADDRESS`

---

## C. API 文件規格要補齊的

**這一區只要改 openapi 文件，不用動程式。** 都是實測行為與文件寫的對不上，
或文件漏寫，會讓前端照文件寫出來的東西對不上實際回傳。

### C-1. `GET /ael/peit/form/metadata`：`formNo` 說明寫「1–14」，實際支援到 16

`formNo` 參數的 description 開頭寫「文件編號 1–14」，但後面列舉的項目有 16 筆，
實測 15、16 也都查得到。請改成「1–16」。

### C-2. `GET /ael/peit/form/metadata`：第 16 筆的 formCode 寫錯

description 的第 16 筆寫 `16,COMPANY_REGISTRATION,統一發票購票證`，
但實際回的 formCode 是 `INVOICE_PURCHASE_CERT`。

看起來是從第 14 筆（`14,COMPANY_REGISTRATION,公司登記事項表`）複製貼上時漏改。
`data.formCode` 的 description 裡也有同樣的重複
（`…／COMPANY_REGISTRATION／COMMERCIAL_TRANSCRIPT／COMPANY_REGISTRATION`，最後一個應為 `INVOICE_PURCHASE_CERT`）。

**查證方式**

```
GET https://dev.relianz.tw/ael/peit/form/metadata?formNo=16&taxYear=114

→ {
    "success": true,
    "errorCode": "0000",
    "data": {
      "formNo": 16,
      "formCode": "INVOICE_PURCHASE_CERT",
      "formName": "統一發票購票證",
      "officialFormCode": null,
      "taxYear": 114,
      "taxType": 4,
      "fields": [ ... 8 筆 ... ]
    }
  }
```

### C-3. `POST /ael/peit/cit/identify`：`forms` 的筆數三個地方各寫各的

同一支 API 的三處對不上：

| 位置 | 現在寫的 | 實際 |
|------|---------|------|
| 200 回應的 `data.forms` description | 「固定 16 張」 | 範例裡只有 13 筆 |
| 200 回應的範例 | 13 筆 | — |
| `ai=0` 那個 200 回應的 schema | `minItems: 14 / maxItems: 14` | 範例是 14 筆 |

A-2 上線後實際會是 16 張，請三處一起對齊（上下限直接拿掉也行）。

### C-4. `POST /ael/peit/cit/identify`：`data.forms[].errorCode` 的 enum 缺 `0006`

目前 enum 是 `0003 / 0004 / 0019 / 0025 / 0029`（加 `null`）。
請補上 `0006`，並在 `errorMessage` 的 description 裡補上這個碼實際會出現的文案範例
（其他碼都有寫，只有這個沒有）。

### C-5. `POST /ael/peit/cit/identify`：400 回應的 enum 可能也要補 `0006`

視 B-1 的答案而定。若整支請求層級也會回 `0006`，
400 回應的 `errorCode` enum（目前 `0002 / 0003 / 0004 / 0018 / 0019`）請一併補上。

---

## 附：前端這次已經做完、不需要你們配合的部分

列出來是讓你們知道前端已經到哪裡，不用等我們。

- 商業登記抄本、統一發票購票證已接成可辨識文件，等 A-2 上線就會生效
  （設定在 `src/features/initialization/reports/registrationForm.ts` 的 `IDENTIFIABLE_DOCS`）
- identify 的 `0006` 前端已經認得，會顯示後端給的 `errorMessage`
  （`src/api/peit.ts` 的 `getIdentifyErrorMessage`）
- 開帳流程在營所稅、營業稅各表之前各加了一頁說明頁
  （`src/features/initialization/components/steps/TaxIntroPage.tsx`）
- 文件備齊清單改成分「營所稅／營業稅」兩段顯示

A-1 的前端呼叫點：`src/features/initialization/components/steps/Step6Done.tsx`，
後端加上 `keepDraft` 之後那裡帶旗標即可（已留註解標記）。
