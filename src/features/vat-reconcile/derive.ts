import type { VatCompareDiff, VatCompareResult } from '@/api/peit';

/** 營業稅雙月期別代碼（compare 的 cmsPhase 僅接受這六個） */
export const VAT_PHASES = [1, 3, 5, 7, 9, 11] as const;

/** 早於指定期別的期別：任務中心只處理「前期」，本期起由系統直接處理 */
export const phasesBefore = (phase: number): number[] => VAT_PHASES.filter(p => p < phase);

export type PeriodStatus = 'matched' | 'pending' | 'notFiled';

export type TaskKind = 'invoiceBook' | 'shortfall' | 'surplus' | 'review';

export interface ReconcileTask {
  id: string;
  kind: TaskKind;
  /** 需補登的交易面向；invoiceBook／review 沒有 */
  side?: 'out' | 'in';
  title: string;
  description: string;
  /** 剩餘金額（元，正數），直接取後端 delta 的絕對值，不在前端加總 */
  amount?: number;
  /** 不足時對應的稅金（元，正數），取後端稅額欄 delta 的絕對值；該欄無差額則不帶 */
  tax?: number;
}

export interface PeriodReconcile {
  status: PeriodStatus;
  formKind: string;
  diffs: VatCompareDiff[];
  tasks: ReconcileTask[];
}

/**
 * 各面向用來呈現「剩餘金額」的欄位碼（401／403 共用，見 GET /ael/peit/form/metadata formNo 11／12）。
 * 一律取後端已算好的合計欄位，避免前端自行加總。
 */
const OUT_AMOUNT_FIELD = 'OUT_SALES_GRAND_TOTAL';
/** 銷項稅金：401／403 共用的「應稅合計稅額(2)」，金額欄的銷售額總計沒有對應稅額欄故另指定 */
const OUT_TAX_FIELD = 'OUT_TAXABLE_TAX_SUM';
/** 進項各金額欄與其稅額欄（得扣抵進項合計－進貨及費用／固定資產的稅額） */
const IN_AMOUNT_FIELDS: { fieldCode: string; taxFieldCode: string; label: string }[] = [
  { fieldCode: 'IN_PURCHASE_AMT_SUM', taxFieldCode: 'IN_PURCHASE_TAX_SUM', label: '進貨及費用' },
  { fieldCode: 'IN_ASSET_AMT_SUM', taxFieldCode: 'IN_ASSET_TAX_SUM', label: '固定資產' },
];

/** 會產生補登／檢查任務的合計欄；這些欄都沒問題時才會落到 review（見 deriveReconcile 結尾） */
const TOTAL_FIELDS = [OUT_AMOUNT_FIELD, ...IN_AMOUNT_FIELDS.map(f => f.fieldCode)];

/** 差額容許誤差：IN_NONDEDUCT_RATIO 為小數，避免浮點雜訊被誤判成有差異 */
const DELTA_EPSILON = 1e-6;

export const hasDelta = (d: VatCompareDiff) => d.delta !== null && Math.abs(d.delta) > DELTA_EPSILON;

/** 比例欄位（0–1 小數）不是金額，不套用「申報書沒寫」的判斷，也不會以 NT$ 列在差額清單 */
const RATIO_FIELD = 'IN_NONDEDUCT_RATIO';

/**
 * 帳簿有金額、申報書該欄沒寫（filedValue 為 null）也算不符：此時後端 delta 為 null，
 * 以「申報書視為 0」得到差額＝帳簿金額，與 delta 的定義（invoiceValue − filedValue）一致。
 */
const isMissingInFiled = (d: VatCompareDiff) =>
  d.fieldCode !== RATIO_FIELD && d.filedValue === null && Math.abs(d.invoiceValue) > DELTA_EPSILON;

/** 該欄是否與申報書不符：有差額，或帳簿有金額但申報書沒寫 */
const isMismatch = (d: VatCompareDiff) => hasDelta(d) || isMissingInFiled(d);

/** 期別 → 「07–08 月」 */
export function phaseRangeLabel(phase: number): string {
  return `${String(phase).padStart(2, '0')}–${String(phase + 1).padStart(2, '0')} 月`;
}

/**
 * 依 compare 回傳推導該期狀態與待完成項目。
 * - filed 為 null：尚未上傳申報書，無從比對
 * - delta < 0：帳簿少於申報值，需補登；delta > 0：帳簿多於申報值，需檢查
 * @param bookCount 該期發票本數；僅在銷項不足時用來判斷是否要先建發票本
 */
