/**
 * 帳簿區「會計科目」端點封裝（/ael/subject/*）。
 * official/list/latest 帶出最新一版官方科目清單；usage 帶出目前公司的常用科目排名。
 */
import { buildQuery, apiFetch } from "./client";
import { COMPANY_UUID } from "./config";
import type {
  CompanySubjectDto,
  OfficialSubjectDto,
  SubjectIdentifyCandidateDto,
  SubjectUsageDto,
} from "./types";

/** 常用科目使用情境（/ael/subject/usage）：0 進項（應付／進折）、1 銷項（應收／銷折）、2 銀行提匯 */
export type SubjectUsageScenario = 0 | 1 | 2;

/** 最新版官方費用科目清單；value 為搜尋值（目前由前端過濾，暫傳空字串） */
export function listOfficialSubjects(
  value = "",
): Promise<OfficialSubjectDto[]> {
  return apiFetch<OfficialSubjectDto[]>(
    `/ael/subject/official/list/latest${buildQuery({ companyUuid: COMPANY_UUID, value })}`,
  );
}

export interface SubjectFilterParams {
  type?: number;
  calculationType?: number;
  industry?: number;
  value?: string;
  isBank?: 0 | 1;
  buyOrSell?: 2 | 3;
  /** 是固定資產折舊與減損科目嗎；0 false、1 true，不傳則不篩 */
  isFixedAssetDepreciationImpairment?: 0 | 1;
  /** 沖帳區專用篩選：0 沖帳 Others、1 沖應收、2 沖應付，不傳則不篩 */
  settle?: 0 | 1 | 2;
}

/** 進階篩選官方科目清單（/ael/subject/official/list/filter），供各畫面依語境（進項／銷項／銀行等）取子集 */
export function filterOfficialSubjects(
  params: SubjectFilterParams = {},
): Promise<OfficialSubjectDto[]> {
  return apiFetch<OfficialSubjectDto[]>(
    `/ael/subject/official/list/filter${buildQuery({ companyUuid: COMPANY_UUID, ...params })}`,
  );
}

/** 公司最新年度的子科目，含銀行連動；isActive 不傳則含停用 */
export function listCompanySubjects(
  params: { parentOfficialAccountingSubjectId?: number; isActive?: 0 | 1 } = {},
): Promise<CompanySubjectDto[]> {
  return apiFetch<CompanySubjectDto[]>(
    `/ael/subject/company${buildQuery({ companyUuid: COMPANY_UUID, ...params })}`,
  );
}

/** 在公版科目下新增自建子科目；銀行連動的父科目後端會拒絕（0003） */
export function createCompanySubject(
  parentOfficialAccountingSubjectId: number,
  name: string,
): Promise<CompanySubjectDto> {
  return apiFetch<CompanySubjectDto>("/ael/subject/company", {
    method: "POST",
    body: JSON.stringify({ companyUuid: COMPANY_UUID, parentOfficialAccountingSubjectId, name }),
  });
}

/** 自建子科目改名；銀行連動的子科目不可在此改名 */
export function renameCompanySubject(uuid: string, name: string): Promise<CompanySubjectDto> {
  return apiFetch<CompanySubjectDto>(`/ael/subject/company/${encodeURIComponent(uuid)}`, {
    method: "PUT",
    body: JSON.stringify({ companyUuid: COMPANY_UUID, name }),
  });
}

/** 停用或再啟用自建子科目；停用後科目選單不再出現，日記帳匯入已選者會變成 chosenInvalid */
export function setCompanySubjectActive(uuid: string, isActive: boolean): Promise<CompanySubjectDto> {
  return apiFetch<CompanySubjectDto>(`/ael/subject/company/${encodeURIComponent(uuid)}/active`, {
    method: "PUT",
    body: JSON.stringify({ companyUuid: COMPANY_UUID, isActive }),
  });
}

/** 使用者常用科目（已依 rank 由高到低排序）；scenario 為後端必填參數，見 SubjectUsageScenario */
export function listSubjectUsage(scenario: SubjectUsageScenario, value = ""): Promise<SubjectUsageDto[]> {
  return apiFetch<SubjectUsageDto[]>(
    `/ael/subject/usage${buildQuery({ acUuid: COMPANY_UUID, scenario, value })}`,
  );
}

/** AI 辨識科目的使用場景：0 銀行總覽、1 進項、2 銷項 */
export type SubjectIdentifyScenario = 0 | 1 | 2;

/**
 * 依交易描述請 AI 建議最多 3 個會計科目（/ael/subject/identify）。
 * 描述與會計科目辨識無關或無法辨識時，後端回 400（errorCode 0003），呼叫端需另外處理，
 * 不當一般錯誤丟出（見 SubjectPicker.handleAiSubmit）。
 */
export function identifySubject(
  text: string,
  scenario: SubjectIdentifyScenario,
): Promise<SubjectIdentifyCandidateDto[]> {
  return apiFetch<{ candidates: SubjectIdentifyCandidateDto[] }>(
    "/ael/subject/identify",
    {
      method: "POST",
      body: JSON.stringify({ text, scenario }),
    },
  ).then((res) => res.candidates);
}
