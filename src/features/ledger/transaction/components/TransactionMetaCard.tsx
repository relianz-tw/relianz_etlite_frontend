'use client';

import { listBankAccounts } from '@/api/bankAccounts';
import { createChannelRule, createDefaultOtherChannel, listChannelRules } from '@/api/channelRules';
import { listInvoiceBookPeriods, listInvoiceBooks, saveInvoiceBook } from '@/api/invoiceBook';
import { createVendor, initDefaultOtherVendor, listVendors } from '@/api/vendors';
import type { BankAccountDto, ChannelRuleDto, InvoiceBookDto, VendorDto } from '@/api/types';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import InvoicePeriodOptionLabel from '@/components/InvoicePeriodOptionLabel';
import Select from '@/components/ui/Select';
import SubjectPicker from '@/components/ui/SubjectPicker';
import TextInput from '@/components/ui/TextInput';
import Textarea from '@/components/ui/Textarea';
import ChannelRuleDialog from '@/features/settings/components/ChannelRuleDialog';
import InitOtherChannelDialog from '@/features/settings/components/InitOtherChannelDialog';
import InvoiceBookDialog from '@/features/settings/components/InvoiceBookDialog';
import VendorDialog from '@/features/settings/components/VendorDialog';
import type { BankAccountRecord, ChannelRuleRecord, VendorRecord } from '@/features/settings/data';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { parseInvoicePeriodValue, pickDefaultInvoicePeriod, sortInvoicePeriodOptions, toInvoicePeriodOption } from '@/lib/invoicePeriod';
import type { InvoicePeriodOption } from '@/lib/invoicePeriod';
import { ChevronsRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { PROJECT_NAMES } from '../../data';
import type { Side } from '../../types';
import {
  DECLARE_PERIOD_OPTIONS,
  PROJECT_PLACEHOLDER,
  PURCHASE_INVOICE_NUMBER_OPTIONS,
  SALES_INVOICE_BOOK_OPTIONS,
  TAG_PLACEHOLDER,
  VOUCHER_TYPES,
} from '../data';
import type { TransactionFormState, TransactionMode } from '../types';
import AllowanceOriginField from './AllowanceOriginField';
import Field from './Field';
import PassNumberDialog from './PassNumberDialog';

interface TransactionMetaCardProps {
  side: Side;
  mode: TransactionMode;
  form: TransactionFormState;
  onChange: (patch: Partial<TransactionFormState>) => void;
  /** 編輯畫面預設唯讀，需按「修改交易資訊」才開放編輯；新增畫面不適用 */
  readOnly?: boolean;
  /** 以下皆僅編輯畫面使用：是否已進入可編輯狀態，及卡片標題列／底部操作按鈕的對應動作 */
  editing?: boolean;
  onStartEdit?: () => void;
  onCancelEdit?: () => void;
  /** 編輯畫面「更新」：送出修改 */
  onSubmitEdit?: () => void;
  /** 更新送出中，停用底部按鈕 */
  editSubmitting?: boolean;
  /** 更新失敗訊息（如後端擋下的已沖帳欄位），顯示於底部按鈕上方 */
  editError?: string;
  onVoidOrDelete?: () => void;
  /** 底部危險按鈕文字，銷項為「作廢」、進項為「刪除」 */
  voidLabel?: string;
  /** 不可作廢／刪除的原因（如無發票憑證、折讓單）；有值時按鈕停用並以 title 顯示原因 */
  voidBlockReason?: string;
  /** 憑證辨識自動選入費用類別／收入科目時為 true，讓 SubjectPicker 顯示「AI 已為你選擇」提示 */
  aiPickedSubject?: boolean;
  /** 憑證辨識自動帶入且使用者尚未修改的欄位名稱集合，對應欄位顯示綠框＋閃電提示（見 DESIGN.md AI 填入欄位提示） */
  aiFields?: ReadonlySet<keyof TransactionFormState>;
  /** 開立日期欄位錯誤訊息（如憑證辨識出的日期無效），有值時日期框紅框並於下方顯示 */
  issueDateError?: string;
  /** 標題列右側自訂內容，優先於「修改交易資訊」按鈕顯示；供純檢視情境（如營業稅中心憑證細節）
   *  改放「前往交易頁編輯」等導向連結使用 */
  headerAction?: ReactNode;
  /** 新增銷項時通知父層「公司尚無啟用中銀行帳戶」，供父層顯示阻擋提示並停用送出 */
  onBankAccountMissingChange?: (missing: boolean) => void;
}

const EMPTY_AI_FIELDS: ReadonlySet<keyof TransactionFormState> = new Set();

const ALLOWANCE_OPTIONS = [
  { value: 'no', label: '否' },
  { value: 'yes', label: '是' },
] as const;

// 新增進項「發票號碼」欄位依憑證種類顯示不同 label／helper，格式提示統一放 helper（收據不顯示此欄位，故無對應項目）
const INVOICE_NUMBER_LABELS: Record<string, string> = {
  [VOUCHER_TYPES[1]]: '高鐵 / 台鐵 / 國內班機票號',
  [VOUCHER_TYPES[2]]: '變動載具號碼',
  [VOUCHER_TYPES[3]]: '海關代徵營業稅繳納證號碼',
};

const INVOICE_NUMBER_HELPERS: Record<string, string> = {
  [VOUCHER_TYPES[0]]: '發票範本：電子發票、手開發票、收銀機發票',
  [VOUCHER_TYPES[1]]: '末10碼',
  [VOUCHER_TYPES[2]]: '中間粗體號碼共10碼',
  [VOUCHER_TYPES[3]]: '前三碼英文',
};

/** 交易明細 API（invoice 區塊）尚未提供對應資料的欄位，統一標記提醒目前仍是假資料 */
const NOT_WIRED_BADGE = (
  <Badge tone="neutral" variant="muted">
    尚未串接
  </Badge>
);

/** BankAccountDto → BankAccountRecord，比照 PaymentSettingsTab 既有的轉換方式，供 ChannelRuleDialog 使用 */
function toBankAccountRecord(dto: BankAccountDto): BankAccountRecord {
  return {
    id: dto.bankAccountUuid,
    nickname: dto.accountName ?? '',
    bankCode: dto.bankCode ?? '',
    bankName: dto.bankName ?? '',
    bankBranch: dto.branchName ?? '',
    accountNumber: dto.accountNo ?? '',
    balance: dto.currentBalance,
    lastBalanceUpdateDate: dto.lastBalanceUpdateDate ?? '',
    remark: dto.remark ?? '',
    isActive: dto.isActive,
    isDefaultReceivingAccount: dto.isDefaultReceivingAccount,
    isDefaultPaymentAccount: dto.isDefaultPaymentAccount,
  };
}

export default function TransactionMetaCard({
  side,
  mode,
  form,
  onChange,
  readOnly = false,
  editing = false,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  editSubmitting = false,
  editError,
  onVoidOrDelete,
  voidLabel,
  voidBlockReason,
  aiPickedSubject = false,
  aiFields = EMPTY_AI_FIELDS,
  issueDateError,
  headerAction,
  onBankAccountMissingChange,
}: TransactionMetaCardProps) {
  const [channelRules, setChannelRules] = useState<ChannelRuleDto[]>([]);
  const [channelError, setChannelError] = useState('');
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [initOtherOpen, setInitOtherOpen] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);
  const [bankAccountsLoaded, setBankAccountsLoaded] = useState(false);
  const [vendors, setVendors] = useState<VendorDto[]>([]);
  const [vendorError, setVendorError] = useState('');
  const [newVendorOpen, setNewVendorOpen] = useState(false);
  // 新增銷項：「發票期間」下拉選項改由後端動態取得，依選取期間載入可用發票簿清單供「發票號碼」下拉選擇
  const [periods, setPeriods] = useState<InvoicePeriodOption[]>([]);
  const [invoiceBooks, setInvoiceBooks] = useState<InvoiceBookDto[]>([]);
  const [invoiceBooksLoading, setInvoiceBooksLoading] = useState(false);
  const [invoiceBooksError, setInvoiceBooksError] = useState('');
  const [passNumberOpen, setPassNumberOpen] = useState(false);
  const [newInvoiceBookOpen, setNewInvoiceBookOpen] = useState(false);

  // 銷售管道改為串接真實「銷售管道規則」清單，取代原本的假資料選單；僅銷項需要，只載入一次
  // 「其他」管道（各公司 uuid 不同，但固定名稱為「其他」）固定排在清單最末，讓使用者優先看到具體管道
  // 新增銷項時若公司尚未開通「其他」管道，有銀行帳戶就自動開通（收款帳戶優先用預設收款戶頭），
  // 沒有帳戶則通知父層顯示阻擋提示；編輯舊資料時不自動寫入
  useEffect(() => {
    if (side !== 'sales') return;
    const load = async () => {
      // 切換 side 或重新進入時先清除舊的缺帳戶狀態，避免殘留上次結果
      onBankAccountMissingChange?.(false);
      let list = await listChannelRules();
      if (mode === 'create' && !list.some(c => c.channelName === '其他')) {
        const accounts = (await listBankAccounts()).filter(a => a.isActive);
        setBankAccounts(accounts.map(toBankAccountRecord));
        setBankAccountsLoaded(true);
        const receiving = accounts.find(a => a.isDefaultReceivingAccount) ?? accounts[0];
        if (receiving) {
          await createDefaultOtherChannel(receiving.bankAccountUuid);
          list = await listChannelRules();
        } else {
          onBankAccountMissingChange?.(true);
        }
      }
      const active = list.filter(c => c.isActive);
      const sorted = [...active.filter(c => c.channelName !== '其他'), ...active.filter(c => c.channelName === '其他')];
      setChannelRules(sorted);
    };
    load().catch(err => setChannelError(getFriendlyErrorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, mode]);

  // 廠商改為串接真實廠商名單（與設定頁「廠商管理」同一份 API），取代純文字輸入；僅進項新增需要，只載入一次
  // 清單沒有「其他」時自動開通一筆（比照設定頁 VendorSection），確保進項交易一定有「其他」可選
  useEffect(() => {
    if (side !== 'purchase') return;
    listVendors()
      .then(async list => {
        if (!list.some(v => v.name === '其他')) {
          try {
            await initDefaultOtherVendor();
            list = await listVendors();
          } catch (err) {
            setVendorError(getFriendlyErrorMessage(err));
          }
        }
        setVendors(list.filter(v => v.isActive));
      })
      .catch(err => setVendorError(getFriendlyErrorMessage(err)));
  }, [side]);

  // 新增銷項：載入「發票期間」下拉可選期別；載入完成後預設選第一個，觸發下方發票簿清單載入
  useEffect(() => {
    if (side !== 'sales' || mode !== 'create') return;
    listInvoiceBookPeriods()
      .then(list => {
        const options = sortInvoicePeriodOptions(list.map(toInvoicePeriodOption));
        setPeriods(options);
        const defaultPeriod = pickDefaultInvoicePeriod(options);
        // 網址帶進來的期別（從任務中心某一期點「新增交易」）若不在可選清單裡就不能用，
        // 退回預設期別，免得下拉顯示空白
        const presetUsable = form.invoicePeriod !== '' && options.some(o => o.value === form.invoicePeriod);
        if (!presetUsable && defaultPeriod) onChange({ invoicePeriod: defaultPeriod.value });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, mode]);

  // 新增銷項：發票期間變動時重新載入該期間可用發票簿清單；字軌是否符合期別規則已改在設定頁新增發票簿時檢查
  // 選取發票簿：一併帶入聯式、字軌與目前號碼（下拉選取與新增後自動選取共用）
  const selectInvoiceBook = (invoiceBookId: string, books: InvoiceBookDto[]) => {
    const book = books.find(b => b.invoiceBookId === invoiceBookId);
    onChange({
      invoiceBookUuid: invoiceBookId,
      invoiceBookPart: book ? book.part : null,
      ...(book ? { invoiceTrack: book.aphabeticLetter, invoiceSerial: book.currentNum } : {}),
    });
  };

  // 載入目前發票期間的發票簿；帶入 selectId 時，若清單中有該本就順便選取（新增發票簿後使用）
  // 未指定時，若目前選取的發票簿不在本期清單（尚未選或換期後殘留舊期），預設選第一本；
  // 仍在清單中則保留（AI 辨識帶入或使用者手選）
  const loadInvoiceBooks = (selectId?: string) => {
    const parsed = parseInvoicePeriodValue(form.invoicePeriod);
    if (!parsed) return;
    setInvoiceBooksLoading(true);
    setInvoiceBooksError('');
    listInvoiceBooks({ year: parsed.rocYear, phase: parsed.phase })
      .then(result => {
        const books = result.invoiceBook;
        setInvoiceBooks(books);
        if (selectId && books.some(b => b.invoiceBookId === selectId)) {
          selectInvoiceBook(selectId, books);
        } else if (books.length > 0 && !books.some(b => b.invoiceBookId === form.invoiceBookUuid)) {
          selectInvoiceBook(books[0].invoiceBookId, books);
        }
      })
      .catch(err => setInvoiceBooksError(getFriendlyErrorMessage(err)))
      .finally(() => setInvoiceBooksLoading(false));
  };

  useEffect(() => {
    if (side !== 'sales' || mode !== 'create' || form.isAllowance) return;
    loadInvoiceBooks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, mode, form.isAllowance, form.invoicePeriod]);

  // 當期沒有發票簿時可直接在此新增，沿用設定頁 InvoiceBookDialog 的表單與字軌檢查；
  // 失敗時 throw 交給對話框顯示錯誤，成功後重新載入目前期間的發票簿清單並自動選取剛建立的那本
  // （若使用者在對話框改選其他期間，新發票簿不在本期清單中，就不會自動選取）
  const handleCreateInvoiceBook = async (book: { name: string; period: string; aphabeticLetter: string; startNum: string }) => {
    const parsed = parseInvoicePeriodValue(book.period);
    if (!parsed) return;
    const created = await saveInvoiceBook({
      name: book.name,
      year: parsed.rocYear,
      phase: parsed.phase,
      aphabeticLetter: book.aphabeticLetter,
      startNum: book.startNum,
    });
    loadInvoiceBooks(created?.invoiceBookId);
  };

  // 跳號成功後重新載入發票簿清單，並將表單當前選取的發票簿號碼一併更新為新的 currentNum
  const reloadInvoiceBooksAfterPassNumber = () => {
    const parsed = parseInvoicePeriodValue(form.invoicePeriod);
    if (!parsed) return;
    listInvoiceBooks({ year: parsed.rocYear, phase: parsed.phase })
      .then(result => {
        setInvoiceBooks(result.invoiceBook);
        const current = result.invoiceBook.find(b => b.invoiceBookId === form.invoiceBookUuid);
        if (current) onChange({ invoiceTrack: current.aphabeticLetter, invoiceSerial: current.currentNum });
      })
      .catch(err => setInvoiceBooksError(getFriendlyErrorMessage(err)));
  };

  // 開啟「新增管道」或「開通其他管道」對話框且尚未載入過收款帳戶時才抓取，避免每次開關都重打 API
  useEffect(() => {
    if ((!newChannelOpen && !initOtherOpen) || bankAccountsLoaded) return;
    listBankAccounts()
      .then(list => {
        setBankAccounts(list.filter(a => a.isActive).map(toBankAccountRecord));
        setBankAccountsLoaded(true);
      })
      .catch(err => setChannelError(getFriendlyErrorMessage(err)));
  }, [newChannelOpen, initOtherOpen, bankAccountsLoaded]);

  // 新增管道成功後直接加入清單並選取，沿用設定頁 ChannelRuleDialog／createChannelRule 的表單與驗證邏輯
  const handleCreateChannel = async (rule: Omit<ChannelRuleRecord, 'id'>) => {
    const created = await createChannelRule(rule);
    setChannelRules(list => [...list, created]);
    onChange({ channel: created.channelUuid });
  };

  // 各公司「其他」管道的 uuid 不同，但名稱固定為「其他」；尚未開通前強制先完成此步驟才能新增其他管道
  const hasOtherChannel = channelRules.some(c => c.channelName === '其他');
  const handleInitOtherChannel = async (receivingAccountUuid: string) => {
    const created = await createDefaultOtherChannel(receivingAccountUuid);
    setChannelRules(list => [...list, created]);
    onChange({ channel: created.channelUuid });
  };

  // 新增廠商成功後直接加入清單並選取，沿用設定頁 VendorDialog／createVendor 的表單與驗證邏輯
  const handleCreateVendor = async (vendor: Omit<VendorRecord, 'id'>) => {
    const created = await createVendor({
      taxId: vendor.taxId,
      name: vendor.name,
      registeredAddress: vendor.address,
      bankAccountName: vendor.bankAccountName,
      bankCode: vendor.bankCode,
      bankName: vendor.bankName,
      branchName: vendor.bankBranch,
      accountNo: vendor.bankAccountNumber,
      remark: vendor.remark,
    });
    setVendors(list => [...list, created]);
    onChange({ sellerVendorUuid: created.uuid, sellerName: created.name, sellerTaxId: created.taxId });
  };

  // 送出前驗證（validateForm）僅在新增（create）模式生效，故必填星號只在新增模式顯示
  const isCreate = mode === 'create';

  // 「其他」廠商固定名稱、無真實統編，選取後統編欄位改開放自由輸入（非必填）；選其餘既有廠商則統編鎖定帶入
  const selectedVendor = vendors.find(v => v.uuid === form.sellerVendorUuid);
  const isOtherVendor = selectedVendor?.name === '其他';

  const issueDateField = (
    <Field label="開立日期" required={isCreate}>
      <DatePicker
        value={form.issueDate}
        onChange={d => onChange({ issueDate: d })}
        disabled={readOnly}
        aiFilled={aiFields.has('issueDate')}
        error={!!issueDateError}
      />
      {issueDateError && <p className="mt-1 text-xs text-semantic-error">{issueDateError}</p>}
    </Field>
  );

  const sellerTaxIdField = (
    <Field label="賣家統一編號" required={isCreate && !isOtherVendor}>
      {/* 已選擇既有廠商（非「其他」）時統編由廠商資料帶入，鎖定不可編輯，避免與廠商資料不一致 */}
      {/* 廠商選「其他」無真實統編，開放自由輸入且非必填；此時編輯不影響已選定的「其他」廠商 */}
      <TextInput
        placeholder="請輸入賣家統一編號"
        value={form.sellerTaxId}
        maxLength={8}
        disabled={readOnly || (!!form.sellerVendorUuid && !isOtherVendor)}
        aiFilled={aiFields.has('sellerTaxId')}
        onChange={e => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 8);
          onChange({ sellerTaxId: v, ...(isOtherVendor ? {} : { sellerVendorUuid: '' }) });
        }}
      />
    </Field>
  );

  const sellerNameField = (
    <Field label="賣家名稱" required={isCreate}>
      {/* 已選擇既有廠商（非「其他」）時名稱由廠商資料帶入，鎖定不可編輯，避免與廠商資料不一致 */}
      {/* 廠商選「其他」無真實名稱，開放自由輸入（比照統編欄位邏輯），此時編輯不影響已選定的「其他」廠商 */}
      <TextInput
        placeholder="請輸入賣家名稱"
        value={form.sellerName}
        disabled={readOnly || (!!form.sellerVendorUuid && !isOtherVendor)}
        aiFilled={aiFields.has('sellerName')}
        onChange={e => {
          onChange({ sellerName: e.target.value, ...(isOtherVendor ? {} : { sellerVendorUuid: '' }) });
        }}
      />
    </Field>
  );

  // 廠商選單串接真實廠商名單（與設定頁「廠商管理」同一份 API），選擇後自動帶入統編／名稱與 uuid，
  // 供建立進項交易時設定 counterpartyUuid，讓帳簿「匯總沖帳」頁能依廠商正確分組；
  // 進項交易一律要指定廠商，找不到對應廠商時至少選「其他」（其他無真實統編，下方統編欄位可自由輸入）
  const sellerVendorField = (
    <Field
      label="廠商"
      helper="選擇既有廠商可自動帶入統編與名稱（帶入後下方欄位鎖定不可編輯）；不選擇則預設為「其他」，可於下方統一編號欄位自由輸入，或點擊「新增」建立新廠商"
    >
      <Select
        widthClassName="w-full"
        value={form.sellerVendorUuid}
        disabled={readOnly}
        aiFilled={aiFields.has('sellerVendorUuid')}
        onValueChange={v => {
          const vendor = vendors.find(x => x.uuid === v);
          onChange({ sellerVendorUuid: v, ...(vendor ? { sellerName: vendor.name, sellerTaxId: vendor.taxId } : {}) });
        }}
        onAddNew={() => setNewVendorOpen(true)}
      >
        <option value="" disabled>請選擇廠商</option>
        {/* 「其他」不列入可選清單，未選擇時送出表單會自動帶入「其他」；若已選到「其他」（如編輯舊資料）仍保留顯示避免選單空白 */}
        {vendors
          .filter(v => v.name !== '其他' || v.uuid === form.sellerVendorUuid)
          .map(v => (
            <option key={v.uuid} value={v.uuid}>
              {v.name}
            </option>
          ))}
      </Select>
      {vendorError && <p className="mt-1 text-xs text-semantic-error">{vendorError}</p>}
    </Field>
  );

  // 發票簿 part 為 1 或 2 代表三聯式，三聯式發票買家統編／名稱為必填；未選發票簿（如編輯畫面）則不強制
  const isTriplicateInvoiceBook = form.invoiceBookPart === 1 || form.invoiceBookPart === 2;

  const buyerTaxIdField = (
    <Field label="買家統一編號" required={isTriplicateInvoiceBook}>
      <TextInput
        placeholder="請輸入買家統一編號"
        value={form.buyerTaxId}
        maxLength={8}
        disabled={readOnly}
        aiFilled={aiFields.has('buyerTaxId')}
        onChange={e => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 8);
          onChange({ buyerTaxId: v });
        }}
      />
    </Field>
  );

  const buyerNameField = (
    <Field label="買家名稱" required={isTriplicateInvoiceBook}>
      <TextInput
        placeholder="請輸入買家名稱"
        value={form.buyerName}
        disabled={readOnly}
        aiFilled={aiFields.has('buyerName')}
        onChange={e => onChange({ buyerName: e.target.value })}
      />
    </Field>
  );

  // tagField/projectField 為新增與編輯共用欄位；兩者皆為純前端本地 state，未串接任何後端欄位
  // （新增送出時不會一併送出，交易明細亦無對應資料可回填），新增與編輯畫面皆停用並標示提示

  const channelField = (
    <Field label="銷售管道" helper="系統會依照銷售管道設定之付款週期自動入帳；不選擇則預設為「其他」，或點擊「新增」建立新管道">
      <Select
        widthClassName="w-full"
        value={form.channel}
        disabled={readOnly}
        onValueChange={v => onChange({ channel: v })}
        onAddNew={() => (hasOtherChannel ? setNewChannelOpen(true) : setInitOtherOpen(true))}
      >
        <option value="" disabled>請選擇銷售管道</option>
        {/* 「其他」不列入可選清單，未選擇時送出表單會自動帶入「其他」；若已選到「其他」（如編輯舊資料）仍保留顯示避免選單空白 */}
        {channelRules
          .filter(c => c.channelName !== '其他' || c.channelUuid === form.channel)
          .map(c => (
            <option key={c.channelUuid} value={c.channelUuid}>
              {c.channelName}
            </option>
          ))}
      </Select>
      {channelError && <p className="mt-1 text-xs text-semantic-error">{channelError}</p>}
    </Field>
  );

  // 可否扣抵；選擇不可扣抵時才顯示「不可扣抵原因」輸入框，對應 API deductible/unreportedReason
  const deductibleField = (
    <Field label="可否扣抵">
      <SegmentedControl
        options={[
          { value: 'yes', label: '可扣抵' },
          { value: 'no', label: '不可扣抵' },
        ]}
        value={form.deductible ? 'yes' : 'no'}
        onChange={v => onChange({ deductible: v === 'yes' })}
        disabled={readOnly}
      />
      {!form.deductible && (
        <div className="mt-3">
          <TextInput
            placeholder="請輸入不可扣抵原因"
            value={form.unreportedReason}
            disabled={readOnly}
            onChange={e => onChange({ unreportedReason: e.target.value })}
          />
        </div>
      )}
    </Field>
  );

  // 進口專用欄位，僅憑證種類為「進口稅單」時顯示，對應 API importTaxNumber/others
  const importFields: [ReactNode, ReactNode] = [
    <Field key="importTaxNumber" label="海關證號" helper="海關代徵營業稅繳納證號碼">
      <TextInput
        placeholder="請輸入海關代徵營業稅繳納證號碼"
        value={form.importTaxNumber}
        disabled={readOnly}
        aiFilled={aiFields.has('importTaxNumber')}
        onChange={e => onChange({ importTaxNumber: e.target.value })}
      />
    </Field>,
    <Field key="others" label="其他稅費">
      <MoneyInput value={form.others} onChange={v => onChange({ others: v })} disabled={readOnly} aiFilled={aiFields.has('others')} />
    </Field>,
  ];

  const tagField = (
    <Field label="標籤" badge={NOT_WIRED_BADGE}>
      <Select widthClassName="w-full" value={form.tag} onValueChange={v => onChange({ tag: v })} disabled>
        <option value={TAG_PLACEHOLDER}>{TAG_PLACEHOLDER}</option>
      </Select>
    </Field>
  );

  const projectField = (
    <Field label="專案" badge={NOT_WIRED_BADGE}>
      <Select widthClassName="w-full" value={form.project} onValueChange={v => onChange({ project: v })} disabled>
        <option value={PROJECT_PLACEHOLDER}>{PROJECT_PLACEHOLDER}</option>
        {PROJECT_NAMES.filter(Boolean).map(v => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>
    </Field>
  );

  const totalAmount = form.salesAmount + form.exemptSalesAmount + form.taxAmount;

  // 新增折讓單：欄位大幅收斂，僅保留 API 需要的憑證號碼（查原單）／開立日期／科目／金額／備註
  const isAllowanceCreate = isCreate && form.isAllowance;
  // 新增銷項（非折讓）：標籤／專案改放在備註下方
  const isSalesCreate = isCreate && side === 'sales' && !form.isAllowance;

  const noteField = (
    <Field label="備註">
      <Textarea
        value={form.note}
        onChange={e => onChange({ note: e.target.value })}
        placeholder="備註（選填）"
        disabled={readOnly}
        aiFilled={aiFields.has('note')}
      />
    </Field>
  );

  const allowanceOriginField = (
    <AllowanceOriginField
      side={side}
      invoiceTrack={form.invoiceTrack}
      invoiceSerial={form.invoiceSerial}
      onInvoiceChange={patch => onChange(patch)}
      onResolve={(ledgerUuid, origin) =>
        onChange({
          originLedgerUuid: ledgerUuid,
          ...(origin ? { expenseCategory: { id: origin.officialAccountingSubjectId, subjectCode: '', name: origin.subjectName } } : {}),
        })
      }
      // 查無原始憑證時使用者可直接建立：切回「是否為折讓＝否」，比照上方 SegmentedControl 選「否」的 patch，
      // 但刻意不清空 invoiceTrack／invoiceSerial，讓已輸入的發票號碼沿用到新增發票流程
      onCreateOriginal={() => onChange({ isAllowance: false, originLedgerUuid: '', exemptSalesAmount: 0 })}
    />
  );

  // 依 side/mode 排出成對列（每列各自獨立成一個 2 欄 grid），避免不同列的說明文字行數互相影響高度
  let rows: [ReactNode, ReactNode?][] = [];

  if (isAllowanceCreate) {
    rows = [[allowanceOriginField], [issueDateField]];
  } else if (mode === 'create' && side === 'sales') {
    rows = [
      [
        <Field key="invoicePeriod" label="發票期間">
          <Select widthClassName="w-full" value={form.invoicePeriod} onValueChange={v => onChange({ invoicePeriod: v })}>
            {periods.length === 0 && (
              <option value="" disabled>
                載入中…
              </option>
            )}
            {periods.map(o => (
              <option key={o.value} value={o.value}>
                <InvoicePeriodOptionLabel option={o} />
              </option>
            ))}
          </Select>
        </Field>,
        <Field
          key="invoiceNumber"
          label="發票號碼"
          required={isCreate}
          helper="請選擇發票簿，銷項發票號碼為系統自動帶入。如該張發票須作廢請按跳號，系統會跳過該號並不得重新使用。"
        >
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Select
                widthClassName="w-full"
                value={form.invoiceBookUuid}
                disabled={invoiceBooksLoading}
                aiFilled={aiFields.has('invoiceBookUuid')}
                onValueChange={v => selectInvoiceBook(v, invoiceBooks)}
              >
                <option value="" disabled>
                  請選擇發票簿
                </option>
                {invoiceBooks.map(b => (
                  <option key={b.invoiceBookId} value={b.invoiceBookId}>
                    {b.name}　{b.aphabeticLetter}
                    {b.currentNum}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={ChevronsRight}
              iconPosition="right"
              className="shrink-0"
              disabled={!form.invoiceBookUuid}
              onClick={() => setPassNumberOpen(true)}
            >
              跳號
            </Button>
          </div>
          {invoiceBooksError && <p className="mt-1.5 text-xs text-semantic-error">{invoiceBooksError}</p>}
          {!invoiceBooksLoading && !invoiceBooksError && invoiceBooks.length === 0 && (
            <p className="mt-1.5 text-xs text-semantic-error">
              此發票期間尚無發票簿
              <button type="button" onClick={() => setNewInvoiceBookOpen(true)} className="ml-2 font-semibold text-brand-blue hover:underline">
                新增發票簿
              </button>
            </p>
          )}
        </Field>,
      ],
      // 二聯式發票買家統編／名稱非必填，直接不顯示；三聯式才顯示
      ...(isTriplicateInvoiceBook ? [[buyerTaxIdField, buyerNameField] as [ReactNode, ReactNode?]] : []),
      // 收款日期欄位暫時隱藏（需求方要求），僅保留開立日期
      [issueDateField],
      // 標籤／專案移至表單最下方備註之後（見下方 isSalesCreate 區塊）
      [channelField],
    ];
  } else if (mode === 'create' && side === 'purchase') {
    rows = [
      [
        <Field key="voucherType" label="憑證種類">
          <Select
            widthClassName="w-full"
            value={form.voucherType}
            onValueChange={v =>
              onChange({
                voucherType: v,
                // 離開一般發票時重置固定資產相關欄位，避免其他憑證種類殘留此語境
                ...(v !== VOUCHER_TYPES[0] ? { isFixedAsset: false, usefulLifeYears: 0 } : {}),
              })
            }
            aiFilled={aiFields.has('voucherType')}
          >
            {VOUCHER_TYPES.map(v => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Select>
        </Field>,
        form.voucherType === VOUCHER_TYPES[4] ? undefined : (
          <Field
            key="invoiceNumber"
            label={INVOICE_NUMBER_LABELS[form.voucherType] ?? '發票號碼'}
            required={isCreate && form.voucherType !== VOUCHER_TYPES[3]}
            helper={INVOICE_NUMBER_HELPERS[form.voucherType]}
          >
            {form.voucherType === VOUCHER_TYPES[0] ? (
              <div className="flex gap-2">
                <TextInput
                  widthClassName="w-16"
                  placeholder="字軌"
                  maxLength={2}
                  value={form.invoiceTrack}
                  aiFilled={aiFields.has('invoiceTrack')}
                  onChange={e => onChange({ invoiceTrack: e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase() })}
                />
                <TextInput
                  widthClassName="flex-1"
                  placeholder="流水號"
                  maxLength={8}
                  value={form.invoiceSerial}
                  aiFilled={aiFields.has('invoiceSerial')}
                  onChange={e => onChange({ invoiceSerial: e.target.value.replace(/[^0-9]/g, '') })}
                />
              </div>
            ) : (
              <TextInput
                placeholder="憑證編號"
                value={form.invoiceNumber}
                aiFilled={aiFields.has('invoiceNumber')}
                onChange={e => onChange({ invoiceNumber: e.target.value })}
              />
            )}
          </Field>
        ),
      ],
      [issueDateField],
      [sellerVendorField],
      [sellerTaxIdField, sellerNameField],
      [tagField, projectField],
      [deductibleField],
    ];
    // 進口稅單需另外填寫海關證號與其他稅費，其他憑證種類不顯示
    if (form.voucherType === VOUCHER_TYPES[3]) {
      rows.push(importFields);
    }
  } else if (mode === 'edit' && side === 'sales') {
    // 銷項交易的賣家一律是本公司，賣家統編／名稱無須再顯示（僅買家資訊有意義）
    rows = [
      [issueDateField, channelField],
      // 二聯式發票買家統編／名稱非必填，直接不顯示；三聯式才顯示
      ...(isTriplicateInvoiceBook ? [[buyerTaxIdField, buyerNameField] as [ReactNode, ReactNode?]] : []),
      [tagField, projectField],
    ];
  } else {
    // edit + purchase
    rows = [
      [
        <Field key="declarePeriod" label="申報期間">
          <Select widthClassName="w-full" value={form.declarePeriod} disabled={readOnly} onValueChange={v => onChange({ declarePeriod: v })}>
            {/* 交易明細 API 帶出的真實申報期間不一定在假選單內，確保它一定被列為可顯示/選取的選項 */}
            {Array.from(new Set([form.declarePeriod, ...DECLARE_PERIOD_OPTIONS])).map(v => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Select>
        </Field>,
        issueDateField,
      ],
      [sellerTaxIdField, sellerNameField],
      [tagField, projectField],
    ];
  }

  return (
    <div className="rounded-md border border-neutral-blue-gray/30 bg-white p-6">
      <ChannelRuleDialog open={newChannelOpen} onClose={() => setNewChannelOpen(false)} onSubmit={handleCreateChannel} accounts={bankAccounts} />
      <InitOtherChannelDialog
        open={initOtherOpen}
        onClose={() => setInitOtherOpen(false)}
        onSubmit={handleInitOtherChannel}
        accounts={bankAccounts}
      />
      <VendorDialog open={newVendorOpen} onClose={() => setNewVendorOpen(false)} onSubmit={handleCreateVendor} />
      <InvoiceBookDialog
        open={newInvoiceBookOpen}
        onClose={() => setNewInvoiceBookOpen(false)}
        onSubmit={handleCreateInvoiceBook}
        periods={periods}
        defaultPeriod={form.invoicePeriod}
      />
      <PassNumberDialog
        open={passNumberOpen}
        onClose={() => setPassNumberOpen(false)}
        invoiceBookId={form.invoiceBookUuid}
        onSuccess={reloadInvoiceBooksAfterPassNumber}
      />
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-base font-semibold text-neutral-dark">交易資訊</h2>
        {headerAction
          ? headerAction
          : mode === 'edit' &&
            !editing && (
              <Button variant="primary" size="sm" onClick={onStartEdit}>
                修改交易資訊
              </Button>
            )}
      </div>
      <div className="flex flex-col gap-4">
        {mode === 'edit' && (
          <Field label="發票號碼" badge={form.isAllowance ? <Badge tone="info">折讓退款</Badge> : undefined}>
            {/* 修改交易 API 不允許改銷項發票號碼；進項選單目前是假資料，也一併鎖定，避免送出錯誤號碼 */}
            <Select
              widthClassName="w-full"
              value={form.invoiceNumber}
              disabled
              onValueChange={v => onChange({ invoiceNumber: v })}
            >
              {/* 進入編輯畫面的交易編碼本身不一定在假資料選單內，確保它一定被列為可顯示/選取的選項 */}
              {Array.from(new Set([form.invoiceNumber, ...(side === 'sales' ? SALES_INVOICE_BOOK_OPTIONS : PURCHASE_INVOICE_NUMBER_OPTIONS)])).map(
                v => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ),
              )}
            </Select>
          </Field>
        )}

        {/* 折讓與否僅新增時可選擇；編輯畫面改於上方發票號碼旁以唯讀標記呈現，不得再變更 */}
        {mode === 'create' && (
          <Field label="是否為折讓？" helper="如要一部或全部退款/退貨請選是">
            <SegmentedControl
              options={[...ALLOWANCE_OPTIONS]}
              value={form.isAllowance ? 'yes' : 'no'}
              // 切換折讓與否時清空原單查詢結果，避免切換前殘留的 originLedgerUuid 誤送出；
              // 切為「是」同時歸零免稅銷售額（該欄位切換後隱藏，避免殘留值計入唯讀總金額）
              onChange={v => onChange({ isAllowance: v === 'yes', originLedgerUuid: '', exemptSalesAmount: 0 })}
            />
          </Field>
        )}

        {rows.map((row, i) => (
          <div key={i} className="flex flex-col gap-4">
            {row[0]}
            {row[1]}
          </div>
        ))}

        <div className="flex flex-col gap-4 border-t border-neutral-blue-gray/20 pt-4">
          <Field label={side === 'purchase' ? '費用類別' : '收入科目'} required={mode === 'create'}>
            <SubjectPicker
              value={form.expenseCategory}
              onChange={s => {
                // 是否為固定資產改由選定科目本身的 isFixedAssetDepreciationImpairment 自動判斷，非固定資產時歸零使用年限
                const isFixedAsset = side === 'purchase' && !!s?.isFixedAssetDepreciationImpairment;
                onChange({ expenseCategory: s, isFixedAsset, ...(isFixedAsset ? {} : { usefulLifeYears: 0 }) });
              }}
              disabled={readOnly}
              scope={side === 'purchase' ? 'purchase' : 'sales'}
              title={side === 'purchase' ? '選擇費用類別' : '選擇收入科目'}
              aiPicked={aiPickedSubject}
            />
          </Field>

          {/* 是否為固定資產不再手動選擇，改依上方選定科目本身是否為固定資產折舊與減損科目自動判斷；緊接科目欄位下方顯示，避免使用者誤以為沒有跳出 */}
          {mode === 'create' && side === 'purchase' && form.voucherType === VOUCHER_TYPES[0] && form.isFixedAsset && (
            <Field label="使用年限" required helper="請輸入固定資產耐用年數，單位為年（正整數）">
              <TextInput
                widthClassName="w-24"
                placeholder="年"
                inputMode="numeric"
                value={form.usefulLifeYears ? String(form.usefulLifeYears) : ''}
                onChange={e => {
                  // 僅保留數字並去除開頭 0，確保只能輸入正整數
                  const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '');
                  onChange({ usefulLifeYears: digits ? Number(digits) : 0 });
                }}
              />
            </Field>
          )}

          <Field label="銷售額">
            <MoneyInput
              value={form.salesAmount}
              onChange={v => onChange({ salesAmount: v, taxAmount: Math.round(v * 0.05) })}
              disabled={readOnly}
              aiFilled={aiFields.has('salesAmount')}
            />
          </Field>

          {!isAllowanceCreate && (
            <Field label="免稅銷售額">
              <MoneyInput
                value={form.exemptSalesAmount}
                onChange={v => onChange({ exemptSalesAmount: v })}
                disabled={readOnly}
                aiFilled={aiFields.has('exemptSalesAmount')}
              />
            </Field>
          )}

          <Field label="稅額">
            <MoneyInput value={form.taxAmount} onChange={v => onChange({ taxAmount: v })} disabled={readOnly} aiFilled={aiFields.has('taxAmount')} />
          </Field>

          <Field label="總金額">
            <MoneyInput value={totalAmount} disabled readOnly />
          </Field>

          {!isAllowanceCreate && (
            <Field label="摘要" required={isCreate}>
              <TextInput
                value={form.summary}
                onChange={e => onChange({ summary: e.target.value })}
                placeholder="請輸入摘要"
                disabled={readOnly}
                aiFilled={aiFields.has('summary')}
              />
            </Field>
          )}

          {!isSalesCreate && noteField}
        </div>

        {/* 新增銷項：備註獨立成一區（上方分隔線），標籤／專案接在備註之後 */}
        {isSalesCreate && (
          <div className="flex flex-col gap-4 border-t border-neutral-blue-gray/20 pt-4">
            {noteField}
            {tagField}
            {projectField}
          </div>
        )}

        {mode === 'edit' && editing && (
          <div className="flex flex-col gap-3 border-t border-neutral-blue-gray/20 pt-4">
            {editError && <p className="text-sm text-semantic-error">{editError}</p>}
            <div className="flex justify-end gap-3">
              <Button
                variant="danger"
                onClick={onVoidOrDelete}
                disabled={!!voidBlockReason || editSubmitting}
                title={voidBlockReason}
              >
                {voidLabel}
              </Button>
              <Button variant="outline" onClick={onCancelEdit} disabled={editSubmitting}>
                取消
              </Button>
              <Button variant="primary" onClick={onSubmitEdit} disabled={editSubmitting}>
                {editSubmitting ? '更新中…' : '更新'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
