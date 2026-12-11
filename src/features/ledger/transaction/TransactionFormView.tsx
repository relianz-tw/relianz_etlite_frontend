'use client';

import { identifyInvoiceOne } from '@/api/invoice';
import {
  createPayable,
  createPayableAllowance,
  createReceivable,
  createReceivableAllowance,
  fetchDailyDetail,
  fetchEntryDetail,
  fetchEntryRevisions,
  reverseSummarySettle,
  updatePayable,
  updateReceivable,
} from '@/api/ledger';
import { listChannelRules } from '@/api/channelRules';
import { listInvoiceBooks } from '@/api/invoiceBook';
import { filterOfficialSubjects } from '@/api/subjects';
import type {
  CreateAllowanceBody,
  CreatePayableBody,
  CreateReceivableBody,
  DailyDetailLineDto,
  EntryDetailAllowanceDto,
  EntryDetailEntryDto,
  EntryDetailSettleEventDto,
  LedgerEntryRevision,
} from '@/api/types';
import { deletePurchaseInvoice, voidSalesInvoice } from '@/api/vat';
import { listVendors } from '@/api/vendors';
import Button, { buttonClassName } from '@/components/ui/Button';
import JournalCard from '@/components/ui/JournalCard';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { parseInvoicePeriodValue, phaseToDateRange } from '@/lib/invoicePeriod';
import { ChevronLeft, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import VoidConfirmDialog from '../components/VoidConfirmDialog';
import type { Side } from '../types';
import { appendReturnQuery, resolveLedgerBackHref } from '../urlState';
import type { TransactionBackTarget } from '../urlState';
import AllowanceCreateDialog from './components/AllowanceCreateDialog';
import SettlementEditDialog from './components/SettlementEditDialog';
import SettlementReverseConfirmModal from './components/SettlementReverseConfirmModal';
import TransactionAllowanceListCard from './components/TransactionAllowanceListCard';
import TransactionMetaCard from './components/TransactionMetaCard';
import TransactionOriginCard from './components/TransactionOriginCard';
import TransactionRevisionsCard from './components/TransactionRevisionsCard';
import TransactionSettlementStatus from './components/TransactionSettlementStatus';
import VoucherUpload from './components/VoucherUpload';
import { applyIdentification } from './identification';
import { useSettleEventOrigins } from './settleEventOrigins';
import { buildTradeUpdateBody, EMPTY_TRANSACTION_FORM, formatYmd, mapInvoiceDetailToForm, resolveExpenseCategory, VOUCHER_KIND_MAP, VOUCHER_TYPES } from './data';
import type { TransactionFormState, TransactionMode } from './types';

interface TransactionFormViewProps {
  mode: TransactionMode;
  side: Side;
  transactionId?: string;
  returnQuery?: string;
  /**
   * 新增銷項時預選的發票期間（`${民國年}-${期別}`）。
   * 從任務中心某一期點進來補登時帶入，否則交由 TransactionMetaCard 選當期。
   */
  initialInvoicePeriod?: string;
  /** 返回連結與存檔後要去的頁面；未指定時回帳簿列表 */
  back?: TransactionBackTarget;
}

const SIDE_LABEL: Record<Side, string> = { sales: '銷項', purchase: '進項' };
const IMPORT_VOUCHER_TYPE = VOUCHER_TYPES[3]; // 進口稅單

const PERIOD_MISMATCH_ERROR = '請確認發票開立日期以及發票本日期是否對應！';

/**
 * 新增銷項（非折讓）：開立日期須落在發票簿所屬發票期間（雙月）內，否則後端會擋下同一句訊息；
 * 前端在選好開立日期時就先比對，不必等送出。未選日期或期間無法解析時不判斷
 */
function getPeriodMismatchError(side: Side, form: TransactionFormState): string | null {
  if (side !== 'sales' || form.isAllowance || !form.issueDate) return null;
  const parsed = parseInvoicePeriodValue(form.invoicePeriod);
  if (!parsed) return null;
  const [start, end] = phaseToDateRange(parsed.rocYear, parsed.phase);
  const day = new Date(form.issueDate.getFullYear(), form.issueDate.getMonth(), form.issueDate.getDate());
  return day < start || day > end ? PERIOD_MISMATCH_ERROR : null;
}

/** 送出前檢查必填欄位，回傳第一個錯誤訊息；全部通過回傳 null */
function validateForm(side: Side, form: TransactionFormState): string | null {
  // 折讓單欄位大幅收斂，驗證邏輯與一般交易分開處理
  if (form.isAllowance) {
    if (!form.originLedgerUuid) return '請先輸入可查得原始憑證的發票號碼';
    if (!form.issueDate) return '請選擇開立日期';
    if (!form.expenseCategory?.id) return side === 'purchase' ? '請選擇費用類別' : '請選擇收入科目';
    if (form.salesAmount + form.taxAmount <= 0) return '請輸入折讓金額';
    return null;
  }
  if (side === 'purchase') {
    // 進項：廠商非必填，未選擇時送出時會自動帶入「其他」；賣家名稱仍為必填
    if (!form.sellerName.trim()) return '請輸入賣家名稱';
  } else {
    // 銷項：發票簿 part 為 1 或 2 代表三聯式，三聯式發票買家統編／名稱皆為必填；
    // 二聯式欄位不顯示，無須驗證
    const isTriplicateInvoiceBook = form.invoiceBookPart === 1 || form.invoiceBookPart === 2;
    if (isTriplicateInvoiceBook) {
      if (!form.buyerTaxId.trim()) return '三聯式發票須輸入買家統一編號';
      if (!form.buyerName.trim()) return '三聯式發票須輸入買家名稱';
    }
  }
  if (!form.issueDate) return '請選擇開立日期';
  if (!form.summary.trim()) return '請輸入摘要';
  if (!form.expenseCategory?.id) return side === 'purchase' ? '請選擇費用類別' : '請選擇收入科目';
  // 銷售管道非必填，未選擇時送出時會自動帶入「其他」
  if (side === 'purchase') {
    const isImport = form.voucherType === IMPORT_VOUCHER_TYPE;
    const invoiceNum = form.voucherType === VOUCHER_TYPES[0] ? form.invoiceSerial : form.invoiceNumber;
    if (!isImport && !invoiceNum.trim()) return '請輸入發票號碼';
    if (form.isFixedAsset && form.usefulLifeYears <= 0) return '請輸入固定資產使用年限';
  } else if (!form.invoiceBookUuid) {
    return '請選擇發票簿';
  }
  return getPeriodMismatchError(side, form);
}

/** 折讓單建立（POST /ael/ledger/{payables,receivables}/allowance）body 組裝；銷折/進折欄位完全相同 */
function buildAllowanceBody(form: TransactionFormState): Omit<CreateAllowanceBody, 'companyUuid'> {
  return {
    originLedgerUuid: form.originLedgerUuid,
    datetime: formatYmd(form.issueDate)!,
    netAmount: form.salesAmount,
    taxAmount: form.taxAmount,
    totalAmount: form.salesAmount + form.taxAmount,
    officialAccountingSubjectId: form.expenseCategory!.id!,
    companyAccountingSubjectUuid: form.expenseCategory!.companyAccountingSubjectUuid,
    memo: form.note || undefined,
  };
}

/** 進項發票號碼組裝：一般發票拆為字軌+流水號，其他憑證種類以憑證編號當純號碼 */
function buildPayableInvoice(form: TransactionFormState): Pick<CreatePayableBody, 'alphabeticLetter' | 'invoiceNum'> {
  if (form.voucherType === VOUCHER_TYPES[0]) {
    return { alphabeticLetter: form.invoiceTrack || undefined, invoiceNum: form.invoiceSerial || undefined };
  }
  return { invoiceNum: form.invoiceNumber || undefined };
}

function buildPayableBody(form: TransactionFormState): Omit<CreatePayableBody, 'companyUuid'> {
  const isImport = form.voucherType === IMPORT_VOUCHER_TYPE;
  // TODO: form.isFixedAsset / form.usefulLifeYears 尚無對應 API 欄位，待後端於 CreatePayableBody
  // 開放「是否為固定資產」「使用年限」欄位後再補入此 payload
  return {
    ...buildPayableInvoice(form),
    counterpartyName: form.sellerName,
    counterpartyTaxId: form.sellerTaxId || undefined,
    // 有填統編視為廠商(0)，否則視為個人(1)
    counterpartyType: form.sellerTaxId ? 0 : 1,
    // 選自既有廠商清單時帶入 uuid，供帳簿「匯總沖帳」頁依廠商分組；手動輸入未對應廠商時為 undefined
    counterpartyUuid: form.sellerVendorUuid || undefined,
    datetime: formatYmd(form.issueDate)!,
    deductible: form.deductible,
    importTaxNumber: isImport ? form.importTaxNumber || undefined : undefined,
    invoiceDate: formatYmd(form.issueDate)!,
    isReturnGoods: isImport ? false : undefined,
    remark: form.note || undefined,
    summary: form.summary || undefined,
    netAmount: form.salesAmount,
    officialAccountingSubjectId: form.expenseCategory!.id!,
    companyAccountingSubjectUuid: form.expenseCategory!.companyAccountingSubjectUuid,
    others: isImport ? form.others : undefined,
    taxAmount: form.taxAmount,
    taxFreeAmount: form.exemptSalesAmount,
    totalAmount: form.salesAmount + form.exemptSalesAmount + form.taxAmount,
    unreportedReason: form.deductible ? undefined : form.unreportedReason || undefined,
    voucherKind: VOUCHER_KIND_MAP[form.voucherType] ?? 1,
  };
}

/** 銷項發票號碼組裝：字軌／流水號由選中的發票簿自動帶入，另附上該發票簿 uuid（API 必填） */
function buildReceivableInvoice(form: TransactionFormState): Pick<CreateReceivableBody, 'alphabeticLetter' | 'invoiceNum' | 'invoiceBookUuid'> {
  return { alphabeticLetter: form.invoiceTrack || undefined, invoiceNum: form.invoiceSerial, invoiceBookUuid: form.invoiceBookUuid };
}

function buildReceivableBody(form: TransactionFormState): Omit<CreateReceivableBody, 'companyUuid'> {
  return {
    ...buildReceivableInvoice(form),
    counterpartyName: form.buyerName,
    counterpartyTaxId: form.buyerTaxId || undefined,
    counterpartyType: form.buyerTaxId ? 0 : 1,
    datetime: formatYmd(form.issueDate)!,
    invoiceDate: formatYmd(form.issueDate)!,
    remark: form.note || undefined,
    summary: form.summary || undefined,
    netAmount: form.salesAmount,
    officialAccountingSubjectId: form.expenseCategory!.id!,
    companyAccountingSubjectUuid: form.expenseCategory!.companyAccountingSubjectUuid,
    paymentChannelUuid: form.channel || undefined,
    taxAmount: form.taxAmount,
    taxFreeAmount: form.exemptSalesAmount,
    totalAmount: form.salesAmount + form.exemptSalesAmount + form.taxAmount,
    voucherKind: 1,
  };
}

export default function TransactionFormView({ mode, side, transactionId, returnQuery, initialInvoicePeriod, back }: TransactionFormViewProps) {
  const router = useRouter();
  const [form, setForm] = useState<TransactionFormState>(
    initialInvoicePeriod ? { ...EMPTY_TRANSACTION_FORM, invoicePeriod: initialInvoicePeriod } : EMPTY_TRANSACTION_FORM
  );
  // 編輯畫面載入完成後的表單快照，供「修改交易資訊」後按「取消」還原用
  const [savedForm, setSavedForm] = useState<TransactionFormState>(EMPTY_TRANSACTION_FORM);
  // 編輯畫面預設唯讀，需按「修改交易資訊」才開放欄位編輯
  const [editing, setEditing] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');
  const [voidConfirmOpen, setVoidConfirmOpen] = useState(false);
  const [allowanceCreateOpen, setAllowanceCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const backHref = back?.href ?? resolveLedgerBackHref(returnQuery);
  const backLabel = back?.label ?? '返回帳簿';

  // 新增畫面上傳憑證照片後自動呼叫 POST /ael/invoice/identification/one 帶入欄位；
  // 用遞增序號比對忽略過時的回應，比照 SubjectPicker.handleAiSubmit 的既有寫法
  const [identifying, setIdentifying] = useState(false);
  const [identifyError, setIdentifyError] = useState('');
  // 辨識成功後於表單上方顯示 AI 辨識免責聲明（比照 cashflow）
  const [identified, setIdentified] = useState(false);
  // 辨識出的開立日期無效（缺值或未來日期）時的欄位錯誤；使用者手動選日期即清除
  const [issueDateIdentifyError, setIssueDateIdentifyError] = useState('');
  const [aiPickedSubject, setAiPickedSubject] = useState(false);
  // 辨識帶入且使用者尚未修改的欄位名稱，供對應輸入框顯示綠框＋閃電提示；使用者透過 handleFieldChange
  // 編輯任一欄位時，就把該欄位從集合中移除，提示立即消失（見 DESIGN.md AI 填入欄位提示）
  const [aiFields, setAiFields] = useState<ReadonlySet<keyof TransactionFormState>>(new Set());
  const identifyRequestIdRef = useRef(0);
  // 新增銷項時公司尚無啟用中銀行帳戶（由 TransactionMetaCard 回報），此時無法建立「其他」管道，需阻擋送出
  const [bankAccountMissing, setBankAccountMissing] = useState(false);
  const blockedByNoBankAccount = mode === 'create' && side === 'sales' && !form.isAllowance && bankAccountMissing;
  const periodMismatchError = mode === 'create' ? getPeriodMismatchError(side, form) : null;

  // 編輯畫面掛載時向 GET /ael/ledger/entries/detail 取得真實資料；新增畫面不需要，維持 EMPTY_TRANSACTION_FORM
  const [detailLoading, setDetailLoading] = useState(mode === 'edit');
  const [detailError, setDetailError] = useState('');
  const [entryDetail, setEntryDetail] = useState<EntryDetailEntryDto | null>(null);
  const [settleEvents, setSettleEvents] = useState<EntryDetailSettleEventDto[]>([]);
  // 1 銷項／2 進項，決定沖帳狀態卡的名詞（已收/已付、待收/待付）；invoice 為 null 時以 side 作為 fallback
  const [buyOrSell, setBuyOrSell] = useState<number>(side === 'sales' ? 1 : 2);
  // 恢復／編輯沖帳成功後遞增，觸發下方 useEffect 重新載入交易明細
  const [reloadKey, setReloadKey] = useState(0);
  // 日記帳分錄；與主流程並行載入，失敗不阻擋主流程
  const [dailyLines, setDailyLines] = useState<DailyDetailLineDto[]>([]);
  // 修改紀錄；獨立載入，失敗只在卡片內顯示錯誤，不阻擋主畫面
  const [revisions, setRevisions] = useState<LedgerEntryRevision[]>([]);
  const [revisionsError, setRevisionsError] = useState('');

  // 沖帳紀錄操作：恢復確認、編輯金額（僅手動沖帳）共用同一組送出中／錯誤狀態
  const [reverseTarget, setReverseTarget] = useState<EntryDetailSettleEventDto | null>(null);
  // 恢復確認彈窗開啟時，懶載入此沖帳事件關聯的業務原單憑證清單（見 useSettleEventOrigins 說明）
  const { origins: reverseOrigins, loading: reverseOriginsLoading, error: reverseOriginsError } = useSettleEventOrigins(
    reverseTarget?.settleEventUuid ?? null,
  );
  const [editTarget, setEditTarget] = useState<EntryDetailSettleEventDto | null>(null);
  const [reverseSubmitting, setReverseSubmitting] = useState(false);
  const [reverseError, setReverseError] = useState('');

  // 折讓相關：是否為折讓單、（原單）已開立的折讓單清單、（折讓單）原單交易 uuid；
  // isAllowance／allowances／originLedgerUuid 為選填欄位，皆搭配 fallback 讀取（見 api/types.ts 註解）
  const [isAllowance, setIsAllowance] = useState(false);
  // 發票 uuid：銷項作廢／進項刪除用；無對應發票憑證時為空字串（按鈕停用）
  const [invoiceUuid, setInvoiceUuid] = useState('');
  const [allowances, setAllowances] = useState<EntryDetailAllowanceDto[]>([]);
  // invoice.ourInvoiceType（憑證種類代號，值域 1~7）：僅此範圍內才顯示「折讓紀錄」區塊
  const [ourInvoiceType, setOurInvoiceType] = useState<number | null>(null);
  const [originLedgerUuid, setOriginLedgerUuid] = useState('');
  const [originEntry, setOriginEntry] = useState<EntryDetailEntryDto | null>(null);
  const [originLoading, setOriginLoading] = useState(false);
  const [originError, setOriginError] = useState('');

  const loadDetail = useCallback(() => {
    if (mode !== 'edit' || !transactionId) return () => {};
    let cancelled = false;
    setDetailLoading(true);
    setDetailError('');
    Promise.all([
      fetchEntryDetail({ ledgerUuid: transactionId }),
      fetchDailyDetail({ ledgerUuid: transactionId }),
    ])
      .then(async ([result, daily]) => {
        if (cancelled) return;
        // 費用類別／收入科目來自 entry.officialAccountingSubjectId，比照帳簿列表反查科目名稱的方式處理
        const expenseCategory = await resolveExpenseCategory(result.entry);
        if (cancelled) return;
        // 是否為折讓：優先看頂層 isAllowance，api.md 200 範例 JSON 未含此欄位時退回 invoice.isAllowance
        const allowanceFlag = result.isAllowance ?? result.invoice?.isAllowance ?? false;
        const nextForm: TransactionFormState = {
          ...mapInvoiceDetailToForm(side, result.invoice),
          expenseCategory,
          // 銷售管道對應 entry.paymentChannelUuid，直接帶入即可對應 channelField 下拉選項的 uuid
          channel: result.entry.paymentChannelUuid ?? '',
          isAllowance: allowanceFlag,
          // 買家名稱：invoice 明細無此欄位（EntryInvoiceDetailDto 僅有 companyName 供賣家使用），改取 entry.counterpartyName
          ...(side === 'sales' ? { buyerName: result.entry.counterpartyName ?? '' } : {}),
        };
        setForm(nextForm);
        setSavedForm(nextForm);
        setEditing(false);
        setEntryDetail(result.entry);
        setSettleEvents(result.settleEvents);
        setBuyOrSell(result.invoice?.buyOrSell ?? (side === 'sales' ? 1 : 2));
        setDailyLines(daily.lines);
        setIsAllowance(allowanceFlag);
        setAllowances(result.allowances ?? []);
        setOurInvoiceType(result.invoice?.ourInvoiceType ?? null);
        setInvoiceUuid(result.invoice?.invoiceUuid ?? '');
        // 折讓單才查原單 uuid；非折讓單一律清空，避免殘留上一筆交易的原單卡片
        setOriginLedgerUuid(allowanceFlag ? result.originLedgerUuid ?? '' : '');
      })
      .catch(err => {
        if (cancelled) return;
        setDetailError(getFriendlyErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, side, transactionId]);

  useEffect(() => loadDetail(), [loadDetail, reloadKey]);

  useEffect(() => {
    if (mode !== 'edit' || !transactionId) return;
    let cancelled = false;
    fetchEntryRevisions({ ledgerEntryUuid: transactionId })
      .then(result => {
        if (cancelled) return;
        setRevisions(result);
        setRevisionsError('');
      })
      .catch(err => {
        if (!cancelled) setRevisionsError(getFriendlyErrorMessage(err, '載入修改紀錄失敗'));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, transactionId, reloadKey]);

  // 折讓單追加查詢一次原單完整資訊，供「原始交易憑證」卡片顯示；失敗僅記錄錯誤，不阻擋主畫面
  useEffect(() => {
    if (!originLedgerUuid) {
      setOriginEntry(null);
      setOriginError('');
      return;
    }
    let cancelled = false;
    setOriginLoading(true);
    setOriginError('');
    fetchEntryDetail({ ledgerUuid: originLedgerUuid })
      .then(result => {
        if (cancelled) return;
        setOriginEntry(result.entry);
      })
      .catch(err => {
        if (cancelled) return;
        setOriginEntry(null);
        setOriginError(getFriendlyErrorMessage(err, '載入原始交易憑證失敗'));
      })
      .finally(() => {
        if (!cancelled) setOriginLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [originLedgerUuid]);

  const reloadDetail = () => setReloadKey(k => k + 1);

  // 沖帳金額編輯（僅手動沖帳）：由 TransactionSettlementHistory 觸發，開啟 SettlementEditDialog
  const handleEditSettlement = (event: EntryDetailSettleEventDto) => setEditTarget(event);

  // 恢復沖帳紀錄：僅多筆沖帳（reconMethod=2）提供此操作，先跳確認彈窗提示會一併恢復同批所有交易；
  // 單筆沖帳改由「編輯金額」填 0 達成同等效果
  const handleReverseSettlement = (event: EntryDetailSettleEventDto) => {
    setReverseError('');
    setReverseTarget(event);
  };

  const handleConfirmReverse = async () => {
    if (!reverseTarget) return;
    setReverseSubmitting(true);
    setReverseError('');
    try {
      await reverseSummarySettle({ settleEventUuid: reverseTarget.settleEventUuid });
      setReverseTarget(null);
      reloadDetail();
    } catch (err) {
      setReverseError(getFriendlyErrorMessage(err));
    } finally {
      setReverseSubmitting(false);
    }
  };

  const handleChange = (patch: Partial<TransactionFormState>) => setForm(f => ({ ...f, ...patch }));

  // 傳給 TransactionMetaCard 的 onChange：任何使用者觸發的欄位變更都要把對應欄位從 aiFields 移除，
  // 讓綠框＋閃電提示消失；辨識帶入結果改由 handleFileChange 直接呼叫 handleChange，不經過此函式，
  // 避免剛設定好的 aiFields 又被同一個 patch 立刻清掉
  const handleFieldChange = (patch: Partial<TransactionFormState>) => {
    const changedKeys = Object.keys(patch) as (keyof TransactionFormState)[];
    if ('issueDate' in patch) setIssueDateIdentifyError('');
    setAiFields(prev => {
      if (!changedKeys.some(key => prev.has(key))) return prev;
      const next = new Set(prev);
      changedKeys.forEach(key => next.delete(key));
      return next;
    });
    handleChange(patch);
  };

  const handleFileChange = (fileName: string, previewUrl: string, file: File) => {
    handleChange({ voucherFileName: fileName, voucherPreviewUrl: previewUrl });
    // 編輯畫面的「重新上傳」僅換預覽圖，該畫面本次未串接更新後端，不觸發辨識
    if (mode !== 'create') return;

    const requestId = ++identifyRequestIdRef.current;
    setIdentifying(true);
    setIdentifyError('');
    setIdentified(false);
    setIssueDateIdentifyError('');
    // 銷項才需要撈發票簿清單比對字軌；發票簿載入失敗不擋辨識，退回空清單即可
    const invoiceBooksPromise =
      side === 'sales' && !form.isAllowance && form.invoicePeriod
        ? (() => {
            const parsed = parseInvoicePeriodValue(form.invoicePeriod);
            return parsed ? listInvoiceBooks({ year: parsed.rocYear, phase: parsed.phase }).catch(() => ({ count: 0, invoiceBook: [] })) : Promise.resolve({ count: 0, invoiceBook: [] });
          })()
        : Promise.resolve({ count: 0, invoiceBook: [] });
    Promise.all([
      identifyInvoiceOne({ file, isBuy: side === 'purchase' }),
      filterOfficialSubjects({ calculationType: 0 }),
      side === 'purchase' ? listVendors() : Promise.resolve([]),
      invoiceBooksPromise,
    ])
      .then(([dto, subjects, vendors, invoiceBooksResult]) => {
        if (identifyRequestIdRef.current !== requestId) return; // 已重新選檔或切換 side，忽略過時回應
        const result = applyIdentification(side, dto, subjects, vendors, invoiceBooksResult.invoiceBook);
        setAiPickedSubject(result.aiPickedSubject);
        const filledKeys = Object.keys(result.patch) as (keyof TransactionFormState)[];
        // 重新上傳一律以本次辨識結果重設提示範圍，而非疊加舊有欄位
        setAiFields(new Set(filledKeys));
        // 日期無效時清掉既有開立日期（避免殘留上一張憑證的日期），並在欄位下方提示手動選擇；
        // 清除動作不算 AI 帶入，故不放進 result.patch / aiFields
        if (result.dateUnrecognized) setIssueDateIdentifyError('因辨識不出正確的日期，請手動選擇');
        handleChange(result.dateUnrecognized ? { ...result.patch, issueDate: undefined } : result.patch);
        setIdentified(true);
      })
      .catch(err => {
        if (identifyRequestIdRef.current !== requestId) return;
        // 辨識失敗不阻擋手動填寫，僅顯示提示
        setIdentifyError(getFriendlyErrorMessage(err, '憑證辨識失敗，請手動輸入'));
      })
      .finally(() => {
        if (identifyRequestIdRef.current === requestId) setIdentifying(false);
      });
  };

  // 切換銷項／進項時沿用 back，否則從任務中心進來的人切一次就失去返回路徑
  const handleSideChange = (next: Side) =>
    router.push(appendReturnQuery(`/ledger/new?side=${next}${back ? `&back=${encodeURIComponent(back.href)}` : ''}`, returnQuery));

  // 作廢／刪除成功後回列表
  const backToLedger = () => router.push(backHref);
  // 銷項作廢、進項刪除：後端會把原單標為作廢並追加迴轉分錄，原單不再出現在帳簿列表，故成功後直接返回
  const handleVoidOrDelete = async () => {
    if (side === 'sales') {
      await voidSalesInvoice(invoiceUuid);
    } else {
      await deletePurchaseInvoice(invoiceUuid);
    }
    backToLedger();
  };
  const totalAmount = form.salesAmount + form.exemptSalesAmount + form.taxAmount;

  // 修改交易：只送有變更的欄位（見 buildTradeUpdateBody）；成功後重載明細，
  // 金額或科目變動時後端會重新過帳，日記帳分錄與修改紀錄也一併重新取得
  const handleUpdate = async () => {
    if (!transactionId) return;
    if (!form.issueDate) {
      setEditError('請選擇開立日期');
      return;
    }
    if (!form.expenseCategory?.id) {
      setEditError(side === 'purchase' ? '請選擇費用類別' : '請選擇收入科目');
      return;
    }
    const changes = buildTradeUpdateBody(side, savedForm, form);
    // 沒有任何變更：不打 API，直接結束編輯
    if (Object.keys(changes).length === 0) {
      setEditing(false);
      setEditError('');
      return;
    }
    setEditSubmitting(true);
    setEditError('');
    try {
      const body = { ledgerEntryUuid: transactionId, ...changes };
      if (side === 'sales') {
        await updateReceivable(body);
      } else {
        await updatePayable(body);
      }
      reloadDetail();
    } catch (err) {
      // 被擋欄位（已沖帳、有折讓）、日期順序衝突等，後端 message 已寫明原因與欄位名稱
      setEditError(getFriendlyErrorMessage(err));
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleCreate = async () => {
    const error = validateForm(side, form);
    if (error) {
      setSubmitError(error);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      if (form.isAllowance) {
        if (side === 'purchase') {
          await createPayableAllowance(buildAllowanceBody(form));
        } else {
          await createReceivableAllowance(buildAllowanceBody(form));
        }
      } else if (side === 'purchase') {
        // 廠商未選擇時，依名稱「其他」查得該公司對應 uuid 帶入，而非寫死固定 uuid
        let sellerVendorUuid = form.sellerVendorUuid;
        if (!sellerVendorUuid) {
          const vendors = await listVendors();
          sellerVendorUuid = vendors.find(v => v.name === '其他')?.uuid ?? '';
        }
        await createPayable(buildPayableBody({ ...form, sellerVendorUuid }));
      } else {
        // 銷售管道未選擇時，依名稱「其他」查得該公司對應 uuid 帶入，而非寫死固定 uuid
        let channel = form.channel;
        if (!channel) {
          const channelRules = await listChannelRules();
          channel = channelRules.find(c => c.channelName === '其他')?.channelUuid ?? '';
        }
        await createReceivable(buildReceivableBody({ ...form, channel }));
      }
      router.push(backHref);
    } catch (err) {
      setSubmitError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const breadcrumb = mode === 'create' ? `帳簿 / 新增${SIDE_LABEL[side]}交易` : `帳簿 / ${SIDE_LABEL[side]}交易細節`;

  return (
    <div className="min-h-screen bg-surface-off-white">
      <div className="mx-auto max-w-[1200px] px-4 pt-4 pb-7 nav:px-7 nav:pt-7">
        <div className="mb-6 flex flex-col gap-4 nav:flex-row nav:items-start nav:justify-between">
          <div>
            <Link href={backHref} className="mb-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-blue">
              <ChevronLeft size={16} />
              {backLabel}
            </Link>
            <p className="text-sm text-neutral-mid">{breadcrumb}</p>
          </div>
          {mode === 'create' && (
            <div className="w-full nav:w-64">
              <SegmentedControl
                options={[
                  { value: 'sales', label: '銷項' },
                  { value: 'purchase', label: '進項' },
                ]}
                value={side}
                onChange={handleSideChange}
                size="md"
              />
            </div>
          )}
        </div>

        {blockedByNoBankAccount && (
          <div role="alert" className="mb-5 flex flex-col gap-3 rounded-md border border-semantic-error bg-semantic-error/10 p-4 nav:flex-row nav:items-center">
            <TriangleAlert size={20} className="shrink-0 text-semantic-error" />
            <div>
              <p className="text-sm font-bold text-semantic-error">尚未新增銀行帳戶</p>
              <p className="text-[13px] leading-relaxed text-neutral-dark">新增銷項交易需要收款帳戶，請先新增公司名下銀行帳戶後再回來記帳。</p>
            </div>
            <Link href="/settings?tab=paymentSettings" className={buttonClassName('primary', 'sm', 'nav:ml-auto')}>
              前往新增銀行帳戶
            </Link>
          </div>
        )}

        {detailLoading ? (
          <div className="rounded-md bg-surface-cream p-6 text-center text-sm text-neutral-mid">載入中…</div>
        ) : detailError ? (
          <div className="rounded-md bg-surface-cream p-6 text-center text-sm text-semantic-error">{detailError}</div>
        ) : (
          <div className="nav:grid nav:grid-cols-[380px_1fr] nav:items-start nav:gap-8">
            <div className="mb-5 flex flex-col gap-4 nav:sticky nav:top-20 nav:mb-0">
              <VoucherUpload
                mode={mode}
                fileName={form.voucherFileName}
                previewUrl={form.voucherPreviewUrl}
                onFileChange={handleFileChange}
                identifying={identifying}
                identifyError={identifyError}
              />
            </div>

            <div className="flex flex-col gap-5">
              {mode === 'edit' && entryDetail && (
                <TransactionSettlementStatus
                  entry={entryDetail}
                  buyOrSell={buyOrSell}
                  settleEvents={settleEvents}
                  onEdit={handleEditSettlement}
                  onReverse={handleReverseSettlement}
                />
              )}
              {mode === 'create' && identified && (
                <div className="flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p className="text-[13px] leading-relaxed">
                    下方憑證內容為 AI 光學字元辨識結果，EasyTax 不對於辨識內容準確性保證，請您務必自行確認內容。
                  </p>
                </div>
              )}
              {/* 辨識中鎖住表單，避免使用者剛填的值被稍後回來的辨識結果覆蓋 */}
              <div className={identifying ? 'pointer-events-none opacity-50' : undefined} aria-busy={identifying}>
                <TransactionMetaCard
                  side={side}
                  mode={mode}
                  form={form}
                  onChange={handleFieldChange}
                  readOnly={mode === 'edit' && !editing}
                  editing={editing}
                  onStartEdit={() => {
                    setEditError('');
                    setEditing(true);
                  }}
                  onCancelEdit={() => {
                    setForm(savedForm);
                    setEditError('');
                    setEditing(false);
                  }}
                  onSubmitEdit={handleUpdate}
                  editSubmitting={editSubmitting}
                  editError={editError}
                  onVoidOrDelete={() => setVoidConfirmOpen(true)}
                  voidLabel={side === 'sales' ? '作廢' : '刪除'}
                  voidBlockReason={!invoiceUuid ? '此交易沒有發票憑證，無法作廢或刪除' : isAllowance ? '折讓單不支援作廢或刪除' : undefined}
                  aiPickedSubject={aiPickedSubject}
                  aiFields={aiFields}
                  issueDateError={issueDateIdentifyError}
                  onBankAccountMissingChange={setBankAccountMissing}
                />
              </div>
              {mode === 'edit' && isAllowance && (
                <TransactionOriginCard
                  side={side}
                  originLedgerUuid={originLedgerUuid}
                  returnQuery={returnQuery}
                  loading={originLoading}
                  error={originError}
                  entry={originEntry}
                />
              )}
              {mode === 'edit' && entryDetail && (
                <JournalCard lines={dailyLines} onRetry={reloadDetail} />
              )}
              {mode === 'edit' && entryDetail && <TransactionRevisionsCard revisions={revisions} error={revisionsError} />}
              {/* 折讓單本身不能再被折讓，故僅原單顯示此卡片；常駐顯示（無折讓紀錄時卡片內顯示「尚無折讓紀錄」），
                  讓使用者能在交易詳細頁直接發現並開立折讓單；僅 invoice.ourInvoiceType 落在 1~7 範圍才顯示 */}
              {mode === 'edit' &&
                !isAllowance &&
                entryDetail &&
                ourInvoiceType !== null &&
                ourInvoiceType >= 1 &&
                ourInvoiceType <= 7 && (
                <TransactionAllowanceListCard
                  side={side}
                  returnQuery={returnQuery}
                  entry={entryDetail}
                  allowances={allowances}
                  onCreate={() => setAllowanceCreateOpen(true)}
                />
              )}

              {/* 開立日期與發票期間不符時即時顯示，優先於送出錯誤 */}
              {mode === 'create' && (periodMismatchError || submitError) && (
                <p className="text-right text-sm text-semantic-error">{periodMismatchError || submitError}</p>
              )}

              {mode === 'create' && (
                <div className="sticky bottom-0 -mx-4 flex justify-end gap-3 border-t border-neutral-blue-gray/20 bg-surface-off-white px-4 py-4 nav:static nav:mx-0 nav:border-0 nav:bg-transparent nav:px-0 nav:py-0">
                  <Button
                    variant="primary"
                    className="w-full nav:w-auto"
                    onClick={handleCreate}
                    disabled={submitting || blockedByNoBankAccount || (form.isAllowance && !form.originLedgerUuid)}
                  >
                    {submitting ? '建立中…' : '建立交易'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {mode === 'edit' && (
        <VoidConfirmDialog
          open={voidConfirmOpen}
          onClose={() => setVoidConfirmOpen(false)}
          onConfirm={handleVoidOrDelete}
          transactionId={form.invoiceNumber}
          amount={totalAmount}
          actionLabel={side === 'sales' ? '作廢' : '刪除'}
        />
      )}

      {mode === 'edit' && transactionId && entryDetail && (
        <AllowanceCreateDialog
          open={allowanceCreateOpen}
          onClose={() => setAllowanceCreateOpen(false)}
          side={side}
          entry={entryDetail}
          originLedgerUuid={transactionId}
          onCreated={reloadDetail}
        />
      )}

      {mode === 'edit' && transactionId && (
        <>
          <SettlementReverseConfirmModal
            open={reverseTarget !== null}
            event={reverseTarget}
            origins={reverseOrigins}
            originsLoading={reverseOriginsLoading}
            originsError={reverseOriginsError}
            submitting={reverseSubmitting}
            submitError={reverseError}
            onClose={() => setReverseTarget(null)}
            onConfirm={handleConfirmReverse}
          />
          <SettlementEditDialog
            open={editTarget !== null}
            event={editTarget}
            side={side}
            ledgerUuid={transactionId}
            onClose={() => setEditTarget(null)}
            onSaved={reloadDetail}
          />
        </>
      )}
    </div>
  );
}
