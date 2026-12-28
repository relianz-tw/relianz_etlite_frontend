/** 盈餘分配：型別定義。目前尚無後端 API，資料皆由 mockStore 提供（見 mockStore.ts） */

export type DistributionMode = 'distribute' | 'retain';
export type AmountUnit = 'amount' | 'percent';
export type GroupKey = 'directors' | 'supervisors' | 'shareholders' | 'parent' | 'employees';

/** 分配對象（董事、監察人、股東、母公司、員工共用） */
export interface Person {
  id: string;
  name: string;
  /** 備註欄顯示，如職稱、統編 */
  note: string;
  /** 持股比例（%），僅董事與股東有；0 代表開帳未填 */
  sharePercent?: number;
}

/** 後端日後提供的公司資料：盈餘年度、盈餘金額與各身份名單 */
export interface CompanyInfo {
  name: string;
  /** 盈餘年度（民國年） */
  earningsYearRoc: number;
  /** 累計盈餘，> 0 才適用盈餘分配 */
  earnings: number;
  directors: Person[];
  supervisors: Person[];
  shareholders: Person[];
  parent: Person;
  employees: Person[];
}

/** 單一身份群組的輸入狀態 */
export interface GroupDraft {
  enabled: boolean;
  /** auto：依持股比例自動分；manual：逐人輸入。監察人、母公司、員工一律 manual */
  split: 'auto' | 'manual';
  /** 自動分配時的總額單位（僅董事可切百分比）；監察人的單位套用在每個人 */
  unit: AmountUnit;
  /** 自動分配的總額（unit 為 percent 時為百分比） */
  total: number;
  /** 逐人輸入的值（unit 為 percent 時為百分比） */
  amounts: Record<string, number>;
  /** 員工群組已選的人員 id */
  picked: string[];
}

export type DraftGroups = Record<GroupKey, GroupDraft>;

export interface Signature {
  /** 簽署時間 ISO 字串 */
  signedAt: string;
  /** 手寫簽名圖（PNG data URL） */
  imageDataUrl: string;
}

export interface DistributionRecord {
  mode: DistributionMode | null;
  /** 保留盈餘時已勾選「我已瞭解」 */
  retainAgreed: boolean;
  groups: DraftGroups;
  /** directorId -> 簽名；分配內容一改就清空 */
  signatures: Record<string, Signature>;
  /** 簽名曾因內容修改而作廢，提示使用者重簽 */
  signaturesVoided: boolean;
  status: 'draft' | 'completed';
  completedAt?: string;
  /** 保留盈餘時的同意紀錄 */
  agreedAt?: string;
}

/** 依身份、人員攤平後的一列分配明細 */
export interface DetailRow {
  groupKey: GroupKey;
  role: string;
  personId: string;
  name: string;
  note: string;
  amount: number;
}
