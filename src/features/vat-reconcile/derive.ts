import type { VatCompareDiff, VatCompareResult } from '@/api/peit';

/** 營業稅雙月期別代碼（compare 的 cmsPhase 僅接受這六個） */
export const VAT_PHASES = [1, 3, 5, 7, 9, 11] as const;

/** 早於指定期別的期別：任務中心只處理「前期」，本期起由系統直接處理 */
export const phasesBefore = (phase: number): number[] => VAT_PHASES.filter(p => p < phase);

export type PeriodStatus = 'matched' | 'pending' | 'notFiled';

export type TaskKind = 'invoiceBook' | 'mismatch' | 'review';

/** 差額方向：short＝帳簿少於申報書（需補登）；over＝帳簿多於申報書（需減少） */
export type TaskDirection = 'short' | 'over';

export interface ReconcileTask {
  id: string;
  kind: TaskKind;
  /** 已完成（該面向無差額）：清單仍保留此列並打勾，讓使用者看得出哪些已處理完 */
  done: boolean;
  /** mismatch 才有；done 時不帶 */
  direction?: TaskDirection;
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

interface CheckAspect {
  id: string;
  fieldCode: string;
  /** 對應的稅額欄（得扣抵進項合計／應稅合計稅額）；金額欄本身沒有稅額故另指定 */
  taxFieldCode: string;
  side: 'out' | 'in';
  pendingTitle: string;
  doneTitle: string;
}

/**
 * 三個固定檢查面向：待完成清單一律列出這三項，相符的打勾保留在畫面上，讓使用者看得出哪些已處理完。
 * 標題刻意不講「多於／不足」——使用者測試顯示看不懂方向，統一說「金額不符」，差在哪留給下方比對表。
 */
const CHECK_ASPECTS: CheckAspect[] = [
  {
    id: 'out',
    fieldCode: OUT_AMOUNT_FIELD,
    // 銷項稅金：401／403 共用的「應稅合計稅額(2)」
    taxFieldCode: 'OUT_TAXABLE_TAX_SUM',
    side: 'out',
    pendingTitle: '銷項金額與申報書不符',
    doneTitle: '銷項已與申報書相符',
  },
  {
    id: 'in-purchase',
    fieldCode: 'IN_PURCHASE_AMT_SUM',
    taxFieldCode: 'IN_PURCHASE_TAX_SUM',
    side: 'in',
    pendingTitle: '進項金額與申報書不符（進貨及費用）',
    doneTitle: '進項（進貨及費用）已相符',
  },
  {
    id: 'in-asset',
    fieldCode: 'IN_ASSET_AMT_SUM',
    taxFieldCode: 'IN_ASSET_TAX_SUM',
    side: 'in',
    pendingTitle: '進項金額與申報書不符（固定資產）',
    doneTitle: '進項（固定資產）已相符',
  },
];

/** 不符時共用的說明：細節一律交給比對表，不在這裡解釋方向 */
const MISMATCH_DESCRIPTION = '帳簿與申報書的金額不一致，請查看下方比對表確認差異。';

/** 會產生補登／檢查任務的合計欄；這些欄都沒問題時才會落到 review（見 deriveReconcile 結尾） */
const TOTAL_FIELDS = CHECK_ASPECTS.map(a => a.fieldCode);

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
 * - 三個檢查面向一律各產一筆任務：無差額標 done（畫面打勾），有差額才帶金額與方向
 * @param bookCount 該期發票本數；僅在銷項不足時用來判斷是否要先建發票本
 */
export function deriveReconcile(result: VatCompareResult, bookCount: number): PeriodReconcile {
  const base = { formKind: result.formKind, diffs: result.diffs };
  if (result.filed === null) return { ...base, status: 'notFiled', tasks: [] };

  const diffOf = (fieldCode: string) => result.diffs.find(d => d.fieldCode === fieldCode);
  const tasks: ReconcileTask[] = [];

  // 發票簿（字軌）是補登銷項發票的前置步驟，一律列出；建好之後打勾留在清單上，
  // 使用者才對得出自己已經做過哪幾步
  tasks.push({
    id: 'invoiceBook',
    kind: 'invoiceBook',
    done: bookCount > 0,
    title: bookCount > 0 ? '本期發票簿已建立' : '您尚未有本期發票簿',
    description: bookCount > 0 ? '' : '補登本期銷項發票前，需要先建立本期發票簿（字軌）。',
  });

  CHECK_ASPECTS.forEach(aspect => {
    const d = diffOf(aspect.fieldCode);
    // 該申報書沒有這個合計欄（compare 沒回）：沒有東西可檢查，不列出空項目
    if (!d) return;

    if (!hasDelta(d)) {
      tasks.push({ id: aspect.id, kind: 'mismatch', done: true, side: aspect.side, title: aspect.doneTitle, description: '' });
      return;
    }

    const delta = d.delta as number;
    const direction: TaskDirection = delta < 0 ? 'short' : 'over';
    const taxDiff = diffOf(aspect.taxFieldCode);
    tasks.push({
      id: aspect.id,
      kind: 'mismatch',
      done: false,
      direction,
      side: aspect.side,
      title: aspect.pendingTitle,
      description: MISMATCH_DESCRIPTION,
      amount: Math.abs(delta),
      tax: taxDiff && hasDelta(taxDiff) ? Math.abs(taxDiff.delta as number) : undefined,
    });
  });

  // 合計欄都相符、但細項欄位不符：沒有可對應到補登動作的差額。
  // 這裡刻意不逐欄列出「三聯式發票銷售額 +NT$109,000」這種清單——使用者測試顯示完全看不懂，
  // 也不知道該做什麼；改成一句結論加「查看比對表」，細節留給下方的比對表
  if (tasks.every(t => t.done) && result.diffs.some(isMismatch)) {
    const mismatchCount = result.diffs.filter(isMismatch).length;
    // 合計欄沒有產生補登任務有兩種可能：真的相符，或申報書那欄根本沒填（delta 為 null），兩者說法不同
    const totalsMatch = TOTAL_FIELDS.every(code => {
      const d = diffOf(code);
      return !d || !isMismatch(d);
    });
    tasks.push({
      id: 'review',
      kind: 'review',
      done: false,
      title: totalsMatch ? '總金額相符，但發票分類和申報書不同' : '申報書有欄位沒有填金額',
      description: totalsMatch
        ? `這期的銷售總額與進貨總額都和申報書一致，不用補登交易；差別在於有 ${mismatchCount} 個細項欄位被歸到不同的發票種類。請對照下方比對表確認分類。`
        : `帳簿有金額、申報書上對應的欄位是空白，共 ${mismatchCount} 個欄位。請對照下方比對表確認，必要時重新上傳申報檔。`,
    });
  }

  // 全部打勾（或根本沒有可檢查的欄位）就是相符；此時畫面走綠卡，不渲染這份清單
  const pending = tasks.some(t => !t.done);
  return { ...base, status: pending ? 'pending' : 'matched', tasks: pending ? tasks : [] };
}

/**
 * 該期是否需要查發票本數：待完成清單一律列出發票簿那一步（完成打勾），所以只要有申報書就要查；
 * 尚未申報的期別不比對，省一次 API
 */
export function needsBookCount(result: VatCompareResult): boolean {
  return result.filed !== null;
}