export function deriveReconcile(result: VatCompareResult, bookCount: number): PeriodReconcile {
  const base = { formKind: result.formKind, diffs: result.diffs };
  if (result.filed === null) return { ...base, status: 'notFiled', tasks: [] };

  const diffOf = (fieldCode: string) => result.diffs.find(d => d.fieldCode === fieldCode);
  const tasks: ReconcileTask[] = [];

  const outDiff = diffOf(OUT_AMOUNT_FIELD);
  if (outDiff && hasDelta(outDiff)) {
    const amount = Math.abs(outDiff.delta as number);
    if ((outDiff.delta as number) < 0) {
      if (bookCount === 0) {
        tasks.push({
          id: 'invoiceBook',
          kind: 'invoiceBook',
          title: '您尚未有本期發票簿',
          description: '補登本期銷項發票前，需要先建立本期發票簿（字軌）。',
        });
      }
      const taxDiff = diffOf(OUT_TAX_FIELD);
      tasks.push({
        id: 'shortfall-out',
        kind: 'shortfall',
        side: 'out',
        title: '銷項發票不足',
        description: '申報的銷售額比帳簿多，請補登本期銷項發票。',
        amount,
        tax: taxDiff && hasDelta(taxDiff) ? Math.abs(taxDiff.delta as number) : undefined,
      });
    } else {
      tasks.push({
        id: 'surplus-out',
        kind: 'surplus',
        side: 'out',
        title: '帳簿銷項多於申報',
        description: '帳簿的銷售額比申報書多，請檢查是否重複登錄或期別錯置。',
        amount,
      });
    }
  }

  IN_AMOUNT_FIELDS.forEach(({ fieldCode, taxFieldCode, label }) => {
    const d = diffOf(fieldCode);
    if (!d || !hasDelta(d)) return;
    const amount = Math.abs(d.delta as number);
    const taxDiff = diffOf(taxFieldCode);
    if ((d.delta as number) < 0) {
      tasks.push({
        id: `shortfall-${fieldCode}`,
        kind: 'shortfall',
        side: 'in',
        title: `進項憑證不足（${label}）`,
        description: `申報的${label}金額比帳簿多，請補登本期進項憑證。`,
        amount,
        tax: taxDiff && hasDelta(taxDiff) ? Math.abs(taxDiff.delta as number) : undefined,
      });
    } else {
      tasks.push({
        id: `surplus-${fieldCode}`,
        kind: 'surplus',
        side: 'in',
        title: `帳簿進項多於申報（${label}）`,
        description: `帳簿的${label}金額比申報書多，請檢查是否重複登錄或期別錯置。`,
        amount,
      });
    }
  });

  // 有欄位不符、但沒有任何可對應到補登動作的合計欄差額。
  // 這裡刻意不逐欄列出「三聯式發票銷售額 +NT$109,000」這種清單——使用者測試顯示完全看不懂，
  // 也不知道該做什麼；改成一句結論加「查看比對表」，細節留給下方的比對表
  if (tasks.length === 0 && result.diffs.some(isMismatch)) {
    const mismatchCount = result.diffs.filter(isMismatch).length;
    // 合計欄沒有產生補登任務有兩種可能：真的相符，或申報書那欄根本沒填（delta 為 null），兩者說法不同
    const totalsMatch = TOTAL_FIELDS.every(code => {
      const d = diffOf(code);
      return !d || !isMismatch(d);
    });
    tasks.push({
      id: 'review',
      kind: 'review',
      title: totalsMatch ? '總金額相符，但發票分類和申報書不同' : '申報書有欄位沒有填金額',
      description: totalsMatch
        ? `這期的銷售總額與進貨總額都和申報書一致，不用補登交易；差別在於有 ${mismatchCount} 個細項欄位被歸到不同的發票種類。請對照下方比對表確認分類。`
        : `帳簿有金額、申報書上對應的欄位是空白，共 ${mismatchCount} 個欄位。請對照下方比對表確認，必要時重新上傳申報檔。`,
    });
  }

  return { ...base, status: tasks.length > 0 ? 'pending' : 'matched', tasks };
}

/** 該期是否需要查發票本數：只有「已寫入申報書且銷項帳簿少於申報」才會用到，其餘省一次 API */
export function needsBookCount(result: VatCompareResult): boolean {
  if (result.filed === null) return false;
  const d = result.diffs.find(x => x.fieldCode === OUT_AMOUNT_FIELD);
  return !!d && hasDelta(d) && (d.delta as number) < 0;
}
