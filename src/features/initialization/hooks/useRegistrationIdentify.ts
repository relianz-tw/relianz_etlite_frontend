'use client';

import { useRef, useState } from 'react';
import { getIdentifyErrorMessage, identifyCit } from '@/api/peit';
import { compressToJpegFile } from '@/lib/imageToJpeg';
import { normalizeDateToIso } from '@/lib/utils';
import { useInitialization } from '../state/InitializationContext';
import type { InitializationState, Partner } from '../state/initializationReducer';
import {
  COMMERCIAL_TRANSCRIPT_KEY,
  COMPANY_REGISTRATION_KEY,
  IDENTIFY_MAX_SIZE_MB,
  REGISTRATION_OFFICER_TO_COVER,
  buildReportPage,
  getIdentifiableDoc,
  isMaskedValue,
  getCurrentOpenYear,
  pickRowsByKeys,
  resolveToday,
  summaryGroupsFor,
  toRocYear,
  withLimitedCapital,
  withoutSharedFields,
  type IdentifiableDocSpec,
} from '../reports';
import { isLimitedCompany } from '../reports/registrationDocs';
import { toRowValues, toValueMap } from '../reports/identifiedValues';
import { loadFormMetadata } from './useFormMetadata';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'heic', 'heif'];

function getExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

/** notice：辨識沒抓到東西或檔案太大，只提醒不阻擋，使用者仍可直接往下一步手動填 */
type IdentifyStatus = 'idle' | 'recognizing' | 'notice' | 'error';

interface DocIdentifyState {
  status: IdentifyStatus;
  message: string;
}

const IDLE: DocIdentifyState = { status: 'idle', message: '' };

export interface RegistrationIdentify {
  /** 某一份登記文件目前的辨識狀態；沒辨識過回 idle */
  stateOf: (docCode: string) => DocIdentifyState;
  /** 辨識一份登記文件並把結果帶進後面的頁面；非 PDF／圖片或不是可辨識文件直接略過 */
  run: (docCode: string, file: File) => Promise<void>;
  /** 某份文件辨識值與原本欄位值不同的項目（欄位已改用文件值） */
  conflictsOf: (docCode: string) => string[];
  /** 刪除文件時清掉它的提示 */
  clear: (docCode: string) => void;
}

/** 比對用：去掉所有空白再比，排版差異不算不吻合 */
function squash(value: string | number | undefined): string {
  return String(value ?? '').replace(/\s/g, '');
}

/**
 * 登記文件（登記事項表、商業登記抄本、統一發票購票證）的辨識與帶入（步驟 3）。
 * 刻意與申報書的 FormIdentifyPanel 分開：這裡沒有對照面板、沒有覆蓋確認視窗，
 * 重新選檔案本身就是使用者的確認，直接以新結果取代。
 *
 * 三份文件共用 IDENTIFIABLE_DOCS 的設定（見 reports/registrationForm.ts），
 * 各自獨立記狀態，所以同一頁上三列的提示訊息不會互相蓋掉。
 */
