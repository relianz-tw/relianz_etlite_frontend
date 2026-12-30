/**
 * 帳簿區後端 API 的 DTO 型別，對應 ledger.html 內嵌 OpenAPI 規格（/ael/vendors 群組）。
 * 命名直接沿用後端欄位名稱，與前端畫面用的 VendorRecord（src/features/settings/data.ts）在
 * VendorSection/VendorDialog 呼叫處做轉換，避免公用底層型別與畫面型別耦合。
 */
export interface VendorDto {
  uuid: string;
  companyUuid: string;
  taxId: string;
  name: string;
  registeredAddress: string;
  bankAccountName: string;
  bankCode: string;
  bankName: string;
  branchName: string;
  accountNo: string;
  isActive: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateVendorBody = Pick<
  VendorDto,
  'companyUuid' | 'taxId' | 'name' | 'registeredAddress' | 'bankAccountName' | 'bankCode' | 'bankName' | 'branchName' | 'accountNo' | 'remark'
>;

export type UpdateVendorBody = Pick<
  VendorDto,
  | 'uuid'
  | 'companyUuid'
  | 'taxId'
  | 'name'
  | 'registeredAddress'
  | 'bankAccountName'
  | 'bankCode'
  | 'bankName'
  | 'branchName'
  | 'accountNo'
  | 'remark'
  | 'isActive'
>;

export interface VendorExistsResult {
  exists: boolean;
  vendor: VendorDto | null;
}

/**
 * 發票本 DTO，對應 api.md「發票本」章節（GET /ael/invoiceBook 回應內的 invoiceBook 陣列項目）。
 * 注意欄位名 aphabeticLetter 為後端既有拼字（少一個 l），與 ledger 交易 API 的 alphabeticLetter 不同，照抄勿改。
 */
export interface InvoiceBookDto {
  /** 發票簿 uuid；save 端點稱 invoiceId，receivables 端點稱 invoiceBookUuid，list 端點稱 invoiceBookId，三者同義 */
  invoiceBookId: string;
  /** invoice_type，發票種類：1、2 為三聯式（買家統編／名稱必填），其餘為二聯式 */
  part: number;
  name: string;
  aphabeticLetter: string;
  startNum: string;
  /** 當前發票號，選發票簿時據此帶入交易頁的流水號 */
  currentNum: string;
}

export interface InvoiceBookListResult {
  /** 該年期全部發票本數（含 ezreceipt）；無紙本時為 0 */
  count: number;
  invoiceBook: InvoiceBookDto[];
}

/**
 * 新增發票本（POST /ael/invoiceBook）。
 * 注意：實測 dev 環境此發票本相關 API 皆用 companyUuid（非 api.md 舊版文件標示的 uuid）。
 * 回應 data 固定為 null，uuid 由後端產生但不於 response 回傳；
 * 實測確認多次帶相同 name/year/phase/aphabeticLetter/startNum 呼叫會建立多筆，並非依欄位比對更新既有紀錄。
 */
export interface SaveInvoiceBookBody {
  companyUuid: string;
  name: string;
  /** 民國年 */
  year: number;
  /** 期別（1/3/5/7/9/11） */
  phase: number;
  aphabeticLetter: string;
  startNum: string;
}

/** 更新發票本（PATCH /ael/invoiceBook）body；需帶目標發票本 uuid，回應 data 同樣固定為 null */
export interface UpdateInvoiceBookBody extends SaveInvoiceBookBody {
  invoiceBookId: string;
}

/** GET /ael/invoiceBook/getDate/forSetting 回應項目：設定頁「發票期間」下拉可選期別 */
export interface InvoiceBookPeriodDto {
  /** 民國年 */
  year: number;
  /** 期別（1/3/5/7/9/11） */
  phase: number;
  /** 該期紙本發票本數；後端 Count 失敗時為 0 */
  count: number;
  /** 是否為依今天算出的當前期；清單範圍為開帳日所屬期別起至今天當期 */
  isCurrent: boolean;
}

/**
 * 公司銀行帳戶 DTO，對應 bank.html 內嵌 OpenAPI 規格（/ael/bankAccounts 群組）。
 * lastBalanceUpdateDate 格式為 YYYYMMDD 字串，新建帳戶尚未有紀錄時為 null。
 */
export interface BankAccountDto {
  bankAccountUuid: string;
  companyUuid: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  branchName: string;
  accountNo: string;
  currentBalance: number;
  lastBalanceUpdateDate: string | null;
  isDefaultReceivingAccount: boolean;
  isDefaultPaymentAccount: boolean;
  isActive: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateBankAccountBody = Pick<
  BankAccountDto,
  | 'companyUuid'
  | 'accountName'
  | 'bankCode'
  | 'accountNo'
  | 'bankName'
  | 'branchName'
  | 'currentBalance'
  | 'isDefaultReceivingAccount'
  | 'isDefaultPaymentAccount'
  | 'isActive'
  | 'remark'
>;

/** PATCH /ael/bankAccounts body 的 uuid 為銀行帳戶 uuid，與回應 DTO 的 bankAccountUuid 為同一值但欄位名不同（api.md 第 9828、9849 行） */
export type UpdateBankAccountBody = Pick<
  BankAccountDto,
  | 'companyUuid'
  | 'accountName'
  | 'bankCode'
  | 'accountNo'
  | 'bankName'
  | 'branchName'
  | 'currentBalance'
  | 'isDefaultReceivingAccount'
  | 'isDefaultPaymentAccount'
  | 'isActive'
  | 'remark'
> & {
  uuid: string;
  /** YYYYMMDD；後端要求必填，本次介面未提供異動餘額功能，故一律回填原值 */
  lastBalanceUpdateDate: string;
};

/**
 * 公司基本設定 DTO，對應 basic.html 內嵌 OpenAPI 規格（/ael/basic/companySetting）。
 */
export interface BasicSettingDto {
  acUuid: string;
  taxIdNumber: string;
  taxId: string;
  companyName: string;
  companyAddrPostal: string;
  companyAddr: string;
  orgType: string;
  headName: string;
  headPhone: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactRemark: string;
  agencyCode: string;
  introduction: string;
  propertyTaxNo: string;
  nhiInsuranceCode: string;
  customerNumber: number;
  disasterRateId: number | null;
  /** 開帳基準日（民國 YYYMMDD，如 1140101）；還沒開帳為 null */
  openingDate?: string | null;
  createTime: string;
  updateTime: string;
}

/** PATCH /ael/basic/companySetting/reconciliationMethod 除 acUuid 外皆選填，不傳的欄位後端不會更動 */
export interface UpdateBasicSettingBody {
  acUuid: string;
  headName?: string;
  headPhone?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  nhiInsuranceCode?: string;
}

/**
 * 官方費用科目 DTO（/ael/subject/official/list/latest、/ael/subject/official/list/filter）。
 * debitCreditType／remark 目前皆為 null，本次介面不使用。
 * type／calculationType／industryBitmask／isBank／buyOrSell 標 optional：/latest 端點的回應
 * 目前不含這些欄位，只有 /filter 確定會回。
 */
export interface OfficialSubjectDto {
  id: number;
  year: number;
  subjectCode: string;
  name: string;
  debitCreditType: string | null;
  remark: string | null;
  /** 0:收入,1:成本,2:損益表,3:營業成本,4:製造費用,5:研究發展費,6:其他費用,7:費用,8:非營業收入,9:營業外損失及費用,10:流動資產,11:非流動資產,12:流動負債,13:非流動負債,14:權益,15:資產負債表 */
  type?: number;
  /** 0:一般科目型欄位，1:合計型科目欄位，2:棄置科目，3:期初開帳設定科目，4:期末結帳設定科目 */
  calculationType?: number;
  /** 買賣業:1,勞務業:2,製造業:4 */
  industryBitmask?: number;
  /** 銀行項目專用科目嗎 */
  isBank?: boolean;
  /** 是固定資產折舊與減損科目嗎 */
  isFixedAssetDepreciationImpairment?: boolean;
  /** 沖帳區用途：1 沖帳 Others 科目，2 沖應收帳款，4 沖應付帳款；僅 /filter 帶 settle 篩選時確定會回 */
  settleBitmask?: number;
  /** 進項:2，銷項:3 */
  buyOrSell?: number;
  createdAt: string;
  updatedAt: string;
  /** 該官方科目下的公司自訂子科目；僅 /ael/subject/official/list/filter 會回傳，/list/latest 不含此欄位 */
  children?: SubjectChildDto[];
  /** 公司目前該科目餘額；僅 /ael/subject/official/list/filter 會回傳，/list/latest 不含此欄位 */
  balance?: number;
}

/**
 * 官方科目下的公司自訂子科目（隨 OfficialSubjectDto.children 一併回傳，非獨立端點）。
 * 選用子科目時，送出交易 API 需同時帶父科目 officialAccountingSubjectId 與此處 uuid
 * （對應 companyAccountingSubjectUuid），見各 Create/Settle body 的欄位註解。
 */
export interface SubjectChildDto {
  uuid: string;
  /** 子科目會計項目代號 */
  subjectCode: string;
  name: string;
  /** 銀行帳戶uuid；子科目非銀行帳戶時為空字串 */
  bankAccountUuid: string;
  /** 父科目代號（/ael/subject/official/list/filter 的 children 會回；舊資料可能沒有，可由 subjectCode「-」前段推得） */
  parentSubjectCode?: string;
  debitCreditType: string | null;
  type?: number;
  calculationType?: number;
  buyOrSell?: number;
  /** 公司目前該子科目餘額；僅 /ael/subject/official/list/filter 會回傳 */
  balance?: number;
}

/** 公司子科目 DTO（/ael/subject/company），含停用與銀行連動；科目選擇器的清單仍用 OfficialSubjectDto.children */
export interface CompanySubjectDto {
  uuid: string;
  companyUuid: string;
  /** 銀行帳戶 uuid；使用者自建的為 null */
  bankAccountUuid: string | null;
  parentOfficialAccountingSubjectId: number;
  parentSubjectCode: string;
  year: number;
  subjectCode: string;
  name: string;
  debitCreditType: string | null;
  type: number;
  calculationType: number;
  buyOrSell: number;
  isActive: boolean;
}

/** 使用者常用科目 DTO（/ael/subject/usage），依 rank 由小到大排序即為常用程度排名 */
export interface SubjectUsageDto {
  acUuid: string;
  rank: number;
  subjectName: string;
  useCount: number;
  createTime: string;
  updateTime: string;
}

/** AI 依交易描述建議的會計科目（/ael/subject/identify），最多 3 筆，依信心排序 */
export interface SubjectIdentifyCandidateDto {
  subjectCode: string;
  name: string;
  reason: string;
  /** 科目分類純文字，如「製造費用」「研究發展費」「費用」，用於前端標籤顯示 */
  type: string;
}

/**
 * 單張發票 Gemini 結構化辨識候選科目（POST /ael/invoice/identification/one 回應內的
 * gui_subject_candidates），欄位命名與 SubjectIdentifyCandidateDto 不同，不共用型別。
 */
export interface InvoiceIdentificationSubjectCandidateDto {
  gui_subject_code: string;
  gui_subject_name: string;
  reason: string;
}

/**
 * 單張發票 Gemini 結構化辨識結果（POST /ael/invoice/identification/one）。
 * api.md 的 schema 標示多數欄位 required，但同頁回應範例本身就缺漏數個欄位（如
 * gui_subject_candidates／seller_name／seller_tax_id／others），故全數宣告為 optional/nullable，
 * 呼叫端一律需自行判斷欄位是否存在。
 */
export interface InvoiceIdentificationDto {
  /** 1~7:一般憑證 8:交通憑證 9:水電瓦斯 10:其他 11:進口 */
  gui_type?: number | null;
  gui_alphabetic_letter?: string | null;
  gui_number?: string | null;
  /** 民國年 */
  gui_date_year?: number | null;
  gui_date_month?: number | null;
  gui_date_day?: number | null;
  seller_name?: string | null;
  seller_tax_id?: string | null;
  buyer_name?: string | null;
  buyer_tax_id?: string | null;
  subtotal?: number | null;
  tax?: number | null;
  tax_free_amount?: number | null;
  others?: number | null;
  total_amount?: number | null;
  summary?: string | null;
  angle?: number | null;
  document_template?: number | null;
  gui_subject_candidates?: InvoiceIdentificationSubjectCandidateDto[] | null;
}

/**
 * 銷售管道規則 DTO，對應 sale.md 內嵌 OpenAPI 規格（/ael/payment/channelRules 群組）。
 * feeRateBps／feeFixedAmount（手續費）本次介面暫不編輯，建立/更新時一律不帶這兩個欄位，留待日後補上。
 */
export interface ChannelRuleDto {
  channelUuid: string;
  companyUuid: string;
  channelName: string;
  /** 入帳規則類型，0:固定延遲天數，1:每週固定星期，2:每月固定日期 */
  settlementStyle: number;
  /** settlementStyle=0 為延遲天數；=1 為每週星期；=2 為每月日期 */
  settlementAmount: number;
  /** 關聯公司銀行帳戶 uuid */
  receivingAccountUuid: string;
  /** 手續費基點（2.75%=275），本次介面暫不編輯 */
  feeRateBps: number | null;
  /** 固定手續費(元)，本次介面暫不編輯 */
  feeFixedAmount: number | null;
  isActive: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateChannelRuleBody = Pick<
  ChannelRuleDto,
  'companyUuid' | 'channelName' | 'settlementStyle' | 'settlementAmount' | 'receivingAccountUuid' | 'isActive' | 'remark'
> & {
  /** 是否開通固定名稱為「其他」的管道；一般新增管道不帶此欄位 */
  initDefaultOther?: boolean;
};

/** PATCH /ael/payment/channelRules body 的 uuid 為渠道 uuid，與回應 DTO 的 channelUuid 為同一值但欄位名不同（api.md 第 10224、10237 行） */
export type UpdateChannelRuleBody = CreateChannelRuleBody & { uuid: string };

/**
 * 建立進項應付交易紀錄（POST /ael/ledger/payables）body。
 * entryDate 後端規格為必填，但本次介面允許使用者留空（留待日後手動入帳），
 * 標為選填讓表單留空時 JSON.stringify 自動略過該欄位。
 */
export interface CreatePayableBody {
  /** 字軌；有值時 invoiceNum 當純號碼 */
  alphabeticLetter?: string;
  companyUuid: string;
  /** 交易對象名稱 */
  counterpartyName: string;
  /** 賣方統編；選填 */
  counterpartyTaxId?: string;
  /** 0:廠商B2B，1:個人B2C */
  counterpartyType: number;
  /** 廠商 uuid；僅 counterpartyType=0 可帶，選填 */
  counterpartyUuid?: string;
  /** 交易發生日 YYYYMMDD */
  datetime: string;
  /** 可否扣抵；選填，未傳當可扣抵 */
  deductible?: boolean;
  /** 交易付款日 YYYYMMDD；選填 */
  entryDate?: string;
  /** 進口專用：海關代徵營業稅繳納證號碼 */
  importTaxNumber?: string;
  /** 發票日 YYYYMMDD */
  invoiceDate: string;
  /** 完整號碼；統一發票可為「字軌+號碼」；voucherKind≠4 時必填 */
  invoiceNum?: string;
  /** 是否退貨（進口等場景） */
  isReturnGoods?: boolean;
  /** 備註；選填 */
  memo?: string;
  /** 未稅 */
  netAmount: number;
  /** 官方科目 id（進貨／費用科目）；選到子科目時仍傳父科目 id，子科目另見 companyAccountingSubjectUuid */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；選填，僅選到子科目時傳（見 OfficialSubjectDto.children） */
  companyAccountingSubjectUuid?: string;
  /** 進口專用：其他零總稅費加總 */
  others?: number;
  /** 發票備註 */
  remark?: string;
  /** 摘要 */
  summary?: string;
  /** 稅額 */
  taxAmount: number;
  /** 免稅銷售額；選填，未傳當 0 */
  taxFreeAmount?: number;
  /** 含稅總額 */
  totalAmount: number;
  /** 未申報／不可扣抵原因 */
  unreportedReason?: string;
  /** 進項：0收據 1統一發票 2交通 3水電 4進口 */
  voucherKind: number;
}

/** 建立銷項應收交易紀錄（POST /ael/ledger/receivables）body；entryDate 選填理由同 CreatePayableBody */
export interface CreateReceivableBody {
  alphabeticLetter?: string;
  companyUuid: string;
  counterpartyName: string;
  /** 買方統編；選填 */
  counterpartyTaxId?: string;
  counterpartyType: number;
  counterpartyUuid?: string;
  datetime: string;
  deductible?: boolean;
  /** 交易收款日 YYYYMMDD；選填 */
  entryDate?: string;
  /** 進口專用欄位（銷項通常不用） */
  importTaxNumber?: string;
  invoiceDate: string;
  /** 完整號碼；統一發票可為「字軌+號碼」 */
  invoiceNum: string;
  isReturnGoods?: boolean;
  memo?: string;
  netAmount: number;
  /** 官方科目 id（收入科目）；選到子科目時仍傳父科目 id，子科目另見 companyAccountingSubjectUuid */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；選填，僅選到子科目時傳（見 OfficialSubjectDto.children） */
  companyAccountingSubjectUuid?: string;
  /** 進口專用其他稅費加總（銷項通常 0） */
  others?: number;
  /** 銷售管道 uuid；選填，須屬該公司且啟用 */
  paymentChannelUuid?: string;
  remark?: string;
  summary?: string;
  taxAmount: number;
  taxFreeAmount?: number;
  totalAmount: number;
  unreportedReason?: string;
  /** 銷項憑證類型；實務可傳 1（統一發票） */
  voucherKind: number;
  /** 發票簿 uuid（對應 GET /ael/invoiceBook 回應的 invoiceBookId），銷項建立交易必填 */
  invoiceBookUuid: string;
}

/** 建立進折／銷折交易紀錄（POST /ael/ledger/{payables,receivables}/allowance）body；兩支端點欄位完全相同 */
export interface CreateAllowanceBody {
  companyUuid: string;
  /** 欲折讓的原單交易 uuid */
  originLedgerUuid: string;
  /** YYYYMMDD */
  datetime: string;
  /** 含稅總額 */
  totalAmount: number;
  /** 未稅 */
  netAmount: number;
  /** 稅額 */
  taxAmount: number;
  /** 科目 id；選到子科目時仍傳父科目 id，子科目另見 companyAccountingSubjectUuid */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；選填，僅選到子科目時傳（見 OfficialSubjectDto.children） */
  companyAccountingSubjectUuid?: string;
  /** 備註；選填 */
  memo?: string;
}

/** GET /ael/ledger/invoices/origin 回應的 entry 區塊；僅型別化折讓建立畫面會用到的欄位 */
export interface InvoiceOriginEntryDto {
  ledgerUuid: string;
  orderCode: string;
  transactionDate: string | null;
  counterpartyName: string | null;
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  officialAccountingSubjectId: number;
  subjectName: string;
  remainingAmount: number;
}

/** GET /ael/ledger/invoices/origin 回應的 invoice 區塊；僅型別化本次會使用的欄位 */
export interface InvoiceOriginInvoiceDto {
  invoiceUuid: string;
  invoiceTrack: string;
  invoiceNumber: string;
}

/**
 * GET /ael/ledger/invoices/origin 回應（發票字軌＋號碼反查業務原單）。
 * invoice／entry 為 null 代表查無對應的原始憑證，此時不可用來建立折讓單。
 */
export interface InvoiceOriginResult {
  entry: InvoiceOriginEntryDto | null;
  invoice: InvoiceOriginInvoiceDto | null;
  isAllowance: boolean;
}

/** GET /ael/ledger/entries/detail 回應中，原單關聯的折讓單摘要 */
export interface EntryDetailAllowanceDto {
  /** 折讓單交易 uuid */
  ledgerUuid: string;
  orderCode: string;
  /** 含稅總額 */
  totalAmount: number;
  /** 未稅額 */
  netAmount: number;
  taxAmount: number;
  /** 折讓金額 */
  allowanceAmount: number;
  /** 0收入 1支出 2應收 3應付 4其他 */
  direction: number;
}

/** 查詢進項應付交易列表（POST /ael/ledger/payables/filter）body */
export interface PayablesFilterBody {
  /** 金額下限 */
  amountFrom?: number;
  /** 金額上限 */
  amountTo?: number;
  companyUuid: string;
  /** 日期起，YYYYMMDD */
  dateFrom?: string;
  /** 日期迄，YYYYMMDD */
  dateTo?: string;
  /** 0 交易編號、1 發票號碼；兩者皆空＝不篩；必須和 filterValue 一起傳，只傳一邊 → 400 */
  filterType?: number;
  /** 篩選值 */
  filterValue?: string;
  /** 一頁筆數 */
  limit: number;
  /** 頁碼 */
  page: number;
  /** 廠商 uuid；帶入時僅回傳該廠商的交易與彙總數字（帳簿總覽「廠商佔比」卡片下鑽用） */
  counterpartyUuid?: string;
}

/** 進項應付交易列表單筆項目 */
/**
 * 應收/應付交易內嵌的憑證資訊（隨 /ael/ledger/receivables|payables/filter 一併回傳，非另一支 API）；
 * 交易尚未有對應憑證（如手動入帳、無票收據）時為 null。
 */
export interface LedgerEntryInvoiceDto {
  uuid: string;
  /** 發票字軌；二聯式/三聯式發票才有，收據等其他憑證類型可能為空字串 */
  invoiceTrack: string;
  invoiceNumber: string;
  /** 民國年 YYYMMDD，如 1150717 */
  date: string;
  amount: number;
  businessTax: number;
  buyOrSell: number;
  ourInvoiceType: number;
  counterpartyTaxId: string;
}

export interface PayableListItemDto {
  ledgerUuid: string;
  orderCode: string;
  /** 交易付款日 YYYYMMDD；未入帳時為 null */
  entryDate: string | null;
  entryType: number;
  entryKind: number;
  direction: number;
  status: number;
  counterpartyName: string;
  counterpartyType: number;
  counterpartyUuid: string | null;
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  taxFreeAmount: number;
  settledAmount: number;
  remainingAmount: number;
  settlementStatus: number;
  /** 費用科目官方科目 id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  memo: string;
  createdAt: string;
  invoice: LedgerEntryInvoiceDto | null;
  /** 進折為 true；4 支 filter 端點（含 paid/filter）皆穩定回傳 */
  isAllowance: boolean;
  /** 折讓時有值，指原單交易 uuid */
  originLedgerUuid?: string;
  /** 該原單已開立的折讓單數量；大於 0 代表可展開查看折讓單清單 */
  allowanceCount?: number;
}

/** 查詢進項應付交易列表回應（data 內容） */
export interface PayablesFilterResult {
  items: PayableListItemDto[];
  /** 總筆數（含折讓），用於計算分頁頁數 */
  total: number;
  limit: number;
  page: number;
  /** 已收憑證金額（彙總） */
  receivedVoucherAmount: number;
  /** 已付款金額（彙總） */
  paidAmount: number;
  /** 應付帳款金額（彙總） */
  payableAmount: number;
  /** 本頁 items 中 isAllowance===false 的 amount 加總 */
  pageAmount: number;
  /** 本頁 items 中 isAllowance===false 的筆數 */
  pageCount: number;
  /** 篩選條件下、不分頁的全部資料中 isAllowance===false 的 amount 加總 */
  totalAmount: number;
  /** 篩選條件下、不分頁的全部資料中 isAllowance===false 的筆數 */
  totalCount: number;
}

/** 查詢銷項應收交易列表（POST /ael/ledger/receivables/filter）body */
export interface ReceivablesFilterBody {
  /** 金額下限 */
  amountFrom?: number;
  /** 金額上限 */
  amountTo?: number;
  companyUuid: string;
  /** 日期起，YYYYMMDD */
  dateFrom?: string;
  /** 日期迄，YYYYMMDD */
  dateTo?: string;
  /** 0 交易編號、1 發票號碼；兩者皆空＝不篩；必須和 filterValue 一起傳，只傳一邊 → 400 */
  filterType?: number;
  /** 篩選值 */
  filterValue?: string;
  /** 一頁筆數 */
  limit: number;
  /** 頁碼 */
  page: number;
  /** 銷售管道 uuid；帶入時僅回傳該管道的交易與彙總數字（帳簿總覽「銷售管道佔比」卡片下鑽用） */
  paymentChannelUuid?: string;
  /** true 時作廢單（status=0）一併列出；作廢單不計入任何合計（totalCount 等），但會計入分頁用的 total */
  includeVoided?: boolean;
}

/** 銷項應收交易列表單筆項目 */
export interface ReceivableListItemDto {
  ledgerUuid: string;
  orderCode: string;
  /** 交易收款日 YYYYMMDD；未入帳時為 null */
  entryDate: string | null;
  entryType: number;
  entryKind: number;
  direction: number;
  status: number;
  counterpartyName: string;
  counterpartyType: number;
  counterpartyUuid: string | null;
  /** 銷售管道 uuid；未指定時為 null */
  paymentChannelUuid: string | null;
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  taxFreeAmount: number;
  settledAmount: number;
  remainingAmount: number;
  settlementStatus: number;
  /** 收入科目官方科目 id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  memo: string;
  createdAt: string;
  invoice: LedgerEntryInvoiceDto | null;
  /** 銷折為 true；4 支 filter 端點（含 collected/filter）皆穩定回傳 */
  isAllowance: boolean;
  /** 折讓時有值，指原單交易 uuid */
  originLedgerUuid?: string;
  /** 該原單已開立的折讓單數量；大於 0 代表可展開查看折讓單清單 */
  allowanceCount?: number;
}

/** 查詢銷項應收交易列表回應（data 內容） */
export interface ReceivablesFilterResult {
  items: ReceivableListItemDto[];
  /** 總筆數（含折讓），用於計算分頁頁數 */
  total: number;
  limit: number;
  page: number;
  /** 已開立憑證金額（彙總） */
  issuedVoucherAmount: number;
  /** 已收金額（彙總） */
  collectedAmount: number;
  /** 應收帳款金額（彙總） */
  receivableAmount: number;
  /** 本頁 items 中 isAllowance===false 的 amount 加總 */
  pageAmount: number;
  /** 本頁 items 中 isAllowance===false 的筆數 */
  pageCount: number;
  /** 篩選條件下、不分頁的全部資料中 isAllowance===false 的 amount 加總 */
  totalAmount: number;
  /** 篩選條件下、不分頁的全部資料中 isAllowance===false 的筆數 */
  totalCount: number;
}

/**
 * 帳簿總覽彙總 body，供 POST /ael/ledger/receivables/summary（應收）與
 * /ael/ledger/receivables/collected/summary（已收）共用，兩者 body/response 形狀相同，
 * 差異僅在 dateFrom/dateTo 口徑（應收＝transaction_date、已收＝entry_date，由後端依端點決定）。
 * 與 ReceivablesFilterBody 條件一致（僅少 limit/page），確保圖表與下方列表口徑相同。
 */
export type ReceivablesSummaryBody = Omit<ReceivablesFilterBody, 'limit' | 'page'>;

/** 帳簿總覽「代收金額」趨勢圖單日資料點 */
export interface LedgerDailyAmount {
  /** 西元 YYYYMMDD；口徑與 dateFrom/dateTo 一致，應收/應付＝transaction_date，已收/已付＝entry_date */
  date: string;
  issuedAmount: number;
  /** 當日母單筆數 */
  count: number;
}

/** 帳簿總覽「銷售管道佔比」單一管道資料 */
export interface LedgerChannelShare {
  /** 未指定銷售管道時為 null */
  paymentChannelUuid: string | null;
  channelName: string;
  amount: number;
}

/** POST /ael/ledger/receivables/summary、/ael/ledger/receivables/collected/summary 共用回應形狀 */
export interface ReceivablesSummaryResult {
  /** 與 ReceivablesFilterResult 同名欄位同口徑，供帳簿總覽「入帳狀況」卡片使用 */
  issuedVoucherAmount: number;
  collectedAmount: number;
  receivableAmount: number;
  /** 區間內逐日金額；缺漏的日期代表當日無交易，前端補 0 */
  dailyAmounts: LedgerDailyAmount[];
  /** 依銷售管道分組金額；未排序、未取 Top N，由前端處理 */
  channelShares: LedgerChannelShare[];
}

/**
 * 帳簿總覽彙總 body，供 POST /ael/ledger/payables/summary（應付）與
 * /ael/ledger/payables/paid/summary（已付）共用，兩者 body/response 形狀相同，
 * 差異僅在 dateFrom/dateTo 口徑（應付＝transaction_date、已付＝entry_date，由後端依端點決定）。
 * 與 PayablesFilterBody 條件一致（僅少 limit/page）。
 */
export type PayablesSummaryBody = Omit<PayablesFilterBody, 'limit' | 'page'>;

/** 帳簿總覽「廠商佔比」單一廠商資料 */
export interface LedgerVendorShare {
  /** 未指定廠商時為 null */
  counterpartyUuid: string | null;
  counterpartyName: string;
  amount: number;
}

/** POST /ael/ledger/payables/summary、/ael/ledger/payables/paid/summary 共用回應形狀 */
export interface PayablesSummaryResult {
  /** 與 PayablesFilterResult 同名欄位同口徑，供帳簿總覽「入帳狀況」卡片使用 */
  receivedVoucherAmount: number;
  paidAmount: number;
  payableAmount: number;
  /** 區間內逐日金額；缺漏的日期代表當日無交易，前端補 0 */
  dailyAmounts: LedgerDailyAmount[];
  /** 依廠商分組金額；未排序、未取 Top N，由前端處理 */
  vendorShares: LedgerVendorShare[];
}

/** GET /ael/ledger/reconciliation/{payables,receivables} 共用 query 參數 */
export interface ReconciliationQuery {
  /** 日期起，YYYYMMDD */
  dateFrom?: string;
  /** 日期迄，YYYYMMDD */
  dateTo?: string;
  /** 'true'=已結清、'false'=未結清、省略=全部 */
  settled?: string;
  /** 金額下限 */
  amountFrom?: string;
  /** 金額上限 */
  amountTo?: string;
}

/** 對帳中心項目關聯發票資訊；GET /ael/ledger/reconciliation/{payables,receivables} 各筆項目皆附帶此欄位 */
export interface ReconInvoiceDto {
  uuid: string;
  invoiceTrack: string;
  invoiceNumber: string;
  /** 發票字軌＋發票號碼 */
  voucherNumber: string;
  /** 憑證開立日，YYYMMDD（民國年，無分隔符） */
  date: string;
  buyerName: string;
  sellerName: string;
  buyerTaxIdNumber: string;
  sellerTaxIdNumber: string;
  counterpartyTaxId: string;
  /** 未稅額 */
  amount: number;
  /** 稅額 */
  businessTax: number;
  /** 2 進項／3 銷項 */
  buyOrSell: number;
  ourInvoiceType: number;
}

/** 對帳中心進項應付單筆項目；與 PayableListItemDto 不同，無 memo／entryType／status／counterpartyType 欄位 */
export interface ReconPayableItemDto {
  ledgerUuid: string;
  orderCode: string;
  /** 交易付款日 YYYYMMDD；未入帳時為 null */
  entryDate: string | null;
  /** 顯示／排序日 YYYY-MM-DD；remaining<0 時為最新折讓日 */
  transactionDate: string;
  entryKind: number;
  direction: number;
  counterpartyName: string;
  counterpartyUuid: string | null;
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  taxFreeAmount: number;
  settledAmount: number;
  remainingAmount: number;
  settlementStatus: number;
  /** 費用科目官方科目 id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  createdAt: string;
  invoice: ReconInvoiceDto;
  /** 是否為折讓單，true 時清單需在憑證號碼旁加註「折讓單」標籤 */
  isOverAllowance: boolean;
}

/** 對帳中心進項應付分組（依廠商） */
export interface ReconPayableGroupDto {
  groupKey: string;
  isVendor: boolean;
  counterpartyUuid: string | null;
  counterpartyName: string;
  totalSettledAmount: number;
  totalRemainingAmount: number;
  settlementStatus: number;
  items: ReconPayableItemDto[];
}

/** 對帳中心銷項應收單筆項目；與 ReceivableListItemDto 不同，無 memo／entryType／status／counterpartyType 欄位 */
export interface ReconReceivableItemDto {
  ledgerUuid: string;
  orderCode: string;
  /** 交易收款日 YYYYMMDD；未入帳時為 null */
  entryDate: string | null;
  /** 顯示／排序日 YYYY-MM-DD；remaining<0 時為最新折讓日 */
  transactionDate: string;
  entryKind: number;
  direction: number;
  counterpartyName: string;
  /** 銷售管道 uuid；未指定時為 null */
  paymentChannelUuid: string | null;
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  taxFreeAmount: number;
  settledAmount: number;
  remainingAmount: number;
  settlementStatus: number;
  /** 收入科目官方科目 id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  createdAt: string;
  invoice: ReconInvoiceDto;
  /** 是否為折讓單，true 時清單需在憑證號碼旁加註「折讓單」標籤 */
  isOverAllowance: boolean;
}

/** 對帳中心銷項應收分組（依銷售管道） */
export interface ReconReceivableGroupDto {
  groupKey: string;
  hasChannel: boolean;
  paymentChannelUuid: string | null;
  channelName: string;
  totalSettledAmount: number;
  totalRemainingAmount: number;
  settlementStatus: number;
  items: ReconReceivableItemDto[];
}

/**
 * 單筆手動入帳表單值：呼叫端（LedgerTable／LedgerCards）依 side 組成
 * SettleReceivableBody／SettlePayableBody 送出，兩者欄位命名不同（見下方）。
 */
export interface ManualSettleAllocation {
  /** 應收/應付帳款 uuid */
  ledgerUuid: string;
  /** 沖帳金額 */
  amount: number;
  /** 銀行帳戶 uuid */
  bankAccountUuid: string;
  /** 銷項為實際存入金額；進項為實際付款金額 */
  actualAmount: number;
  /** 手續費 */
  feeAmount: number;
  /** YYYYMMDD */
  paymentDate: string;
  /** 額外扣款項（可無限新增），使用者未新增任何額外金額時不傳此欄位 */
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/**
 * 應收帳款手動入帳（POST /ael/ledger/receivables/settle）body。
 * ledgerUuid／allocations 實測與 api.md 文件不符：uuid 欄位實際固定叫 ledgerUuid
 * （非 receivableLedgerUuid／payableLedgerUuid），allocations 實際須為陣列（非單一物件）。
 */
export interface SettleReceivableBody {
  companyUuid: string;
  /** 應收帳款 uuid */
  ledgerUuid: string;
  /** 交易收款日，YYYYMMDD */
  paymentDate: string;
  /** 收款管道 */
  depositChannels: SettleChannel[];
  /** 沖帳金額 */
  settleAmount: number;
  /** 實際存入 */
  depositAmount: number;
  /** 備註 */
  memo: string;
  /** 沖帳手續費物件 */
  allocations: SettleSummaryFee[];
  /** 電商平台扣款物件；非應收沖帳中心情境（如手動沖帳編輯）可不傳 */
  ecommercePlatformFee?: SettleEcommercePlatformFee;
  /** 沖帳其他減項物件 */
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/** 應付帳款手動入帳（POST /ael/ledger/payables/settle）body。同上，ledgerUuid／allocations 見備註。 */
export interface SettlePayableBody {
  companyUuid: string;
  /** 應付帳款 uuid */
  ledgerUuid: string;
  /** 交易付款日，YYYYMMDD */
  paymentDate: string;
  /** 付款管道 */
  paymentChannels: SettleChannel[];
  /** 沖帳金額 */
  settleAmount: number;
  /** 實際付款 */
  paymentAmount: number;
  /** 備註 */
  memo: string;
  /** 沖帳手續費物件 */
  allocations: SettleSummaryFee[];
  /** 沖帳其他減項物件 */
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/**
 * 收付款管道：isBankAccount=true 時 bankAccountUuid 必填，false 時 officialAccountingSubjectId 必填。
 * 各管道 amount 加總＝實際存入／付出金額，四支沖帳 API（手動／匯總 × 銷項／進項）共用同一結構。
 */
export interface SettleChannel {
  isBankAccount: boolean;
  bankAccountUuid?: string;
  officialAccountingSubjectId?: number;
  /** 公司自訂子科目 uuid；選填，僅 !isBankAccount 且選到子科目時傳，officialAccountingSubjectId 仍為父科目 id */
  companyAccountingSubjectUuid?: string;
  /** 該管道沖帳金額 */
  amount: number;
}

/** 匯總沖帳手續費物件（單一物件，非陣列），銷項／進項共用同一結構；API 僅需 feeAmount */
export interface SettleSummaryFee {
  /** 手續費 */
  feeAmount: number;
}

/** 電商平台扣款物件（僅應收沖帳 API 支援）：feeAmount 為正的扣款金額；API 僅需 feeAmount */
export interface SettleEcommercePlatformFee {
  feeAmount: number;
}

/** 匯總沖帳的額外扣款項（可無限新增），銷項／進項共用同一結構 */
export interface SettleSummaryOtherDeduction {
  /** 沖帳項目名稱 */
  name: string;
  /** 沖帳金額 */
  amount: number;
  /** 科目 id；選到子科目時仍傳父科目 id，子科目另見 companyAccountingSubjectUuid */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；選填，僅選到子科目時傳（見 OfficialSubjectDto.children） */
  companyAccountingSubjectUuid?: string;
}

/**
 * 手動沖帳（POST /ael/ledger/receivables/settle、/ael/ledger/payables/settle）回應 data 區塊，
 * 銷項／進項共用同一形狀（見 api.md「手動沖帳銷項應收帳款／進項應付帳款」）。
 */
export interface ManualSettleResult {
  orderCode: string;
  settledAmount: number;
  beforeRemaining: number;
  afterRemaining: number;
  /** 0平衡 1超沖 2少沖 */
  settlementStatus: number;
  closed: boolean;
  settlementLedgerUuid: string;
  paymentDate: string;
  relationUuid: string;
}

/** 匯總沖帳預覽回應中，請求手續費物件的回填（後端附加欄位，實測皆為空字串，用途未知） */
export interface SettlePreviewFeeEcho {
  feeAmount: number;
  name: string;
  settlementLedgerUuid: string;
  orderCode: string;
  relationUuid: string;
}

/**
 * 匯總沖帳預覽／執行回應中，單張原單的拆帳結果，銷項／進項共用同一結構。
 * settlementLedgerUuid／settlementOrderCode／relationUuid 僅執行結果（summary，alloc>0 時）才有。
 */
export interface SettleLedgerAllocation {
  /** 原單 uuid */
  ledgerUuid: string;
  /** 原單交易編號 */
  orderCode: string;
  /** 原單交易日 */
  transactionDate?: string | null;
  /** 沖前剩餘（元） */
  beforeRemaining: number;
  /** 本次分配沖帳額（元） */
  settleAmount: number;
  paymentAmount?: number;
  feeAmount?: number;
  deductionAmount?: number;
  /** 沖後剩餘（元，可負＝超沖） */
  afterRemaining: number;
  /** 沖後狀態：0平衡 1超沖 2少沖 */
  settlementStatus: number;
  /** 本次沖後是否結清（after<=0 且有沖）；超沖少沖差額一律強制沖入最後一筆並標記結清 */
  closed: boolean;
  /** 結算傳票 uuid（alloc>0 才有） */
  settlementLedgerUuid?: string;
  /** 結算傳票編號 */
  settlementOrderCode?: string;
  /** 沖帳關聯 uuid */
  relationUuid?: string;
}

/** POST /ael/ledger/reconciliation/receivables/settle/preview body */
export interface SettleReceivablePreviewBody {
  companyUuid: string;
  /** 銷售管道 uuid */
  paymentChannelUuid: string;
  /** 使用預設預覽嗎：true 由後端依 transaction_date 由舊到新自動拆帳（匯總沖帳）；false 僅預覽 ledgerUuids 指定的原單（多筆沖帳） */
  isDefault: boolean;
  /** 此單是否含折讓／退貨：true 時後端自動拆帳會納入折讓性質的原單 */
  includeAllowance: boolean;
  /** 要預覽匯總沖帳的自選 uuid 列表；isDefault=true 時傳空陣列 */
  ledgerUuids: string[];
  /** 本次匯總沖帳總額（元）；依 transaction_date／created_at 由舊到新拆帳，超沖加在最後一筆 */
  settleAmount: number;
  /** 銷項實際存入 */
  depositAmount: number;
  /** 沖帳手續費物件 */
  allocations: SettleSummaryFee;
  /** 電商平台扣款物件；非應收沖帳中心情境（如手動沖帳編輯）可不傳 */
  ecommercePlatformFee?: SettleEcommercePlatformFee;
  /** 使用者未新增任何額外金額時不傳此參數 */
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/** POST /ael/ledger/reconciliation/payables/settle/preview body */
export interface SettlePayablePreviewBody {
  companyUuid: string;
  /** 廠商 uuid */
  counterpartyUuid: string;
  /** 使用預設預覽嗎：true 由後端依 transaction_date 由舊到新自動拆帳（匯總沖帳）；false 僅預覽 ledgerUuids 指定的原單（多筆沖帳） */
  isDefault: boolean;
  /** 此單是否含折讓／退貨：true 時後端自動拆帳會納入折讓性質的原單 */
  includeAllowance: boolean;
  /** 要預覽匯總沖帳的自選 uuid 列表；isDefault=true 時傳空陣列 */
  ledgerUuids: string[];
  /** 本次匯總沖帳總額（元）；依 transaction_date／created_at 由舊到新拆帳，超沖加在最後一筆 */
  settleAmount: number;
  /** 進項實際付出 */
  paymentAmount: number;
  /** 沖帳手續費物件 */
  allocations: SettleSummaryFee;
  /** 使用者未新增任何額外金額時不傳此參數 */
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/**
 * 匯總沖帳預覽回應共用欄位（銷項／進項共用）。
 * 實測回應中 allocations 並非陣列，而是請求手續費物件的回填；各原單拆帳結果在 ledgerAllocations。
 */
interface SettlePreviewResultBase {
  /** 實際有分配金額（alloc>0）的原單筆數 */
  affectedCount: number;
  allocations: SettlePreviewFeeEcho;
  /** 各原單拆帳結果 */
  ledgerAllocations: SettleLedgerAllocation[];
  /** 請求 otherDeductions 的回填；目前前端未消費此欄位，結構未知，故不進一步型別化 */
  otherDeductions: unknown[];
  /** 本次匯總沖帳總額（元） */
  settleAmount: number;
  /** 實際沖到原單合計金額 */
  appliedSettleAmount: number;
  /** 拆帳前各原單 remaining 合計 */
  totalBeforeRemaining: number;
  /** 此單是否含折讓／退貨：請求欄位回填 */
  includeAllowance?: boolean;
}

/** POST /ael/ledger/reconciliation/receivables/settle/preview 回應 */
export interface SettleReceivablePreviewResult extends SettlePreviewResultBase {
  paymentChannelUuid?: string;
  /** 銷項實際存入 */
  depositAmount: number;
  /** 實際異動銀行金額 */
  actualDepositAmount: number;
}

/** POST /ael/ledger/reconciliation/payables/settle/preview 回應 */
export interface SettlePayablePreviewResult extends SettlePreviewResultBase {
  counterpartyUuid?: string;
  /** 進項實際付出 */
  paymentAmount: number;
  /** 實際異動銀行金額 */
  actualPaymentAmount: number;
}

/**
 * POST /ael/ledger/reconciliation/receivables/settle/summary body：真正執行沖帳（非預覽）。
 * ledgerUuids 取自預覽回應的 ledgerAllocations；差額（超沖／少沖）一律直接沖入最後一筆交易。
 */
export interface SettleReceivableSummaryBody {
  companyUuid: string;
  /** 要匯總沖帳的原單 uuid 列表（不可重複；須同銷售管道） */
  ledgerUuids: string[];
  /** 本次匯總沖帳總額（元） */
  settleAmount: number;
  /** 銷項實際存入 */
  depositAmount: number;
  /** 收款日 YYYYMMDD */
  paymentDate: string;
  /** 收款管道 */
  depositChannels: SettleChannel[];
  /** 備註（選填） */
  memo?: string;
  /** 沖帳手續費物件 */
  allocations: SettleSummaryFee;
  /** 電商平台扣款物件；非應收沖帳中心情境（如手動沖帳編輯）可不傳 */
  ecommercePlatformFee?: SettleEcommercePlatformFee;
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/** POST /ael/ledger/reconciliation/payables/settle/summary body，欄位語意同 SettleReceivableSummaryBody（進項版） */
export interface SettlePayableSummaryBody {
  companyUuid: string;
  ledgerUuids: string[];
  settleAmount: number;
  /** 進項實際付出 */
  paymentAmount: number;
  /** 付款日 YYYYMMDD */
  paymentDate: string;
  /** 付款管道 */
  paymentChannels: SettleChannel[];
  memo?: string;
  allocations: SettleSummaryFee;
  otherDeductions?: SettleSummaryOtherDeduction[];
}

/** 匯總沖帳執行結果共用欄位（銷項／進項共用） */
interface SettleSummaryResultBase {
  /** 有沖帳的原單筆數 */
  affectedCount: number;
  /** 各原單沖帳結果；實測欄位名稱與 preview 一致為 ledgerAllocations，非 api.md 範例所示的 allocations */
  ledgerAllocations: SettleLedgerAllocation[];
  /** 付款／收款日 YYYYMMDD */
  paymentDate: string;
  /** 匯總沖帳總額 */
  settleAmount: number;
  /** 實際沖到原單的合計 */
  appliedSettleAmount: number;
  /** 沖前剩餘合計 */
  totalBeforeRemaining: number;
  /** 唯一匯總結算帳 uuid */
  settlementLedgerUuid: string;
  /** 交易編號 */
  settlementOrderCode: string;
}

/** POST /ael/ledger/reconciliation/receivables/settle/summary 回應 */
export interface SettleReceivableSummaryResult extends SettleSummaryResultBase {
  counterpartyUuid?: string;
  paymentChannelUuid: string;
  /** 收款管道 */
  depositChannels: SettleChannel[];
  /** 實際銀行存入 */
  depositAmount: number;
  actualDepositAmount: number;
}

/** POST /ael/ledger/reconciliation/payables/settle/summary 回應 */
export interface SettlePayableSummaryResult extends SettleSummaryResultBase {
  counterpartyUuid: string;
  paymentChannelUuid?: string;
  /** 付款管道 */
  paymentChannels: SettleChannel[];
  /** 實際銀行付出 */
  paymentAmount: number;
  actualPaymentAmount: number;
}

/** GET /ael/ledger/entries/detail 回應的 invoice 區塊；僅型別化本次會使用的欄位 */
export interface EntryInvoiceDetailDto {
  /** 發票 uuid（invoice_info.uuid）；作廢／刪除發票時使用 */
  invoiceUuid: string;
  /** 1 銷項／2 進項 */
  buyOrSell: number;
  invoiceTrack: string;
  invoiceNumber: string;
  /** 民國年 */
  year: number;
  month: number;
  day: number;
  /** 銷售額 */
  sales: number;
  /** 稅額 */
  businessTax: number;
  taxFreeAmount: number;
  /** 憑證圖片網址，無圖時為空字串 */
  invoicePicUrl: string;
  remark: string;
  /** 摘要，對應建立交易 body 的 summary */
  summary: string;
  buyerTaxIdNumber: string;
  sellerTaxIdNumber: string;
  /** 賣家名稱（進項適用） */
  companyName: string;
  /** 申報年度（民國年） */
  cmsYear: number;
  /** 申報期別代碼：1/3/5/7/9/11，對應雙月期間 */
  cmsPhase: number;
  /** 是否折讓 */
  isAllowance: boolean;
  /** 申報狀態：1 已申報、2 未申報 */
  declared: number;
  /** 可否扣抵：1 可扣抵、2 不可扣抵（進項適用） */
  deductible: number;
  /** 不可扣抵原因；deductible=2 時才有意義 */
  unreportedReason: string;
  /** 憑證種類代號，值域 1~7；僅此範圍內才顯示折讓紀錄區塊 */
  ourInvoiceType: number;
}

/** 銷項發票作廢（POST /ael/vat/output/void）回應 */
export interface VoidSalesInvoiceResult {
  invoiceUuid: string;
  /** 固定為 true */
  voided: boolean;
  /** 被追加迴轉分錄並標為作廢的原單 ledger uuid；發票沒有對應原單時為 null */
  reversedLedgerUuids: string[] | null;
}

/** 進項發票刪除（DELETE /ael/vat/input）回應 */
export interface DeletePurchaseInvoiceResult {
  invoiceUuid: string;
  /** 固定為 true */
  deleted: boolean;
  /** 被追加迴轉分錄並標為作廢的原單 ledger uuid；發票沒有對應原單時為 null */
  reversedLedgerUuids: string[] | null;
}

/** GET /ael/ledger/entries/detail 回應的 entry 區塊；僅型別化本次會使用的沖帳狀態與折讓原單摘要欄位 */
export interface EntryDetailEntryDto {
  /** 交易編號 */
  orderCode: string;
  /** 0進項／1進折／2銷項／3銷折 */
  entryType: number;
  /** 交易發生日（ISO 字串） */
  transactionDate: string | null;
  /** 交易對象名稱 */
  counterpartyName: string | null;
  /** 總金額 */
  totalAmount: number;
  /** 淨額 */
  netAmount: number;
  /** 稅額 */
  taxAmount: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 已沖金額（元） */
  settledAmount: number;
  /** 未沖金額（元） */
  remainingAmount: number;
  /** 0平衡 1超沖 2少沖 */
  settlementStatus: number;
  /** 費用類別／收入科目官方科目 id，對應 /ael/subject/official/list/latest 的 id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  /** 銷售管道 uuid；未指定時為 null */
  paymentChannelUuid: string | null;
}

/** GET /ael/ledger/entries/detail 回應的單筆沖帳關聯；僅型別化本次會使用的欄位 */
export interface EntryDetailSettlementDto {
  /** receivable_payable_relations.uuid，供列表 key 使用 */
  relationUuid: string;
  /** 沖之前剩餘 */
  beforeSettlementAmount: number;
  /** 沖之後剩餘 */
  afterSettlementAmount: number;
  /** 本次沖帳金額 */
  settlementAmount: number;
  /** true＝沖完後原單仍有餘額；false＝已結清（含超沖） */
  isOpen: boolean;
  /** 關聯備註 */
  remark: string | null;
  /** 結算帳 header；本次只使用 entryDate（入帳日期） */
  settlement: { entryDate: string | null } | null;
}

/** GET /ael/ledger/entries/detail 回應的單筆沖帳事件；供「沖帳紀錄」卡片的恢復／編輯操作使用 */
export interface EntryDetailSettleEventDto {
  /** settle_events.uuid，恢復沖帳時需傳入 */
  settleEventUuid: string;
  /** 0 手動沖帳／2 匯總沖帳 */
  reconMethod: number;
  /** 0 銷項／1 進項 */
  side: number;
  /** 付款／收款日，YYYYMMDD */
  paymentDate: string;
  /** 帳面沖帳金額 */
  settleAmount: number;
  /** 實際收付（銷項為存入、進項為付款） */
  cashAmount: number;
  /** 是否已撤銷 */
  isReverse: boolean;
  /** 目前是否可撤銷（未撤銷且無更新的未撤銷事件） */
  canReverse: boolean;
  createdAt: string;
}

/** GET /ael/ledger/settle/event/list 回應中，展開明細單筆原單的欄位 */
export interface SettleEventListDetailDto {
  /** 原單交易 uuid */
  ledgerUuid: string;
  /** 憑證開立日，YYYYMMDD */
  voucherDate: string;
  /** 發票字軌＋號碼；無票為空字串 */
  voucherNumber: string;
  /** 「買受人」或「賣方」（依 side 決定文字） */
  counterpartyLabel: string;
  /** 買受人／賣方名稱 */
  counterpartyName: string;
  /** 該原單本次分配到的沖帳金額 */
  amount: number;
  /** 原單交易金額（正值） */
  originAmount: number;
  /** 沖前餘額 */
  balanceBefore: number;
  /** 沖後餘額 */
  balanceAfter: number;
  /** 憑證摘要 */
  summary: string;
}

/** GET /ael/ledger/settle/event/list 回應單筆沖帳事件；供「沖帳紀錄」清單顯示與就地復原使用 */
export interface SettleEventListItemDto {
  /** settle_events.uuid，復原時要傳入 */
  settleEventUuid: string;
  /** 0 手動沖帳／2 匯總沖帳；決定復原時要打哪支 API */
  reconMethod: number;
  /** 0 銷項／1 進項 */
  side: number;
  /** 收／付款日，YYYYMMDD */
  paymentDate: string;
  /** 沖帳建立時間，ISO 格式（含時區位移） */
  createdAt: string;
  /** 帳面沖帳金額 */
  settleAmount: number;
  /** 實際收付金額（銷項為存入、進項為付款） */
  cashAmount: number;
  /** 目前是否可撤銷（未撤銷且無更新的未撤銷事件） */
  canReverse: boolean;
  /** 進項＝廠商名；銷項＝銷售管道名 */
  counterpartyName: string;
  /** 收／付款管道顯示名，一次沖帳可能拆多個管道 */
  targetNames: string[];
  /** 本批原單筆數 */
  itemCount: number;
  /** 展開明細，一次帶回不分頁 */
  details: SettleEventListDetailDto[];
  /** 本批原單合計金額 */
  originAmount: number;
  /** 本批沖前餘額合計 */
  balanceBefore: number;
  /** 本批沖後餘額合計 */
  balanceAfter: number;
}

/** GET /ael/ledger/settle/event/list 回應 data 區塊 */
export interface SettleEventListResult {
  /** 符合條件總筆數（不含已復原） */
  total: number;
  page: number;
  pageSize: number;
  items: SettleEventListItemDto[];
}

/** GET /ael/ledger/settle/event 回應；依沖帳事件反查關聯交易 uuid，只回 uuid 陣列，
 *  不含憑證欄位——顯示憑證明細需再逐筆打 fetchEntryDetail（見 settleEventOrigins.ts）。
 *  實測回應無 api.md 文件所示的扁平 bankAccountUuid 欄位，銀行帳戶資訊實際藏在
 *  depositChannels（side=0 銷項）或 paymentChannels（side=1 進項）各管道內，需自行找 isBankAccount 那筆。 */
export interface SettleEventRelationsResult {
  settleEventUuid: string;
  /** 0 手動／1 即沖／2 匯總／4 銀行提匯等 */
  reconMethod: number;
  /** 0 銷項／1 進項 */
  side: number;
  /** 付款／收款日，YYYYMMDD */
  paymentDate: string;
  settleAmount: number;
  cashAmount: number;
  isReverse: boolean;
  /** 收款管道；僅 side=0（銷項）回傳 */
  depositChannels?: SettleChannel[];
  /** 付款管道；僅 side=1（進項）回傳 */
  paymentChannels?: SettleChannel[];
  /** 主結算交易 uuid */
  mainSettlementLedgerUuid: string;
  /** 業務原單交易 uuid */
  originLedgerUuids: string[];
  /** 手續費交易 uuid */
  feeLedgerUuids: string[];
  /** 其他減項交易 uuid */
  deductionLedgerUuids: string[];
}

/** GET /ael/ledger/entries/detail 回應；僅型別化 invoice 區塊與沖帳相關子集
 *  （entry／settlements 其餘欄位如 direction／status 等本次不使用）。
 *  invoice 沒有關聯發票的交易（如未開立發票的應收帳款）會是 null */
export interface EntryDetailResult {
  entry: EntryDetailEntryDto;
  invoice: EntryInvoiceDetailDto | null;
  settlements: EntryDetailSettlementDto[];
  /** 此原單相關沖帳事件（供撤銷）；無則空陣列 */
  settleEvents: EntryDetailSettleEventDto[];
  /** 是否為折讓；api.md 200 範例 JSON 未含此欄位（只有 schema 表格記載），故為選填 */
  isAllowance?: boolean;
  /** 如果是查折讓單，這邊顯示原單交易 uuid；同上為選填 */
  originLedgerUuid?: string;
  /** 關聯折讓單；同上為選填，讀取時應搭配 ?? [] */
  allowances?: EntryDetailAllowanceDto[];
}

/** POST /ael/ledger/settle/reverse 與 /ael/ledger/reconciliation/settle/reverse 共用 body */
export interface ReverseSettleBody {
  companyUuid: string;
  /** settle_events.uuid */
  settleEventUuid: string;
}

/** GET /ael/ledger/entries/dailyDetail 單筆分錄 */
export interface DailyDetailLineDto {
  rocYear: string;
  /** 傳票號 */
  voucherNo: string;
  seq: string;
  /** 傳票類型：1=現金收入、2=現金支出、3=轉帳 */
  voucherType: string;
  /** 民國日期 YYYMMDD，例 '1150807' */
  rocDate: string;
  /** 會計編號；公司子科目優先，否則官方代碼。僅 GET /ael/ledger/daily 回傳 */
  subjectCode?: string;
  /** 會計科目名稱；若該筆分錄選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆分錄未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  /** 對方科目/對象代碼（目前多為空） */
  counterpartyCode: string;
  summary: string;
  /** 借貸別：'1'=借、'2'=貸 */
  debitCredit: '1' | '2';
  amount: number;
  voucherCategory: string;
  printFlag: string;
  taxAmount: string;
  ledgerUuid: string;
  lineUuid: string;
  settleEventUuid?: string;
  isReverse: boolean;
  /** 分錄建立日 YYYYMMDD */
  createdDate: string;
  /** 同傳票內列排序 */
  sortOrder: number;
  /** 摘要異動來源：0 系統／1 手動改摘要；GET /ael/ledger/entries/dailyDetail 不保證回傳 */
  updateBy?: number;
}

/** GET /ael/ledger/daily 的單張傳票 */
export interface JournalVoucherDto {
  voucherNo: string;
  rocYear: string;
  rocDate: string;
  /** 傳票日西元 YYYYMMDD */
  createdDate: string;
  voucherType: string;
  ledgerUuid: string;
  /** 僅關聯單一沖帳事件時帶出 */
  settleEventUuid?: string;
  isReverse: boolean;
  /** 本頁內該傳票借方合計（元）；傳票跨頁時只計本頁部分 */
  debitAmountSum: number;
  /** 本頁內該傳票貸方合計（元）；傳票跨頁時只計本頁部分 */
  creditAmountSum: number;
  lines: DailyDetailLineDto[];
}

/** GET /ael/ledger/daily 回應 data（日記帳中心列表查詢） */
export interface JournalCenterResult {
  vouchers: JournalVoucherDto[];
  /** 符合條件之分錄列總數（非傳票數） */
  total: number;
  page: number;
  count: number;
}

/** PATCH /ael/ledger/daily/summary body（修改分錄摘要） */
export interface UpdateEntrySummaryBody {
  companyUuid: string;
  /** 分錄行 uuid，即列表的 lineUuid */
  ledgerEntryLinesUuid: string;
  summary: string;
}

/** PATCH /ael/ledger/daily/summary 回應 data */
export interface UpdateEntrySummaryResult {
  lineUuid: string;
  summary: string;
  updateBy: number;
}

/** GET /ael/ledger/entries/dailyDetail 回應 data */
export interface DailyDetailResult {
  ledgerUuid: string;
  settleEventUuids: string[];
  lines: DailyDetailLineDto[];
}

/** POST /ael/bankAccounts/transactions body */
export interface BankTransactionsBody {
  companyUuid: string;
  bankAccountUuid: string;
  /** 起時間 YYYYMMDD */
  dateFrom: string;
  /** 迄時間 YYYYMMDD */
  dateTo: string;
  /** 一頁資料筆數 */
  limit: number;
  page: number;
}

/** 銀行帳戶相關的單筆沖帳事件 */
export interface BankSettleEventDto {
  /** 沖帳事件uuid */
  settleEventUuid: string;
  /** 0手動／1即沖／2匯總／4銀行提匯等 */
  reconMethod: number;
  /** 0銷項／1進項 */
  side: number;
  /** YYYYMMDD */
  paymentDate: string;
  /** 實際沖帳金額 */
  settleAmount: number;
  cashAmount: number;
  /** 0存入／1付出 */
  cashDirection: number;
  /** 是交易恢復嗎 */
  isReverse: boolean;
  /** 交易原單uuid */
  mainSettlementLedgerUuid: string;
  /** 交易關聯單uuid */
  originLedgerUuids: string[];
  /** 所有交易關聯單科目id */
  originOfficialAccountingSubjectIds: number[];
  primaryOriginLedgerUuid: string;
  /** 最早的那筆交易關聯單科目id */
  primaryOfficialAccountingSubjectId: number;
  /** 有發票嗎 */
  hasInvoice: boolean;
  /** 廠商名稱 */
  counterpartyName: string;
  /** 銷售管道名稱 */
  paymentChannelName: string;
  /** 備註；counterpartyName 為空字串時的顯示備援 */
  memo: string | null;
  createdAt: string;
  /** 此沖帳事件關聯的原單明細，與 originLedgerUuids 同序 */
  details: BankSettleEventDetailDto[];
}

/** 銀行沖帳事件關聯的單筆原單明細（BankSettleEventDto.details／BankTransactionDetailResult.details） */
export interface BankSettleEventDetailDto {
  /** 原單交易 uuid */
  ledgerUuid: string;
  /** 交易編號 */
  orderCode: string;
  /** 0進項／1進折／2銷項／3銷折 */
  entryType: number;
  /** 交易對象名稱 */
  counterpartyName: string;
  /** 科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱 */
  subjectName: string;
  /** 交易發生日 YYYYMMDD */
  transactionDate: string;
  /** 發票字軌＋號碼；無票為空字串 */
  voucherNumber: string;
  /** 原單金額 */
  originAmount: number;
  /** 本事件對該原單的沖帳金額（非原單累計已沖金額） */
  amount: number;
}

/** POST /ael/bankAccounts/transactions 回應 data */
export interface BankTransactionsResult {
  bankAccountUuid: string;
  items: BankSettleEventDto[];
  /** 全部資料筆數 */
  total: number;
  limit: number;
  page: number;
  /** 整個查詢期間的存入／支出合計，不受 limit/page 影響 */
  summary: BankTransactionsSummaryDto;
}

/** BankTransactionsResult.summary：整個查詢期間的存入／支出合計，排除 isReverse 的事件 */
export interface BankTransactionsSummaryDto {
  depositTotal: number;
  expenseTotal: number;
}

/** GET /ael/bankAccounts/transactions/detail query */
export interface BankTransactionDetailQuery {
  companyUuid: string;
  bankAccountUuid: string;
  settleEventUuid: string;
}

/** GET /ael/bankAccounts/transactions/detail 回應 data */
export interface BankTransactionDetailResult extends BankSettleEventDto {
  bankAccountUuid: string;
  /** 主原單發票圖片網址；無則 null */
  invoicePicUrl: string | null;
}

/** POST /ael/bankAccounts/cashMovements body：建立一筆銀行直接提／匯款 */
export interface CashMovementBody {
  companyUuid: string;
  bankAccountUuid: string;
  /** 0 匯入／1 提出 */
  cashDirection: number;
  amount: number;
  /** YYYYMMDD */
  paymentDate: string;
  /** 科目id；選到子科目時仍傳父科目 id，子科目另見 companyAccountingSubjectUuid */
  officialAccountingSubjectId: number;
  /** 公司自訂子科目 uuid；選填，僅選到子科目時傳（見 OfficialSubjectDto.children） */
  companyAccountingSubjectUuid?: string;
  memo: string;
}

/** POST /ael/bankAccounts/cashMovements 回應 data */
export interface CashMovementResult {
  /** 交易uuid */
  ledgerEntryUuid: string;
  /** 交易編號 */
  orderCode: string;
  /** 沖帳事件uuid */
  settleEventUuid: string;
  bankAccountUuid: string;
  /** 0匯入／1提出 */
  cashDirection: number;
  amount: number;
  /** YYYYMMDD */
  paymentDate: string;
}

/**
 * 營業稅中心：指定期別進／銷項發票列表（POST /ael/vat/input/filter、/ael/vat/output/filter）body。
 * 兩支端點 body 結構完全相同，共用同一型別。
 */
export interface VatInvoiceFilterBody {
  companyUuid: string;
  /** 民國年 */
  cmsYear: number;
  /** 期別 1/3/5/7/9/11 */
  cmsPhase: number;
  /** 選填；字軌+號碼模糊比對 */
  invoiceNumber?: string;
  /** 選填；金額下限，比對 invoice amount */
  amountFrom?: number;
  /** 選填；金額上限，比對 invoice amount */
  amountTo?: number;
  /** 選填；起日，西元 YYYYMMDD */
  dateFrom?: string;
  /** 選填；迄日，西元 YYYYMMDD */
  dateTo?: string;
  /** 選填；統一編號，進項比對賣方、銷項比對買方 */
  taxIdNumber?: string;
  /** 選填；公司名稱模糊比對，進項比對賣方、銷項比對買方 */
  companyName?: string;
  /** 選填；true＝作廢、false＝非作廢，省略＝不篩 */
  isVoid?: boolean;
  /** 選填；預設 10 */
  limit?: number;
  /** 選填；預設 1 */
  page?: number;
}

/** 營業稅中心進／銷項發票列表單筆項目；兩支端點回應結構相同，共用同一型別 */
export interface VatInvoiceItemDto {
  invoiceUuid: string;
  /** 發票字軌 */
  invoiceTrack: string;
  /** 發票號碼 */
  invoiceNumber: string;
  /** 發票字軌+發票號碼 */
  voucherNumber: string;
  /** 民國年 YYYMMDD */
  invoiceDate: string;
  /** 未稅銷售額 */
  sales: number;
  /** 稅額 */
  businessTax: number;
  /** 總額 */
  amount: number;
  /** 免稅銷售額 */
  taxFreeAmount: number;
  /** 0一般／1折讓 */
  isDebit: number;
  /** 2進項／3銷項 */
  buyOrSell: number;
  ourInvoiceType: number;
  /** 公司名稱 */
  companyName: string;
  /** 買方統編 */
  buyerTaxIdNumber: string;
  /** 賣方統編 */
  sellerTaxIdNumber: string;
  /** 交易uuid */
  ledgerUuid: string;
  /** 交易編號 */
  orderCode: string;
  /** 0:進項交易，1:進折交易，2:銷項交易，3:銷折交易 */
  entryType: number;
  /** 0:業務原單 1:沖帳結算付款帳 */
  entryKind: number;
  /** 0:收入(銷項)，1:支出(進項)，2:應收(銷項)，3:應付(進項)，4:其他 */
  direction: number | null;
  /** 廠商名稱 */
  counterpartyName: string | null;
  /** 科目id；恆為父科目 id */
  officialAccountingSubjectId: number;
  /** 科目名稱；若該筆交易選了子科目，此欄位優先回傳子科目名稱 */
  subjectName: string;
  /** 公司自訂子科目 uuid；該筆交易未選子科目時為 undefined */
  companyAccountingSubjectUuid?: string;
  /** 作廢狀態 */
  isVoid: boolean;
  /** 申報狀態，1=已申報、2=未申報 */
  declared: number;
  /** 可扣抵狀態，1=可扣抵、2=不可扣抵 */
  deductible: number;
}

/**
 * 營業稅中心進／銷項發票列表回應（data 內容）。totalSales／totalBusinessTax／totalAmount
 * 為篩選後不分頁的合計，pageSales／pageBusinessTax／pageAmount 為本頁 items 合計
 * （皆折讓以負值計入），前端不得自行加總，一律直接顯示這六個欄位。
 */
export interface VatInvoiceFilterResult {
  items: VatInvoiceItemDto[];
  /** 總筆數 */
  total: number;
  /** 一頁資料筆數 */
  limit: number;
  page: number;
  /** 篩選後不分頁；折讓以負值計入 */
  totalSales: number;
  /** 篩選後不分頁；折讓以負值計入 */
  totalBusinessTax: number;
  /** 篩選後不分頁；折讓以負值計入 */
  totalAmount: number;
  /** 本頁 items 的 sales 合計 */
  pageSales: number;
  /** 本頁 items 的 businessTax 合計 */
  pageBusinessTax: number;
  /** 本頁 items 的 amount 合計 */
  pageAmount: number;
}

/** 營業稅中心：計算本期銷／進發票金額與應納營業稅（GET /ael/vat/periodSummary）回應 data */
export interface VatPeriodSummaryDto {
  /** 民國年 */
  cmsYear: number;
  /** 期別 */
  cmsPhase: number;
  /** 銷項非作廢 amount 合計；折讓以負值計入 */
  outputInvoiceAmountTotal: number;
  /** 進項非作廢 amount 合計；折讓以負值計入 */
  inputInvoiceAmountTotal: number;
  /** 銷項稅合計 − 進項稅合計；可為負 */
  businessTaxTotal: number;
}

/**
 * 勞報單相關端點的 DTO／請求／回應型別（/ael/labour/*，見 Apifox EasyTax_Lite 專案「勞報單」分類）。
 * ⚠️ 已知後端規格與畫面設計有落差之處，逐一標註於各欄位／型別註解中。
 */

/** 有資料的勞務提供年月（GET /ael/labour/date 回應項目），西元年，DESC 排序 */
export interface LabourDateDto {
  year: number;
  month: number;
}

/**
 * 勞報單主列表篩選（POST /ael/labour/data/filter）請求體。不分頁，回應依 createTime DESC 排序。
 * ⚠️ isSign 為後端必填欄位，故無法直接對應畫面的「全部」選項；「全部」時請改用
 * fetchLabourListAllSignStatus（見 @/api/labour），分別查已簽署／未簽署後前端合併。
 */
export interface LabourFilterBody {
  companyUuid: string;
  /** 勞務提供年（西元） */
  year: number;
  /** 0 或省略＝全年，1–12＝該月 */
  month?: number;
  /** false→signStatus=0；true→1 */
  isSign: boolean;
  /** 姓名 LIKE */
  name?: string;
  /** 服務名稱 LIKE */
  serviceName?: string;
  payableAmountMin?: number;
  payableAmountMax?: number;
  withholdingTaxMin?: number;
  withholdingTaxMax?: number;
  secondHealthInsuranceFeeMin?: number;
  secondHealthInsuranceFeeMax?: number;
  /** 勞務日期起，格式 YYYYMMDD */
  serviceDateStart?: string;
  /** 勞務日期迄，格式 YYYYMMDD */
  serviceDateEnd?: string;
  /** 給付日期起，格式 YYYYMMDD */
  paymentDateStart?: string;
  /** 給付日期迄，格式 YYYYMMDD */
  paymentDateEnd?: string;
}

/**
 * 勞報單單筆資料，列表篩選（POST /ael/labour/data/filter）與單筆詳情（GET /ael/labour）共用。
 * ⚠️ nationality 為後端回傳的中文描述（例「本國人」／「本國籍」），非代碼，且可能為 null；
 * 請用 parseNationality 還原成 LaborNationalityCode 再判斷，不要直接比對字串。
 * serviceType 為 '50'｜'9A'｜'9B'。
 */
export interface LabourFormDto {
  labourUuid: string;
  companyUuid: string;
  name: string;
  nationality: string | null;
  isUnionInsured: boolean;
  phone: string;
  serviceType: string;
  serviceName: string;
  /** 勞務提供日－年（西元） */
  year: number;
  month: number;
  day: number;
  identifyNumber: string;
  address: string;
  addressPostal: string;
  payableAmount: number;
  withholdingTax: number;
  secondHealthInsuranceFee: number;
  actualPaymentAmount: number;
  idPicFront: string;
  idPicBack: string;
  passportPic: string;
  healthInsurancePic: string;
  /** 0 未簽署、1 已簽署 */
  signStatus: number;
  createTime: string;
  signTime: string;
  signPic: string;
  /** 給付日－年（西元） */
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  /** 對應扣繳首頁的編號欄，由後端流水號補齊 */
  withholdingId: string;
  /** 交易編號（無票應付立帳）；2026-09-10 後端已在 GET /ael/labour、POST /ael/labour/data/filter 補上，已實測確認 */
  orderCode: string;
  withholdingRemitDate: string;
  nhiRemitDate: string;
  nhiDeclareDate: string;
  isRemitNhi: boolean;
  isRemitWithholding: boolean;
  isNhiDeclare: boolean;
  /** 國家代碼，對應 GET /ael/labour/country 的 id；簽署（PATCH）完成前多為 0 */
  countryCode: number;
  /** 所得類別代碼（9A 業別／9B 費用別代號），PATCH /ael/labour 時需沿用此值送出 */
  code: number;
  countryName: string;
}

/**
 * 創建勞報單（POST /ael/labour）請求體。
 * ⚠️ address／addressPostal 為後端必填，但畫面設計上這兩欄位留到簽署頁（PATCH /ael/labour）才由
 * 勞務提供者本人填寫；建立時若尚未知悉，一律送出空字串。
 */
export interface CreateLabourBody {
  companyUuid: string;
  name: string;
  /** 0 本國籍／1 外國籍在台滿 183 天／2 外國籍未滿 183 天 */
  nationality: 0 | 1 | 2;
  isUnionInsured: boolean;
  phone: string;
  /** 50｜9A｜9B */
  serviceType: string;
  serviceName: string;
  year: number;
  month: number;
  day: number;
  identifyNumber: string;
  address: string;
  addressPostal: string;
  payableAmount: number;
  withholdingTax: number;
  secondHealthInsuranceFee: number;
  actualPaymentAmount: number;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  incomeTypeCode?: number;
}

/** 創建勞報單（POST /ael/labour）成功回應 data */
export interface CreateLabourResult {
  /** 勞報單 uuid */
  labourUuid: string;
  /** 無票應付立帳 ledger uuid */
  ledgerUuid: string;
  /** 交易編號（GET /ael/labour、POST /ael/labour/data/filter 現在也會回傳此欄位，見 LabourFormDto.orderCode） */
  orderCode: string;
}

/**
 * 更新勞報單基本資料，即簽署頁最後一步（PATCH /ael/labour）請求體。
 * ⚠️ 無業別／費用別代號碼表 API，incomeTypeCode 沿用 GET /ael/labour 回應的 code 欄位送出。
 */
export interface UpdateLabourBasicInfoBody {
  labourUuid: string;
  identifyNumber: string;
  address: string;
  addressPostal: string;
  /** 國籍代碼，對應 GET /ael/labour/country 的 id */
  countryId: number;
  incomeTypeCode: number;
}

export interface UpdateLabourBasicInfoResult {
  labourUuid: string;
  /** 固定為 1（已簽署） */
  signStatus: number;
}

/** 試算勞報單扣繳／二代健保／實付（POST /ael/labour/calculate）請求體 */
export interface LabourCalculateBody {
  /** 0=本國籍(TW)／1=外國籍在台滿 183 天(RT183D)／2=外國籍未滿 183 天(NRT183D) */
  nationality: 0 | 1 | 2;
  /** 50｜9A｜9B */
  serviceType: string;
  /** 是否投保於工會；true 時二代健保費（ghi）固定為 0 */
  sghi: boolean;
  amount: number;
}

export interface LabourCalculateResult {
  /** 扣繳稅額 */
  tax: number;
  /** 二代健保費 */
  ghi: number;
  /** 實付＝amount − tax − ghi */
  apa: number;
}

export interface UpdateLabourPaymentDateBody {
  companyUuid: string;
  labourUuid: string;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
}

export interface UpdateLabourPaymentDateResult {
  labourUuid: string;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  entryDate: string;
}

/** 刪除勞報單（DELETE /ael/labour，query 參數 companyUuid＋labourUuid，2026-09-11 後端新增，實測確認） */
export interface DeleteLabourResult {
  deleted: boolean;
  labourUuid: string;
  ledgerEntryUuid: string;
}

/**
 * 簽署勞報單（POST /ael/labour/sign，multipart/form-data）回應。
 * ⚠️ 規格書僅列出 labourUuid 為請求欄位，檔案表單欄位名沿用此回應 files 內的 key
 * （sign_pic／id_pic_front／id_pic_back／passport_pic／health_insurance_pic），實際欄位名待後端確認。
 */
export interface LabourSignResult {
  labourUuid: string;
  /** 僅含本次有上傳的欄位 */
  files: Partial<Record<'sign_pic' | 'id_pic_front' | 'id_pic_back' | 'passport_pic' | 'health_insurance_pic', string>>;
}

/** 國籍碼表（GET /ael/labour/country）項目 */
export interface LabourCountryDto {
  id: number;
  abbreviation: string;
  nameEn: string;
  nameZh: string;
}

/** 勞務提供者資料（GET /ael/labour/provider、GET /ael/labour/provider/name、POST /ael/labour/provider 共用結構） */
export interface LabourProviderDto {
  providerUuid: string;
  companyUuid: string;
  name: string;
  phone: string;
  identifyNumber: string;
  residencePermitNumber: string;
  passportNumber: string;
  address: string;
  idPicFront: string;
  idPicBack: string;
  residencePermitPicFront: string;
  residencePermitPicBack: string;
  passportPic: string;
  createTime: string;
  updateTime: string;
  /** ⚠️ 規格為 string（中文描述），實測目前不一定回傳；請用 parseNationality 還原 */
  nationality: string | number | null;
  countryCode: number;
  /** 50｜9A｜9B */
  incomeCode: string;
  code: number;
}

/** Upsert 勞務提供者（POST /ael/labour/provider）請求體；providerUuid 留空＝新增 */
export interface SaveLabourProviderBody {
  providerUuid?: string;
  companyUuid: string;
  name: string;
  phone?: string;
  identifyNumber?: string;
  residencePermitNumber?: string;
  passportNumber?: string;
  address?: string;
  idPicFront?: string;
  idPicBack?: string;
  residencePermitPicFront?: string;
  residencePermitPicBack?: string;
  passportPic?: string;
  /** 0 本國籍／1 外國籍在台滿 183 天／2 外國籍未滿 183 天；⚠️ 規格書仍寫 string，此處依約定送 int */
  nationality?: 0 | 1 | 2;
  countryCode?: number;
  incomeCode?: string;
  code?: number;
}

/**
 * 員工 DTO，對應 Apifox「員工」分類（/ael/employee、/ael/employees/*）回應項目。
 * ⚠️ employmentStatus 規格未寫明語意，依回應範例（employmentStatus: 1 且 quitDate: null）判定 1=在職／0=離職。
 */
export interface EmployeeDto {
  id: number;
  name: string;
  idNumber: string;
  phoneNumber: string;
  email: string;
  /** 1 在職／0 離職 */
  employmentStatus: number;
  /** 身分證正面，GCS object path */
  idCardFront: string;
  /** 身分證反面，GCS object path */
  idCardBack: string;
  householdAddress: string;
  contactAddress: string;
  /** 健保投保級距 id；null＝無投保 */
  nhiLevelId: number | null;
  nhiAmount: number;
  nhiDependents: number;
  /** ISO 字串 */
  onboardDate: string;
  companyUuid: string;
  createdAt: string;
  updatedAt: string;
  /** 到職年，西元年（2026-09-10 後端已由民國改為西元，已實測確認） */
  onboardYear: number;
  /** 到職月 1–12 */
  onboardMonth: number;
  /** ISO 字串；在職中為 null */
  quitDate: string | null;
  /** 離職年，西元年（2026-09-10 後端已由民國改為西元）；在職中為 0 */
  quitYear: number;
  /** 離職月；在職中為 0 */
  quitMonth: number;
  voluntaryPensionRate: number;
  /** 勞保投保級距 id；null＝無投保 */
  laborLevelId: number | null;
  /** YYYY-MM-DD；無投保時為 null */
  laborInsuranceStartDate: string | null;
  laborAmount: number;
  jobTitle: string | null;
  /** 勞退月提投保級距 id；null＝無自提 */
  laborPensionLevelId: number | null;
  laborPensionAmount: number;
  isHead: boolean;
}

/**
 * 新增／更新員工（POST／PATCH /ael/employee）請求體。
 * ⚠️ 讀寫語意不對稱：onboardDate／quitDate 讀回為 ISO 字串，寫入需為 unix seconds；
 * laborInsuranceStartDate 讀回為 YYYY-MM-DD，寫入需為 YYYYMMDD（空字串＝到職日）。
 */
export interface SaveEmployeeBody {
  /** 更新時帶入，新增可省略 */
  id?: number;
  name: string;
  idNumber: string;
  phoneNumber: string;
  email: string;
  employmentStatus: number;
  idCardFront: string;
  idCardBack: string;
  householdAddress: string;
  contactAddress: string;
  nhiLevelId: number | null;
  nhiDependents: number;
  /** unix seconds */
  onboardDate: number;
  /** unix seconds；在職中傳 null */
  quitDate: number | null;
  companyUuid: string;
  voluntaryPensionRate: number;
  laborLevelId: number | null;
  /** YYYYMMDD；空字串＝到職日 */
  laborInsuranceStartDate: string;
  laborPensionLevelId: number | null;
  laborAmount: number;
  nhiAmount: number;
  laborPensionAmount: number;
  jobTitle: string;
  isHead: boolean;
}

/** 撈取員工列表（GET /ael/employee）回應；pagination 與 data 同級，非包在 data 內，故不能直接用 apiFetch 拆封 */
export interface EmployeeListResult {
  list: EmployeeDto[];
  pagination: { page: number; pageSize: number; totalSize: number };
}

/** 上傳員工身分證（POST /ael/employee/upload）回應 data */
export interface EmployeeIdCardUploadResult {
  /** GCS object path，直接存入 idCardFront／idCardBack */
  img: string;
}

/** GET /ael/employee/form 回應單筆；年份為西元年（2026-09-10 實測確認） */
export interface SalaryYearMonthDto {
  year: number;
  month: number;
}

/** 健保／勞保／勞退投保級距（GET /ael/salary/insurance）單一級距項目 */
export interface InsuranceGradeDto {
  id: number;
  /** 0＝無投保 */
  grade: number;
  salaryMin: number;
  /** 最高級距可能為 null（無上限） */
  salaryMax: number | null;
  isParttime: boolean;
  effectiveStart: string;
  effectiveEnd: string;
}

/**
 * GET /ael/salary/insurance 回應（西元年）。
 * 2026-09-10 後端新增此端點取代舊的 GET /ael/onboarding/salary/insurance（沿用相同回應結構，
 * 信封欄位為標準大寫 errorCode，不再需要 client.ts 的小寫 errorcode 相容處理）。
 */
export interface InsuranceGradesResult {
  laborGrades: InsuranceGradeDto[];
  laborPensionGrades: InsuranceGradeDto[];
  nhiGrades: InsuranceGradeDto[];
}

/**
 * 薪資明細（/ael/salary/*，見 Apifox EasyTax_Lite 專案「薪資」分類）。
 * ⚠️ 年制對照（皆已實測或後端確認為西元）：
 *   GET /ael/salary、GET /ael/salary/declare/month、GET /ael/salary/allsalary、
 *   POST /ael/salary 的 year／paymentYear（paymentYear 已由後端確認，2026-09-10）、
 *   calculate/insurance 的 year、calculate/other 的 year、calculate/rateValue 的 paymentYear
 *   （allsalary 於 2026-09-10 由民國改西元、calculate/rateValue 的 paymentYear 同日也改成西元
 *   且會擋民國值，回 `errorCode 0003「paymentYear/paymentMonth 無效（paymentYear 須為西元）」`）
 */

/**
 * GET /ael/salary 內層薪資列。2026-09-11 後端已補上完整 schema 並實測驗證，欄位包含：
 * `uuid`（主鍵，取代原本的 `id`，已無 `id` 欄位）、薪資金額欄位（同 SaveSalaryBody）、
 * 員工快照欄位（`employee_name`／`idNumber`／`contactAddress` 等）、
 * 繳款／申報狀態欄位（`isRemitWithholding`／`withholdingRemitDate`／`isRemitNhi`／`nhiRemitDate`／
 * `isNhiDeclare`／`nhiDeclareDate`／`withholdingId`／`code`／`status`，比照勞報單但目前前端尚未使用，
 * 見待辦）、`laborDays`、`nhiCompanyAmount`／`nhiGovernmentAmount`／`laborCompanyAmount` 等公司/政府負擔
 * 參考值。仍維持 `Record<string, unknown>` 而非具名 interface，因 salaryMapper.ts 的別名探測策略本身就
 * 是為了容錯欄位命名再變動而設計，改寫成強型別對現有防禦性寫法幫助有限，且會擴大這次變更範圍。
 */
export type SalaryRowDto = Record<string, unknown>;

/** GET /ael/salary 回應；pagination 與 data 同級（比照 EmployeeListResult），需改用 apiFetchEnvelope 取得 */
export interface SalaryMonthResult {
  /**
   * key 為給付日 YYYYMMDD。⚠️ 實測證實：key 為 '00000000' 的陣列是後端為「該月尚無薪資列的員工」
   * 自動產生的佔位列（id 為 null、金額欄位多為 0，但仍帶員工快照欄位），非真實薪資資料，
   * 前端一律略過（見 salaryMapper.ts）。
   */
  byPaymentDate: Record<string, SalaryRowDto[]>;
  pagination: { pageSize: number; totalSize: number };
}

/**
 * GET /ael/salary/declare/month 回應；欄位名與 feature 層 PayrollMonthSummary 完全同名，可直接餵給畫面。
 * 後端已確認（2026-09-11）四欄公式：
 * - declareSalaryTotal ＝ Σ(固定+非固定+自訂加項−請假−勞退自提−自訂減項)
 * - payableSalaryTotal ＝ Σ(已存的 totalSalary，即實付合計)
 * - fixedSalaryTotal   ＝ Σ(固定薪資−請假)
 * - nonFixedSalaryTotal ＝ Σ(非固定薪資)
 * 申報薪資總額（declareSalaryTotal）會扣勞退自提、含自訂加減項；加班費/伙食費/勞健保/扣繳稅/二代健保
 * 皆不進這四欄的加減。
 */
export interface SalaryDeclareMonthResult {
  declareSalaryTotal: number;
  payableSalaryTotal: number;
  fixedSalaryTotal: number;
  nonFixedSalaryTotal: number;
}

/**
 * GET /ael/salary/allsalary 回應中的年度彙總。後端已確認（2026-09-11）：`year`／`paymentYear` 參數皆可用、
 * 皆為西元；summary 只有全年加總，沒有逐月拆分欄位，前端仍需另外呼叫 declare/month 取得月統計。
 */
export interface AllSalarySummaryDto {
  totalCount: number;
  totalFixedSalary: number;
  totalNonFixedSalary: number;
  totalOvertimePay: number;
  totalMealAllowance: number;
  totalAttendanceDeduction: number;
  totalVolPension: number;
  totalTaxWithheld: number;
  totalLaborInsurance: number;
  totalHealthInsurance: number;
  totalNhiAmount: number;
  totalOther: number;
  totalSalary: number;
}

/**
 * GET /ael/salary/allsalary 回應；⚠️ summary 與 data 同級（實測驗證），需改用 apiFetchEnvelope 取得。
 * data 為 MM → MMDD → SalaryRowDto[]（查詢年度為西元年，2026-09-10 起，見 fetchAllSalary）。
 */
export interface AllSalaryResult {
  byMonth: Record<string, Record<string, SalaryRowDto[]>>;
  summary: AllSalarySummaryDto;
}

/** POST /ael/salary（Upsert 單筆薪資列）請求體 */
export interface SaveSalaryBody {
  companyUuid: string;
  employeeId: number;
  /** 西元年（比對姊妹專案 EASYTAX 規格確認） */
  year: number;
  month: number;
  /** 西元年（後端已確認，2026-09-10）。注意 `calculate/rateValue` 的同名 `paymentYear` 卻是民國，兩者命名相同、年制不同，不可類推 */
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  /** 固定薪資 */
  fixedSalary?: number;
  /** 非固定薪資 */
  nonFixedSalary?: number;
  /** 加班費 */
  overtimePay?: number;
  /** 伙食費 */
  mealAllowance?: number;
  /** 請假/遲到/早退 */
  attendanceDeduction?: number;
  /** 勞退自提金額（後端已確認，2026-09-11：與 GET 回應虛擬欄位 voluntaryPensionAmount 同一概念，此欄位入 DB、後者為即時重算不存表） */
  volPension?: number;
  /** 薪資扣繳 */
  taxWithheld?: number;
  /** 勞保（員工負擔，入 DB；GET 回應另有 laborEmployeeAmount 虛擬參考值，優先採用此欄位） */
  laborInsurance?: number;
  /** 健保（員工負擔，入 DB；負責人會再內含公司＋政府份，GET 回應另有 nhiEmployeeAmount 虛擬參考值僅算員工×眷屬人數，優先採用此欄位） */
  healthInsurance?: number;
  /** 總金額 */
  totalSalary?: number;
  secondHealthInsuranceFee?: number;
  /**
   * 自訂薪資項目（加項／減項）。OpenAPI 規格本身 properties 是空的，格式依使用者提供的範例：
   * key 為項目名稱，`addSub` 為 `'+'`（加項）或 `'-'`（減項），`value` 為金額。
   * ⚠️ 用項目名稱當 object key，改名或兩個項目同名時會互相覆蓋，是這個格式本身的限制，
   * 見 SaveSalaryBody 下方 JSDoc 的替代設計建議。
   */
  extraFields?: Record<string, { addSub: '+' | '-'; value: number }>;
}

/**
 * `extraFields` 更穩健的替代設計建議（供之後跟後端討論用，目前未採用）：
 * 改成陣列 `[{ name: string; addSub: '+' | '-'; value: number }]`，不用項目名稱當 key，
 * 避免改名/同名互相覆蓋，陣列順序也能明確保留使用者排的加減項順序（object 的 key 順序雖然
 * JS 引擎實務上會保留，但不是 JSON 規格保證的行為）。
 */

/**
 * POST /ael/salary 回應。
 * ⚠️ 2026-09-11 後端已將薪資列主鍵由數字 `id` 改為 `uuid`（實測確認，GET /ael/salary 內層列與
 * DELETE /ael/salary 皆同步改用 `uuid`，不再有 `id` 欄位），新增 `ledgerEntryUuid`（對應的日記帳分錄
 * uuid）、`orderCode`（交易編號，格式同勞報單 `TX-...`，代表薪資列現在也會產生對應的帳簿分錄）。
 */
export interface SaveSalaryResult {
  message: string;
  action: 'create' | 'update';
  uuid: string;
  ledgerEntryUuid: string;
  orderCode: string;
}

/** DELETE /ael/salary 回應（單筆，帶 uuid 查詢參數；2026-09-11 由 id 改為 uuid，實測確認） */
export interface DeleteSalaryResult {
  deleted: boolean;
  uuid: string;
}

/** DELETE /ael/salary/month 回應（整月批次刪除，2026-09-11 後端新增，實測確認：companyUuid+year+month 皆必填，年制西元） */
export interface DeleteSalaryMonthResult {
  deletedCount: number;
  deletedUuids: string[];
}

/** POST /ael/salary/calculate/insurance 請求體 */
export interface SalaryInsuranceCalcBody {
  employeeId: number;
  companyUuid: string;
  /** 西元年（比對姊妹專案 EASYTAX 規格確認） */
  year: number;
  month: number;
}

/** POST /ael/salary/calculate/insurance 回應：員工勞保／員工健保／勞退自提試算預設值 */
export interface SalaryInsuranceCalcResult {
  /** 員工勞保 */
  laborInsurance: number;
  /** 員工健保 */
  healthInsurance: number;
  /** 勞退自提 */
  volPension: number;
}

/**
 * POST /ael/salary/calculate/other 請求體。
 * 後端已確認（2026-09-11）三個金額參數各自獨立，不可互相替代：
 * - `salary`：查二代健保費率門檻；兼職時與 `amount` 加總成月薪；固定對應扣繳所得碼 50。
 * - `nonFixedSalary`：只用來算扣繳所得碼 52 的稅款，不計入二代健保年度累計（YTD）／費基。
 * - `amount`：本次要計入二代健保的「獎金片段」，會併入 `totalYearBonus`；
 *   正職費基＝`min(max(0, YTD+amount−投保金額×4), amount)`，兼職費基＝`salary+amount`。
 *   ⚠️ 應對齊「這次要當獎金計入二代健保」的部分，通常 ≈ 本次 `nonFixedSalary`（若整筆非固定薪資
 *   都當獎金）；**不可傳 `fixedSalary + nonFixedSalary`**，否則固定薪也會灌進二代健保費基，
 *   金額會算高（前端曾經這樣傳，已修正，見 PayrollFormView.tsx runOtherCalc）。
 */
export interface SalaryOtherCalcBody {
  employeeId: number;
  companyUuid: string;
  /** 西元年（比對姊妹專案 EASYTAX 規格確認） */
  year: number;
  month: number;
  amount: number;
  salary: number;
  nonFixedSalary: number;
}

/** POST /ael/salary/calculate/other 回應：二代健保金額與扣繳稅試算 */
export interface SalaryOtherCalcResult {
  /** 是否兼職 */
  isPartTime: boolean;
  /** 累積年度獎金 */
  totalYearBonus: number;
  /** 扣繳倍率 */
  rateValue: number;
  /** 二代健保計算值 */
  nhiAmount: number;
  /** 扣繳稅款（本次給付，非年度累計；後端已確認：`round(salary×rate50) + round(nonFixedSalary×rate52)`） */
  taxWithheldSum: number;
}

/**
 * 各類扣繳所得類別代號；薪資情境固定用 '50'。完整代碼表（比對姊妹專案 EASYTAX 規格取得，
 * 本專案 calculate/rateValue 的 enum 只開放其中 5 碼）：
 * 50=薪資, 9A=執行業務, 9B=稿費, 51=租金, 52=非固定薪資(暫定), 53=權利金, 91=中獎獎金,
 * 92=其他所得, 93=退職所得, 97=受贈所得, 5B=其他利息
 */
export type SalaryIncomeCode = '50' | '9A' | '9B' | '51' | '52';
/** 居住者身分代碼：0＝本國人、1＝外國人滿183天（皆視為居住者，費率相同）、2＝外國人未滿183天（非居住者） */
export type ResidencyCode = 0 | 1 | 2;
/** 0＝扣繳稅款、1＝二代健保（比對姊妹專案 EASYTAX 規格確認） */
export type ComponentCode = 0 | 1;

/** POST /ael/salary/calculate/rateValue 請求體 */
export interface SalaryRateValueBody {
  salary: number;
  incomeCode: SalaryIncomeCode;
  residencyCode: ResidencyCode;
  componentCode: ComponentCode;
  /**
   * 西元年（2026-09-10 後端已改為西元，會拒絕民國值：傳民國年回
   * `errorCode 0003「paymentYear/paymentMonth 無效（paymentYear 須為西元）」`，已實測確認）。
   * OpenAPI 文件字面上仍寫「民國年」，是文件沒跟著更新，不是行為，以實測為準。
   */
  paymentYear: number;
  paymentMonth: number;
}

/** POST /ael/salary/calculate/rateValue 回應 */
export interface SalaryRateValueResult {
  rateValue: number;
}

/**
 * 繳款書種類（GET/DELETE /ael/salary/pdf 的 type 參數）：1＝薪資所得扣繳稅額繳款書、
 * 2＝二代健保繳款書、8＝兼職所得二代健保繳款書。本期只串接 1、2（見 salary.ts 開頭註解）。
 */
export type SalaryDocumentType = 1 | 2 | 8;

/**
 * GET /ael/salary/pdf 回應單筆。
 * ⚠️ 年制為民國（2026-09-10 實測＋規格確認），這批繳款書端點尚未跟上其餘端點的西元化，
 * api/salary.ts 對外仍統一收西元、函式內部轉換，呼叫端不需關心。
 */
export interface SalaryDocumentDto {
  uuid: string;
  pdfFileUrl: string | null;
  updateTime: string;
  year: number;
  month: number;
  day: number;
}

/** POST /ael/salary/insurance/download/rateValue、download/healthInsurance 共用回應結構 */
export interface GenerateSalaryDocumentResult {
  acUuid: string;
  pdfFileUrl: string;
  pdfUuid: string;
  year: number;
  month: number;
}

/** POST /ael/salary/insurance/download/rateValue 請求體（不含 acUuid，由 salary.ts 自動帶入）；年制：民國 */
export interface GenerateWithholdingDocumentBody {
  incomeYear: number;
  incomeMonth: number;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  /** 是否已超過繳納期限（發薪日次月 10 日），由前端依目前日期自行判斷 */
  isOverDeadline: boolean;
}

/** POST /ael/salary/insurance/download/healthInsurance 請求體（不含 acUuid，由 salary.ts 自動帶入）；年制：民國 */
export interface GenerateHealthInsuranceDocumentBody {
  /** 應繳補充保險費（本月二代健保金額總計） */
  supplementaryInsuranceFee: number;
  year: number;
  month: number;
}

/**
 * POST /ael/salary/insurance/download/parttime 請求體（不含 acUuid，由 salary.ts 自動帶入）；年制：民國。
 * ⚠️ 參數名雖叫 `salary`，語意實際是「該月兼職（健保無投保）員工的二代健保金額加總」，
 * 跟 download/healthInsurance 的 `supplementaryInsuranceFee` 是同一種東西、只是篩選對象不同
 * （比對姊妹專案 EASYTAX 的 `getParttimeHealthInsuranceApiTotal` 邏輯確認，不是真的送薪資金額）。
 */
export interface GenerateParttimeDocumentBody {
  year: number;
  month: number;
  /** 兼職員工二代健保金額加總（>0） */
  salary: number;
}

/**
 * GET /ael/withholding/insurance/burdenSummary 回應（公司行號負擔二代健保）。
 * ⚠️ 年制：民國（比照 burdenSummary 系列端點的 x-apidog 範例，皆為民國年），api 層對外收西元、內部轉換。
 */
export interface NhiBurdenSummaryDto {
  uuid: string;
  companyUuid: string;
  year: number;
  month: number;
  /** 受僱者投保金額總額，使用者依健保局保險費計算表填寫 */
  totalInsuredAmount: number;
}

/** POST /ael/withholding/insurance/burdenSummary 請求體（不含 companyUuid，由 api 層自動帶入）；對外收西元年，api 層轉民國 */
export interface SaveNhiBurdenSummaryBody {
  year: number;
  month: number;
  totalInsuredAmount: number;
}

/** POST /ael/withholding/healthInsurance/calculate/month 回應（計算並新增當月公司負擔差額）；年制：民國 */
export interface NhiBurdenCalculateResult {
  /** 應繳納金額（公司需補繳差額） */
  calculateMonthlyRemain: number;
  sumSalary: number;
  sumInsured: number;
}

/**
 * GET /ael/withholding/healthInsurance/company/pdf 回應（查詢已產生的公司負擔二代健保繳費書 URL）。
 * ⚠️ 欄位為 snake_case，跟同系列其他端點（含下方 POST 的回應）慣用 camelCase 不同，後端原樣如此。
 */
export interface NhiBurdenPdfUrlDto {
  ac_uuid: string;
  year: number;
  month: number;
  pdf_url: string;
}

/** POST /ael/withholding/download/healthInsurance/company/pdf 請求體（不含 acUuid，由 api 層自動帶入）；年制：民國 */
export interface GenerateNhiBurdenPdfBody {
  year: number;
  month: number;
  /** 須 >0 且等於 calculateMonthlyRemain（後端會驗證） */
  amount: number;
}

/** POST /ael/withholding/download/healthInsurance/company/pdf 回應 */
export interface NhiBurdenPdfDto {
  acUuid: string;
  pdfFileUrl: string;
  year: number;
  month: number;
}

/**
 * 各類扣繳（/ael/withholding/*，不含租金 51／薪資 50／公司負擔二代健保）DTO／請求／回應型別。
 * ⚠️ 年制：filter 請求的 paymentYear／incomeYear 與 create/update 的 year 皆為民國年（api.md 範例確認），
 *   api/withholding.ts 對外統一收西元、內部用 toRocYear() 換算；回應內的 summaryYear 民國／西元未標註，
 *   待實測後補上判斷（暫視為與請求年制一致，即民國）。此為已知落差，待回報後端統一西元。
 * ⚠️ 9 類（不含租金）回應形狀幾乎相同，共用同一介面 WithholdingOtherRecordDto，
 *   差異欄位（practiceTypeCode／royaltyExpenseCode／otherIncomeTypeCode／giftAmount／nhiAmount）
 *   依 CategoryCode 選用，呼叫端自行依類別判斷該讀哪個欄位，不為每類別各開一個介面。
 */

/** 各類扣繳類別代碼：51 租金、9A 執行業務、9B 稿費、53 權利金、5B 其他利息、91 中獎、93 退職、97 受贈、92 其他所得（不含 50 薪資） */
export type WithholdingCategoryCode = '51' | '9A' | '9B' | '53' | '5B' | '91' | '93' | '97' | '92';

/** 各類扣繳所得人身份代號：0 個人／1 事務所／2 公司行號 */
export type WithholdingEarnerTypeCode = '0' | '1' | '2';

/** 各類扣繳憑證類別代號：0 收據／1 租約全份／2 租金收據／3 事務所收據 */
export type WithholdingVoucherTypeCode = '0' | '1' | '2' | '3';

/** 各類扣繳碼表項目（GET /ael/withholding/code），type=1 執行業務業別／2 稿費必要費用別／3 其他所得給付項目 */
export interface WithholdingCodeDto {
  code: string;
  categoryName: string;
}

/**
 * 9 類（不含租金）filter 請求體共用形狀（POST /ael/withholding/{category}/filter）。
 * rentAmountMin／Max 命名沿用後端既有拼字：租金列表篩 rentAmount，本組（9 類）實際篩 grossIncome／giftAmount。
 */
export interface WithholdingOtherFilterBody {
  companyUuid: string;
  /** 民國年 */
  paymentYear?: number;
  paymentMonth?: number;
  /** 民國年 */
  incomeYear?: number;
  incomeMonth?: number;
  /** 1 新增日期／2 所得日期／3 各類扣繳繳款日期／4 二代健保繳款日期／5 各類扣繳繳費狀態／6 二代健保繳費狀態；非法或未傳視為 1 */
  sortType?: number;
  isDesc?: boolean;
  limitCount?: number;
  page?: number;
  name?: string;
  withholdingId?: string;
  rentAmountMin?: number;
  rentAmountMax?: number;
  withholdingAmountMin?: number;
  withholdingAmountMax?: number;
  paymentAmountMin?: number;
  paymentAmountMax?: number;
  isRemitWithholding?: boolean;
  isRemitNhi?: boolean;
  isNhiDeclare?: boolean;
}

/** 9 類（不含租金）單筆資料，列表篩選與 GET /ael/withholding/detail 共用 */
export interface WithholdingOtherRecordDto {
  uuid: string;
  withholdingSummaryUuid: string;
  withholdingId: string;
  /** 二代健保申報查詢代碼 */
  code?: string;
  createTime: string;
  updateTime: string;
  earnerType: WithholdingEarnerTypeCode;
  identityNo: string;
  /** 事務所／公司統編；選填 */
  taxIdNo?: string;
  recipientName: string;
  recipientAddress: string;
  /** 給付總額；受贈（97）用 giftAmount 代替，此欄位不存在 */
  grossIncome?: number;
  /** 受贈金額；僅受贈（97）使用 */
  giftAmount?: number;
  netPayment: number;
  withholdingAmount: number;
  /** 二代健保金額；受贈（97）無此欄位 */
  nhiAmount?: number;
  voucherType: WithholdingVoucherTypeCode;
  remarks: string;
  /** 所得所屬年；年制同請求（暫視為民國，待實測確認） */
  summaryYear: number;
  summaryMonth: number;
  /** 給付日，YYYY-MM-DD */
  summaryPaymentDate: string;
  withholdingRemitDate: string | null;
  nhiRemitDate: string | null;
  nhiDeclareDate: string | null;
  isRemitWithholding: boolean;
  isRemitNhi: boolean;
  isNhiDeclare: boolean;
  /** 二代健保申報狀態 0–4 */
  status: number;
  /** 執行業務業別代號；僅執行業務（9A）使用，對應 code type=1 */
  practiceTypeCode?: number;
  /** 稿費必要費用別代號 98／99；僅稿費（9B）使用，對應 code type=2 */
  royaltyExpenseCode?: number;
  /** 其他所得給付項目代號 82／8B／8Z；僅其他所得（92）使用，對應 code type=3 */
  otherIncomeTypeCode?: string;
  /** 是否來自 labour_service_form UNION；僅執行業務／稿費（9A／9B）列表項目可能帶 */
  isLabourForm?: boolean;
}

/** 9 類（不含租金）filter 回應 data；金額加總欄位依類別存在（受贈無 nhiAmount／用 giftAmount 代替 grossIncome） */
export interface WithholdingOtherFilterResult {
  list: WithholdingOtherRecordDto[];
  searchTotalGrossIncome?: number;
  searchTotalGiftAmount?: number;
  searchTotalWithholdingAmount: number;
  searchTotalNhiAmount?: number;
  searchTotalPaymentAmount: number;
  yearlyTotalGrossIncome?: number;
  yearlyTotalGiftAmount?: number;
  yearlyTotalWithholdingAmount: number;
  yearlyTotalNhiAmount?: number;
  yearlyTotalPaymentAmount: number;
  /** 年度筆數；⚠️ filter 回應未提供「本次搜尋」筆數，僅有此年度筆數，故列表分頁改用「是否還有下一頁」簡化判斷，不假裝算得出總頁數 */
  yearlyTotalCount: number;
}

/**
 * 9 類（不含租金）新增／更新共用請求體（POST／PATCH /ael/withholding/{category}）。
 * PATCH 另需帶 withholdingSummaryUuid（見 WithholdingOtherUpdateBody）。
 */
export interface WithholdingOtherSaveBody {
  companyUuid: string;
  earnerType: WithholdingEarnerTypeCode;
  identityNo?: string;
  taxIdNo?: string;
  recipientName: string;
  recipientAddress: string;
  grossIncome?: number;
  giftAmount?: number;
  netPayment: number;
  withholdingAmount: number;
  nhiAmount?: number;
  voucherType: WithholdingVoucherTypeCode;
  remarks?: string;
  /** 所得所屬年；民國 */
  year: number;
  month: number;
  /** 給付日 YYYY-MM-DD */
  paymentDate: string;
  isNhiDeclare?: boolean;
  isRemitNhi?: boolean;
  isRemitWithholding?: boolean;
  nhiDeclareDate?: string | null;
  nhiRemitDate?: string | null;
  withholdingRemitDate?: string | null;
  practiceTypeCode?: number;
  royaltyExpenseCode?: number;
  otherIncomeTypeCode?: string;
}

export type WithholdingOtherUpdateBody = WithholdingOtherSaveBody & { withholdingSummaryUuid: string };

/** POST /ael/withholding/{category} 新增成功回應 data */
export interface WithholdingOtherCreateResult {
  detailUuid: string;
  summaryUuid: string;
}

/** 租金房東（POST／PATCH /ael/withholding/rental 請求內；landlordUuid 僅回應／既有房東才有） */
export interface RentalLandlordDto {
  landlordUuid?: string;
  landlordName: string;
  landlordIdNo: string;
  landlordAddress: string;
}

/** 租金附件（POST /ael/withholding/rental/files 上傳、隨租金 filter／detail／latest 回應內的 files） */
export interface RentalFileDto {
  uuid: string;
  fileUrl: string;
  originalFilename: string;
  fileExt: string;
  pdfPassword: string;
  /** 是否主檔；租金附件固定 false */
  isPrimary: boolean;
  withholdingSummaryUuid: string;
  createTime: string;
  updateTime: string;
}

/**
 * 租金單筆資料，filter／detail／latest 共用。
 * ⚠️ code／status／nhiDeclareDate 僅 filter／detail 會帶，GET /rental/latest 回應不含這三欄，故標為選填。
 */
export interface RentalRecordDto {
  withholdingSummaryUuid: string;
  rentalUuid: string;
  withholdingId?: string;
  code?: string;
  createTime: string;
  updateTime: string;
  earnerType: WithholdingEarnerTypeCode;
  landlords: RentalLandlordDto[];
  rentalAddress: string;
  propertyTaxNo: string;
  voucherType: WithholdingVoucherTypeCode;
  isTaxInclusive: boolean;
  isTenantAbsorbTax: boolean;
  isTenantAbsorbNhi: boolean;
  isMonthlyPayment: boolean;
  monthRentAmount: number;
  rentAmount: number;
  paymentAmount: number;
  withholdingAmount: number;
  nhiAmount: number;
  remarks: string;
  summaryYear: number;
  summaryMonth: number;
  summaryPaymentDate: string;
  paymentStartDate: string;
  paymentEndDate: string;
  withholdingRemitDate: string | null;
  nhiRemitDate: string | null;
  nhiDeclareDate?: string | null;
  isRemitWithholding: boolean;
  isRemitNhi: boolean;
  isNhiDeclare: boolean;
  isLatestRecord: boolean;
  status?: number;
  files: RentalFileDto[];
}

/** POST /ael/withholding/rental/filter 請求體 */
export interface RentalFilterBody {
  companyUuid: string;
  paymentYear?: number;
  paymentMonth?: number;
  incomeYear?: number;
  incomeMonth?: number;
  sortType?: number;
  isDesc?: boolean;
  limitCount?: number;
  page?: number;
  name?: string;
  withholdingId?: string;
  rentAmountMin?: number;
  rentAmountMax?: number;
  withholdingAmountMin?: number;
  withholdingAmountMax?: number;
  paymentAmountMin?: number;
  paymentAmountMax?: number;
  isRemitWithholding?: boolean;
  isRemitNhi?: boolean;
  isNhiDeclare?: boolean;
}

/** POST /ael/withholding/rental/filter 回應 data */
export interface RentalFilterResult {
  list: RentalRecordDto[];
  searchTotalRentAmount: number;
  searchTotalWithholdingAmount: number;
  searchTotalNhiAmount: number;
  searchTotalPaymentAmount: number;
  yearlyTotalRentAmount: number;
  yearlyTotalWithholdingAmount: number;
  yearlyTotalNhiAmount: number;
  yearlyTotalPaymentAmount: number;
  yearlyTotalCount: number;
}

/**
 * 各類扣繳列表「同一所得人同一類別」彙總（POST /ael/withholding/summary/filter）：
 * incomeType≠51 依 identityNo（空則退回 taxIdNo，皆空則退回 recipientName）分群；
 * incomeType=51（租金）依 rentalAddress 分群，recipientName 為該群組房東姓名以「、」串接。
 */
export interface WithholdingSummaryFilterBody {
  companyUuid: string;
  /** 民國年 */
  paymentYear: number;
  paymentMonth?: number;
  /** 省略＝全部類別 */
  incomeType?: WithholdingCategoryCode;
  /** 所得人姓名模糊比對；租金比對房東姓名 */
  name?: string;
  /** 比對群組加總後的所得金額 */
  amountMin?: number;
  amountMax?: number;
  /** false＝群組內存在未繳納的扣繳稅額 */
  isRemitWithholding?: boolean;
  /** false＝群組內存在未繳納的二代健保 */
  isRemitNhi?: boolean;
  /** 彙總層排序鍵，1 所得人姓名／2 所得金額／3 扣繳稅額／4 支付金額／5 筆數；非法或未傳視為 1 */
  sortType?: number;
  isDesc?: boolean;
  /** 分頁單位是群組，不是明細筆數 */
  page?: number;
  limitCount?: number;
}

/** 彙總層單一群組；groupKey 為不透明字串，原樣傳給 summary/group/filter，前端不解析其內容 */
export interface WithholdingSummaryGroupDto {
  groupKey: string;
  incomeType: WithholdingCategoryCode;
  recipientName: string;
  /** 租金多房東時可為空字串 */
  recipientIdNo: string;
  /** 僅 incomeType=51 回傳 */
  rentalAddress?: string;
  recordCount: number;
  totalGrossIncome: number;
  totalWithholdingAmount: number;
  totalNhiAmount: number;
  totalPaymentAmount: number;
  unremitWithholdingCount: number;
  unremitNhiCount: number;
  firstPaymentMonth: number;
  lastPaymentMonth: number;
}

/** POST /ael/withholding/summary/filter 回應 data */
export interface WithholdingSummaryFilterResult {
  list: WithholdingSummaryGroupDto[];
  /** 篩選後的群組總數，用於算總頁數 */
  searchTotalGroupCount: number;
  searchTotalRecordCount: number;
  searchTotalGrossIncome: number;
  searchTotalWithholdingAmount: number;
  searchTotalNhiAmount: number;
  searchTotalPaymentAmount: number;
  /** 僅受 paymentYear／paymentMonth 篩選影響 */
  yearlyTotalGrossIncome: number;
  yearlyTotalWithholdingAmount: number;
  yearlyTotalNhiAmount: number;
  yearlyTotalPaymentAmount: number;
  yearlyTotalCount: number;
}

/** POST /ael/withholding/summary/group/filter 請求體：查詢單一群組內的明細列表 */
export interface WithholdingGroupFilterBody {
  companyUuid: string;
  incomeType: WithholdingCategoryCode;
  /** 原樣取自 WithholdingSummaryGroupDto.groupKey */
  groupKey: string;
  /** 民國年 */
  paymentYear?: number;
  paymentMonth?: number;
  /** 沿用明細層既有 sortType 1–6（見 WithholdingOtherFilterBody） */
  sortType?: number;
  isDesc?: boolean;
  page?: number;
  limitCount?: number;
  amountMin?: number;
  amountMax?: number;
  isRemitWithholding?: boolean;
  isRemitNhi?: boolean;
}

/** POST /ael/withholding/summary/group/filter 回應 data；list 沿用既有明細 DTO 形狀 */
export interface WithholdingGroupFilterResult {
  group: WithholdingSummaryGroupDto;
  list: (WithholdingOtherRecordDto | RentalRecordDto)[];
  searchTotalCount: number;
  searchTotalGrossIncome: number;
  searchTotalWithholdingAmount: number;
  searchTotalNhiAmount: number;
  searchTotalPaymentAmount: number;
}

/** POST／PATCH /ael/withholding/rental 請求體；PATCH 另需 withholdingSummaryUuid（見 UpdateRentalBody） */
export interface CreateRentalBody {
  companyUuid: string;
  earnerType: WithholdingEarnerTypeCode;
  isMonthlyPayment: boolean;
  isNhiDeclare: boolean;
  isRemitNhi: boolean;
  isRemitWithholding: boolean;
  isTaxInclusive: boolean;
  isTenantAbsorbNhi: boolean;
  isTenantAbsorbTax: boolean;
  landlords: RentalLandlordDto[];
  month: number;
  monthRentAmount: number;
  nhiAmount: number;
  nhiDeclareDate: string | null;
  nhiRemitDate: string | null;
  paymentAmount: number;
  paymentDate: string;
  paymentEndDate: string;
  paymentStartDate: string;
  propertyTaxNo: string;
  remarks: string;
  rentAmount: number;
  rentalAddress: string;
  voucherType: WithholdingVoucherTypeCode;
  withholdingAmount: number;
  withholdingRemitDate: string | null;
  /** 民國年 */
  year: number;
}

export type UpdateRentalBody = CreateRentalBody & { withholdingSummaryUuid: string };

/** POST /ael/withholding/rental 新增成功回應 data */
export interface CreateRentalResult {
  detailUuid: string;
  summaryUuid: string;
}

/**
 * 扣繳／二代健保繳款書或繳款證明記錄（GET /ael/withholding/withholding/pdf、.../healthInsurance/pdf 回應項目）。
 * code／status 僅二代健保繳款書查詢、且有申報紀錄才附加。
 */
export interface WithholdingPdfDto {
  uuid: string;
  companyUuid: string;
  withholdingSummaryUuid: string;
  incomeCode: string;
  /** 0 各類扣繳 PDF／1 二代健保 PDF */
  type: number;
  /** false=繳款書；true=繳款證明 */
  isPaymentProofDoc: boolean;
  year: number;
  month: number;
  day: number;
  pdfFileUrl: string;
  createTime: string;
  updateTime: string;
  code?: string;
  status?: number;
}

/** POST /ael/withholding/download/{withholding,healthInsurance}/pdf 請求體（產生繳款書） */
export interface GenerateWithholdingPdfBody {
  companyUuid: string;
  /** 50／9A／9B／51／53／91／92／93／97／5B */
  incomeCode: string;
  withholdingSummaryUuid: string;
  /** 寫入 PDF 表 year；民國，同 GenerateWithholdingPdfBody.paymentYear 語意待實測確認 */
  year: number;
  month: number;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  /** 給付所得總額，必填且不可 0 */
  totalAmount: number;
  isOverDeadline: boolean;
}

/** POST /ael/withholding/download/{withholding,healthInsurance}/pdf 回應 data */
export interface GenerateWithholdingPdfResult {
  companyUuid: string;
  incomeCode: string;
  isPaymentProofDoc: boolean;
  month: number;
  pdfFileUrl: string;
  withholdingSummaryUuid: string;
  year: number;
}

/** POST /ael/withholding/upload/{withholding,healthInsurance}/proof/pdf multipart 請求欄位（不含 companyUuid，由 api 層自動帶入） */
export interface UploadWithholdingProofParams {
  incomeCode: string;
  withholdingSummaryUuid: string;
  year: number;
  month: number;
  day?: number;
  isLabourForm: boolean;
  file: File;
}

/** POST /ael/withholding/{withholding,healthInsurance}/update/status 請求體 */
export interface UpdateWithholdingStatusBody {
  uuid: string;
  incomeCode: string;
  isLabourForm: boolean;
  status: boolean;
}

/** POST /ael/withholding/{withholding,healthInsurance}/update/status 回應 data */
export interface UpdateWithholdingStatusResult {
  uuid: string;
  incomeCode: string;
  isLabourForm: boolean;
  status: boolean;
  updatedTable: string;
}

/** POST /ael/withholding/healthInsurance/declare 請求體（申報二代健保） */
export interface DeclareNhiBody {
  companyUuid: string;
  /** 僅 50／51／9A／9B／5B */
  incomeCode: string;
  isLabourForm: boolean;
  isPartTime: boolean;
  nhiAmount: number;
  paymentDay: number;
  paymentMonth: number;
  /** 民國 */
  paymentYear: number;
  withholdingSummaryUuid: string;
}

/** POST /ael/withholding/healthInsurance/declare 回應 data */
export interface DeclareNhiResult {
  code: string;
  companyName: string;
  csvUrl: string;
  incomeCode: string;
  month: number;
  taxIdNumber: string;
  times: number;
  uuid: string;
  withholdingSummaryUuid: string;
  year: number;
}

/** GET /ael/withholding/healthInsurance/declare/checkstatus 回應 data */
export interface CheckNhiDeclareStatusResult {
  code: string;
  incomeCode: string;
  /** 更新後狀態 0–4 */
  status: number;
  uuid: string;
  withholdingSummaryUuid: string;
}

/** POST /ael/withholding/healthInsurance/declare/update/status 請求體（更新申報旗標） */
export interface UpdateNhiDeclareFlagBody {
  incomeCode: string;
  status: boolean;
  uuid: string;
}

/**
 * PATCH /ael/ledger/{receivables,payables} 請求 body（修改交易）。
 * 除必填的 companyUuid／ledgerEntryUuid 外，沒傳的欄位後端不改；字串要清空需傳 ""。
 * 銷項的發票號碼／字軌／發票本／憑證種類不可改，故不列入。
 */
export interface UpdateTradeBody {
  companyUuid: string;
  ledgerEntryUuid: string;
  /** 交易日期 YYYYMMDD；已沖帳不可改 */
  datetime?: string;
  /** 發票日期 YYYYMMDD；已沖帳不可改 */
  invoiceDate?: string;
  /** 金額四欄須一起送，總額＝未稅＋稅額＋免稅；已沖帳、有折讓不可改 */
  totalAmount?: number;
  netAmount?: number;
  taxAmount?: number;
  taxFreeAmount?: number;
  officialAccountingSubjectId?: number;
  /** 子科目；傳 "" 清除子科目 */
  companyAccountingSubjectUuid?: string;
  counterpartyName?: string;
  /** 0 廠商（B2B）／1 個人（B2C） */
  counterpartyType?: number;
  counterpartyTaxId?: string;
  /** 銷售管道（僅銷項）；已沖帳不可改 */
  paymentChannelUuid?: string;
  /** 發票備註（新增交易時表單「備註」即送此欄） */
  remark?: string;
  summary?: string;
}

/** 修改交易的單一欄位異動 */
export interface TradeFieldChange {
  /** 欄位中文名稱，可直接顯示 */
  columnLabel: string;
  /** API 參數名 */
  column: string;
  /** 修改前／後的值（字串；金額不帶小數點，布林為 true／false） */
  oldValue: string;
  newValue: string;
}

/** PATCH /ael/ledger/{receivables,payables} 回應 data */
export interface UpdateTradeResult {
  ledgerEntryUuid: string;
  /** 第幾次修改；沒有任何變更時為 null */
  revisionNo: number | null;
  /** 金額或科目變動時後端迴轉原分錄並重新過帳 */
  reposted: boolean;
  changedFields: TradeFieldChange[];
}

/** GET /ael/ledger/entries/revisions 回應 data 的單筆（由新到舊） */
export interface LedgerEntryRevision {
  revisionNo: number;
  reposted: boolean;
  editReason: string | null;
  /** 修改人；後端尚無登入驗證，目前一律為 null */
  updatedBy: string | null;
  /** ISO 8601 時間字串 */
  createdAt: string;
  fields: TradeFieldChange[];
}
