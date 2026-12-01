import type { InitializationState } from '../state/initializationReducer';
import { getFormItem, ORG_TYPE_FIELD } from './formList';
import { getPageLabel, isIntroPage, isPageFilled, resolveReportPage } from './reportPages';

/** 封面不在步驟 4 的逐頁清單（它是步驟 3），但同樣是這條路徑要備齊的文件，所以補在最前面 */
export const COVER_CODE = 'CIT_COVER';

export type RequiredDocStatus = 'identified' | 'manual' | 'empty';

export interface RequiredDoc {
  /** 頁面 key：營所稅為 formCode，營業稅為期別頁 key；辨識結果也是用這個對回文件 */
  key: string;
  label: string;
  /** 資料存放處（401／403 擇一後的 key），狀態由它推得 */
  reportKey: string;
  /** 分「必填／選填」兩區用 */
  required: boolean;
  /** 清單分段用：封面與營所稅各表為 cit，401／403 期別頁為 vat */
  taxType: 'cit' | 'vat';
  status: RequiredDocStatus;
  /** 辨識來源的檔名；手填或未填沒有 */
  sourceName?: string;
  /** 辨識帶入的時間（ISO 8601）；手填沒有 */
  importedAt?: string;
}

type DocsState = Pick<InitializationState, 'reportPages' | 'vatChoices' | 'reports' | 'formSources'>;

/**
 * 開帳流程自動勾選、使用者沒碰過的欄位（損益表的組織種類，見 reducer 的 applyOrgType）。
 * HDR_ 開頭的公司識別欄位不在這裡，它們由 isPageFilled 一律排除。
 */
export const AUTO_FILLED_FIELD_KEYS = Object.values(ORG_TYPE_FIELD);

/** 登記事項表的董監事會自動帶進投資人明細表（見 useRegistrationIdentify 的 applyToInvestors） */
const INVESTORS_CODE = 'CIT_INVESTORS';

/**
 * 這份文件有沒有「使用者自己的資料」。比 isPageFilled 嚴格，因為備齊清單講的是使用者備齊了幾份，
 * 系統自動帶進去的東西不能算：組織種類是推出組織型態後自動勾的，投資人明細表的董監事則是
 * 登記事項表辨識後自動填的（走 APPLY_IDENTIFIED_FORM，值為 aiFilled）。
 *
 * 投資人明細表只在還沒有 formSources 時才排除 aiFilled：有 formSources 代表申報書辨識過，
 * 上面已經判成 identified，不會走到這裡。
 */
function hasOwnData(state: DocsState, reportKey: string): boolean {
  return isPageFilled(state.reports, reportKey, {
    ignoreFieldKeys: AUTO_FILLED_FIELD_KEYS,
    ignoreAiFilled: reportKey === INVESTORS_CODE,
  });
}

interface DocsSources {
  /** 401／403 的原件存在該期別頁自己身上，不在營所稅的上傳列表裡 */
  vatUploads: Record<string, File>;
  sourceFiles: { id: string; file: File }[];
}

/**
 * 這間公司這條開帳路徑需要備齊的文件清單（封面＋步驟 4 逐頁），份數與順序依組織型態、設立年度、
 * 開帳基準日動態算出。狀態全部由草稿 state 推得（辨識來源 formSources、有無資料 isPageFilled），
 * 不另存一份「已帶入」名單。文件備齊清單與匯入覆蓋確認視窗共用這一份。
 */
export function buildRequiredDocs(state: DocsState, { vatUploads, sourceFiles }: DocsSources): RequiredDoc[] {
  const base = [
    // 營所稅的必填／選填看 FORM_LIST 的 optional（財產目錄、未攤銷費用明細表、兩份扣繳相關文件為「如有」）；
    // 營業稅看期別本身是否落在開帳年度（ReportPageSpec.required），營所稅各頁的 required 一律是 false，不能拿來判斷
    {
      key: COVER_CODE,
      label: getFormItem(COVER_CODE).title,
      reportKey: COVER_CODE,
      required: !getFormItem(COVER_CODE).optional,
      taxType: getFormItem(COVER_CODE).taxType,
      sourceName: undefined as string | undefined,
    },
    // 營業稅開始頁不是要備齊的文件，排除（見 reportPages 的 isIntroPage）
    ...state.reportPages.filter(spec => !isIntroPage(spec)).map(spec => {
      const { reportKey, formCode } = resolveReportPage(spec, state.vatChoices);
      return {
        key: spec.key,
        label: getPageLabel(spec, state.vatChoices),
        reportKey,
        required: spec.period ? spec.required : !getFormItem(formCode).optional,
        taxType: spec.period ? ('vat' as const) : getFormItem(formCode).taxType,
        sourceName: spec.period ? vatUploads[spec.key]?.name : undefined,
      };
    }),
  ];

  return base.map(doc => {
    const source = state.formSources[doc.reportKey];
    const status: RequiredDocStatus = source ? 'identified' : hasOwnData(state, doc.reportKey) ? 'manual' : 'empty';
    return {
      ...doc,
      status,
      sourceName: doc.sourceName ?? sourceFiles.find(s => s.id === source?.sourceId)?.file.name,
      importedAt: source?.importedAt,
    };
  });
}