export function useRegistrationIdentify(): RegistrationIdentify {
  const { state, dispatch } = useInitialization();
  const [docStates, setDocStates] = useState<Record<string, DocIdentifyState>>({});
  const [conflicts, setConflicts] = useState<Record<string, string[]>>({});
  // 辨識要等好幾秒，期間使用者可能改過欄位，比對與帶入都要讀最新的 state
  const stateRef = useRef(state);
  stateRef.current = state;

  const setDocState = (docCode: string, next: DocIdentifyState) => setDocStates(prev => ({ ...prev, [docCode]: next }));
  const stateOf = (docCode: string) => docStates[docCode] ?? IDLE;

  const run = async (docCode: string, originalFile: File) => {
    const spec = getIdentifiableDoc(docCode);
    if (!spec) return;

    const isPdf = originalFile.type === 'application/pdf';
    // HEIC 常拿到空的 file.type，圖片一律以副檔名判斷
    const isImage = IMAGE_EXTENSIONS.includes(getExtension(originalFile.name));
    if (!isPdf && !isImage) {
      setDocState(docCode, { status: 'notice', message: '這個格式無法辨識，檔案已保留，請於後面的頁面手動填寫' });
      return;
    }

    setDocState(docCode, { status: 'recognizing', message: '' });
    setConflicts(prev => ({ ...prev, [docCode]: [] }));
    try {
      // 圖片先壓縮成 JPG 再送；選檔時圖片不擋大小，以壓縮後的實際檔案為準
      const file = isImage ? await compressToJpegFile(originalFile) : originalFile;
      if (file.size > IDENTIFY_MAX_SIZE_MB * 1024 * 1024) {
        setDocState(docCode, { status: 'notice', message: `檔案超過 ${IDENTIFY_MAX_SIZE_MB}MB 無法辨識，檔案已保留，請於後面的頁面手動填寫` });
        return;
      }

      // 辨識需帶開帳民國年，但這一步還沒選（步驟 4 才選），一律退回依日期推算的當期年度
      const openingYear = state.openYear ?? getCurrentOpenYear(resolveToday(state.simulatedDate));
      // 欄位標籤要等 metadata 才畫得出摘要卡，先一起撈進快取；撈失敗不能擋住資料帶入
      const [result, metadata] = await Promise.all([identifyCit(file, openingYear), loadFormMetadata(spec.formNo, spec.formYear).catch(() => null)]);

      const form = result.forms.find(f => f.formCode === spec.formCode);
      // 後端還沒把這份文件加進 identify 回應時也會走到這裡，當成「沒辨識到」而不是錯誤
      if (!form || (!form.present && !form.errorCode)) {
        setDocState(docCode, { status: 'notice', message: '這份檔案沒有辨識到這份文件的資料，可直接進行下一步' });
        return;
      }
      if (form.errorCode) {
        setDocState(docCode, { status: 'error', message: form.errorMessage || '辨識失敗，請於後面的頁面手動填寫' });
        return;
      }

      const latest = stateRef.current;
      const isLimited = isLimitedCompany(latest.payment.companyName, latest.orgType);
      const identified = toValueMap(form.fields);
      const values = isLimited && spec.formCode === COMPANY_REGISTRATION_KEY ? withLimitedCapital(identified) : identified;
      // 一份文件的各組明細列混在同一個扁平陣列裡，只留這份文件用得到的那一組（見 pickRowsByKeys）
      const rows = spec.rowSection ? pickRowsByKeys(toRowValues(form.rows), spec.rowSection.matchKeys) : [];

      const fieldMap = metadata ? buildReportPage(metadata).fieldMap : {};
      const previous = latest.reports[spec.formCode]?.fields ?? {};
      const differs = summaryGroupsFor(spec, isLimited)
        .flatMap(group => group.keys)
        .flatMap(key => {
          const before = squash(previous[key]?.value);
          const after = squash(values[key]);
          if (!before || !after || before === after) return [];
          return [`${spec.labels?.[key] ?? fieldMap[key]?.label ?? key}：這份文件「${values[key]}」／原本「${previous[key]?.value}」`];
        });
      setConflicts(prev => ({ ...prev, [docCode]: differs }));

      // 共用的公司識別欄位挑掉後才送 APPLY_IDENTIFIED_FORM，避免 aiFilled 散到每一張結算表
      dispatch({ type: 'APPLY_IDENTIFIED_FORM', payload: { reportId: spec.formCode, fields: withoutSharedFields(values), rows } });

      // 封面與公司資料以文件值為準
      syncDocValues(spec, values, rows, latest, dispatch);
      if (spec.formCode === COMPANY_REGISTRATION_KEY) applyToInvestors(rows, state, dispatch);
      if (spec.formCode === COMMERCIAL_TRANSCRIPT_KEY) {
        applyEstablishYear(values, state, dispatch);
        applyToPartners(values, rows, state, dispatch);
      }

      setDocState(docCode, IDLE);
    } catch (err) {
      setDocState(docCode, { status: 'error', message: getIdentifyErrorMessage(err, '辨識失敗，請於後面的頁面手動填寫') });
    }
  };

  const conflictsOf = (docCode: string) => conflicts[docCode] ?? [];
  const clear = (docCode: string) => {
    setConflicts(prev => ({ ...prev, [docCode]: [] }));
    setDocState(docCode, IDLE);
  };

  return { stateOf, run, conflictsOf, clear };
}

type Dispatch = ReturnType<typeof useInitialization>['dispatch'];

/**
 * 把登記文件的值寫到封面與 state.company（未滿一年那條路線沒有封面，直接讀 company）。
 * 預設以文件值覆蓋；onlyBlank 只補空白，用在離開頁面時補上沒動過的預帶值，避免蓋掉後面頁面改過的內容。
 * 封面以 SET_REPORT_FIELD（aiFilled=false）寫入，會自動推播到其餘報表。
 */
export function syncDocValues(
  spec: IdentifiableDocSpec,
  values: Record<string, string | number>,
  rows: Record<string, string | number>[],
  state: InitializationState,
  dispatch: Dispatch,
  onlyBlank = false
) {
  const cover = state.reports.CIT_COVER?.fields ?? {};
  const writeCover = (key: string, value: string | number) => {
    const current = cover[key]?.value ?? '';
    // 遮蔽值（F12617****）不能蓋掉完整值
    if (current !== '' && (onlyBlank ? !isMaskedValue(current) : isMaskedValue(value))) return;
    if (current !== value) dispatch({ type: 'SET_REPORT_FIELD', payload: { reportId: 'CIT_COVER', key, value } });
  };

  const patch: Partial<InitializationState['company']> = {};
  for (const [from, value] of Object.entries(values)) {
    if (value === '') continue;
    if (spec.toCover[from]) writeCover(spec.toCover[from], value);
    const companyKey = spec.toCompany[from];
    if (companyKey && (!onlyBlank || state.company[companyKey] === '')) patch[companyKey] = String(value);
  }
  if (Object.keys(patch).length > 0) dispatch({ type: 'SET_COMPANY', payload: patch });

  // 登記事項表限定：負責人的身分證字號與住居所在董監事名單裡（姓名與 REPRESENTATIVE 相同的那一列），不是固定欄位
  if (spec.formCode !== COMPANY_REGISTRATION_KEY) return;
  const representative = String(values.REPRESENTATIVE ?? '').trim();
  const ownerRow = representative ? rows.find(row => String(row.ROW_NAME ?? '').trim() === representative) : undefined;
  for (const [from, to] of Object.entries(REGISTRATION_OFFICER_TO_COVER)) {
    const value = ownerRow?.[from];
    if (value !== undefined && value !== '') writeCover(to, value);
  }
}

/**
 * 董監事名單帶進投資人明細表（姓名、統編、持股三欄同名）。
 * 只在該表還完全沒有資料時帶，且只帶真的持股的人；名單本身不是完整股東名冊，
 * 使用者在步驟 4 的投資人明細頁要自行補齊其餘股東（摘要卡底下有註明）。
 */
function applyToInvestors(officers: Record<string, string | number>[], state: InitializationState, dispatch: Dispatch) {
  const existing = state.reports.CIT_INVESTORS?.rows ?? [];
  if (existing.some(row => Object.values(row).some(field => field.value !== '' && field.value !== 0))) return;
  const rows = officers
    .filter(row => Number(row.ROW_SHARES) > 0)
    .map(row => ({ ROW_NAME: row.ROW_NAME ?? '', ROW_ID_NO: row.ROW_ID_NO ?? '', ROW_SHARES: row.ROW_SHARES ?? '' }));
  if (rows.length === 0) return;
  dispatch({ type: 'APPLY_IDENTIFIED_FORM', payload: { reportId: 'CIT_INVESTORS', fields: {}, rows } });
}

/**
 * 商業登記抄本限定：核准設立日期推出設立年度（民國），供步驟 4 的「未分配盈餘是否需要」等判斷使用。
 * 只在使用者還沒填時帶。
 */
function applyEstablishYear(values: Record<string, string | number>, state: InitializationState, dispatch: Dispatch) {
  if (state.establishYear !== null) return;
  const iso = normalizeDateToIso(String(values.ESTABLISHED_ON ?? ''));
  if (!iso) return;
  const rocYear = toRocYear(new Date(`${iso}T00:00:00`).getFullYear());
  if (!Number.isFinite(rocYear)) return;
  dispatch({ type: 'SET_ESTABLISH_YEAR', payload: rocYear });
}

/**
 * 商業登記抄本限定：負責人與合夥人帶進負責人頁。
 * 抄本上沒有身分證字號與住居所，那兩格留空由使用者在負責人頁補；
 * 比照投資人明細表，只在還完全沒有資料時帶。
 */
function applyToPartners(
  values: Record<string, string | number>,
  partnerRows: Record<string, string | number>[],
  state: InitializationState,
  dispatch: Dispatch
) {
  if (state.partners.length > 0) return;
  const owner = String(values.RESPONSIBLE_PERSON ?? '').trim();
  const partners: Partner[] = [];
  if (owner) partners.push({ title: '負責人', name: owner, idNo: '', address: '', capital: Number(values.RESPONSIBLE_CAPITAL) || 0 });
  for (const row of partnerRows) {
    const name = String(row.ROW_PARTNER_NAME ?? '').trim();
    if (!name || name === owner) continue;
    partners.push({ title: '合夥人', name, idNo: '', address: '', capital: Number(row.ROW_CAPITAL) || 0 });
  }
  if (partners.length === 0) return;
  dispatch({ type: 'SET_PARTNERS', payload: partners });
}
