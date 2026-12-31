'use client';

import { listSubjects, type JournalSubjectRow, type SubjectChoice } from '@/api/journalImport';
import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import SectionCard from '@/components/ui/SectionCard';
import StepNumber from '@/components/ui/StepNumber';
import type { OfficialSubjectDto } from '@/api/types';
import type { SubjectOption } from '@/components/ui/SubjectPicker';
import { isBankLinkedParent } from '@/components/ui/useChildSubjects';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { ArrowRight, FileSpreadsheet, Layers, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findDefaultBankChild, useBankParentPicks } from '../bankParentPicks';
import type { JournalImportController } from '../useJournalImport';
import { JournalSubjectPicker } from './JournalSubjectPicker';
import { SearchBox } from './SearchBox';
import { useServerPage } from './useServerPage';

const PAGE_SIZE = 10;
/** 「全部採用系統建議」逐頁讀完整份清單時每頁的筆數（後端上限 200） */
const FETCH_ALL_PAGE_SIZE = 200;

/** 三欄對照：檔案科目｜箭頭｜系統科目。表頭與每一列共用，確保左右對得整齊、同一列等高 */
const ROW_GRID = 'nav:grid nav:grid-cols-[minmax(0,1fr)_32px_minmax(0,1.3fr)]';
/** 來源底色，與第一步的欄位對應一致（見 FieldMappingCard）。桌機的列與列之間不留空隙，同一來源的底色才會上下連成一整區 */
const FILE_AREA = 'bg-surface-warm';
const SYSTEM_AREA = 'bg-brand-blue/5';
/** 每一列在各自底色區塊裡的白底小卡 */
const ROW_CARD = 'flex min-w-0 flex-1 flex-col rounded-md bg-white p-3';

const toOption = (choice: SubjectChoice): SubjectOption => ({
  id: choice.officialAccountingSubjectId,
  subjectCode: choice.subjectCode,
  name: choice.name,
  companyAccountingSubjectUuid: choice.companyAccountingSubjectUuid,
  bankAccountUuid: choice.bankAccountUuid,
});

/** 後端只有銀行存款的子科目能帶銀行帳戶；銀行借款的子科目帶了會被當成不符而拒絕 */
const BANK_DEPOSIT_CHILD_PREFIX = '0201112-';

const toChoice = (option: SubjectOption): SubjectChoice => ({
  officialAccountingSubjectId: option.id ?? 0,
  subjectCode: option.subjectCode,
  name: option.name,
  companyAccountingSubjectUuid: option.companyAccountingSubjectUuid,
  bankAccountUuid: option.subjectCode.startsWith(BANK_DEPOSIT_CHILD_PREFIX) ? option.bankAccountUuid : undefined,
});

/** 目前選的就是系統推薦的那個。系統會自動把推薦存成已選，所以不能用「有沒有選過」判斷 */
const isSameChoice = (a: SubjectChoice | null, b: SubjectChoice | null): boolean =>
  a !== null &&
  b !== null &&
  a.officialAccountingSubjectId === b.officialAccountingSubjectId &&
  (a.companyAccountingSubjectUuid ?? '') === (b.companyAccountingSubjectUuid ?? '');

interface SubjectMappingProps {
  controller: JournalImportController;
  stepNumber: number;
  /** 開啟新增銀行帳戶（帳簿頁跳出表單，開帳精靈回到銀行帳戶頁） */
  onAddBankAccount: () => void;
  /** 新增銀行帳戶按鈕旁的說明：會去哪裡、新增後怎麼用 */
  addBankAccountHint: string;
}

/**
 * 檢查結果：原檔用到的每個會計科目（含銀行存款）都要對應到系統科目。
 * 系統推薦的先帶入並標綠框，使用者可用科目選單改選；銀行存款只能選「銀行存款」母科目（實際帶預設帳戶的子科目），或建立銀行帳戶時產生的子科目。
 * 其他科目可在選單內新增自建子科目。
 */
export function SubjectMapping({ controller, stepNumber, onAddBankAccount, addBankAccountHint }: SubjectMappingProps) {
  const { batch, summary, listStamp, chooseSubject, refreshSubjects, acceptSuggestions, recognize, working } = controller;
  const [message, setMessage] = useState('');
  /** 選科目失敗的訊息，顯示在那一列下方 */
  const [pickError, setPickError] = useState<{ fileCode: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const batchId = batch?.batchId;
  const { picks: bankParentPicks, remember: rememberBankParent } = useBankParentPicks(batchId);
  const list = useServerPage<JournalSubjectRow>(Boolean(batchId), PAGE_SIZE, listStamp, ({ page, pageSize, q }) => listSubjects(batchId as string, { q, page, pageSize }));

  /** 全部採用系統建議：讀完整份清單，把「有建議、使用者還沒選」的一次送出 */
  const acceptAll = async (auto = false) => {
    if (!batchId) return;
    setBusy(true);
    setMessage('');
    try {
      const pending: Array<SubjectChoice & { fileCode: string }> = [];
      for (let page = 1; ; page += 1) {
        const result = await listSubjects(batchId, { page, pageSize: FETCH_ALL_PAGE_SIZE });
        result.items.forEach(row => {
          if (row.suggestion && !row.chosen) pending.push({ ...row.suggestion, fileCode: row.fileCode });
        });
        if (page * FETCH_ALL_PAGE_SIZE >= result.total) break;
      }
      if (pending.length === 0) {
        if (!auto) setMessage('沒有可採用的系統建議');
        return;
      }
      setMessage((await acceptSuggestions(pending)) ?? '');
    } catch {
      setMessage('操作失敗，請稍後再試');
    } finally {
      setBusy(false);
    }
  };

  // 進到這一步就自動採用系統推薦，使用者只需要改錯的。
  // 以「批次＋未對應數」記錄試過的狀態，沒有推薦可採用或送出失敗時不會一直重送
  const unmapped = summary?.subjects.unmapped ?? 0;
  const autoAccepted = useRef('');
  useEffect(() => {
    const key = `${batchId}:${unmapped}`;
    if (batch?.status !== 'ANALYZED' || unmapped === 0 || working || busy || autoAccepted.current === key) return;
    autoAccepted.current = key;
    void acceptAll(true);
    // acceptAll 每次 render 都是新的，只在批次狀態或未對應數改變時觸發
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, batch?.status, unmapped, working, busy]);

  if (!summary || (list.total === 0 && !list.query && !list.loading)) return null;
  const hasFailed = list.items.some(row => row.recognizeStatus === 'FAILED');
  const recognizing = working === 'recognize';

  const pick = async (row: JournalSubjectRow, option: SubjectOption, subject: OfficialSubjectDto) => {
    const isBankParent = !option.companyAccountingSubjectUuid && isBankLinkedParent(option.subjectCode);
    setPickError(null);
    try {
      let choice = toChoice(option);
      if (isBankParent) {
        // 選銀行母科目：送出預設帳戶的子科目，畫面仍顯示母科目
        const child = await findDefaultBankChild(subject.name, subject.children ?? []);
        choice = toChoice({ ...option, subjectCode: child.subjectCode, name: child.name, companyAccountingSubjectUuid: child.uuid, bankAccountUuid: child.bankAccountUuid });
      }
      const error = await chooseSubject(row.fileCode, choice);
      if (error) setPickError({ fileCode: row.fileCode, message: error });
      else rememberBankParent(row.fileCode, isBankParent ? { childUuid: choice.companyAccountingSubjectUuid ?? '', subjectCode: option.subjectCode, name: option.name } : null);
    } catch (e) {
      setPickError({ fileCode: row.fileCode, message: getFriendlyErrorMessage(e) });
    }
  };

  return (
    <SectionCard>
      <div className='flex items-center gap-2.5'>
        <StepNumber value={stepNumber} />
        <h2 className='text-base font-semibold text-neutral-dark'>{summary.subjects.total.toLocaleString()} 個會計科目要對應系統科目</h2>
      </div>
      <p className='text-sm leading-relaxed text-neutral-dark'>
        檔案裡用到的每個科目，都要對應到系統的會計科目。系統已自動套用推薦（<strong className='text-semantic-success'>綠框</strong>），您可以直接改選。
        想分得更細，可以在科目選單最下方新增子科目。銀行科目選「銀行存款」會記入預設帳戶，也可以選底下的銀行帳戶分開記。
      </p>

      <div className='flex flex-wrap items-center gap-2'>
        <Button variant='ghost' size='sm' onClick={() => acceptAll()} disabled={busy || recognizing}>
          全部採用系統建議
        </Button>
        {hasFailed && (
          <Button variant='ghost' size='sm' onClick={() => recognize()} disabled={busy || recognizing}>
            重新辨識失敗的科目
          </Button>
        )}
        {message && <span className='text-[13px] text-semantic-error'>{message}</span>}
      </div>

      <SearchBox value={list.query} onChange={list.setQuery} placeholder='搜尋檔案科目的代號或名稱' />

      {/* 手機：一組一組上下排，組與組之間留空隙；桌機：左右兩個連續的底色區塊 */}
      <div className='flex flex-col gap-3 nav:gap-0'>
        <div className={`hidden ${ROW_GRID}`}>
          <div className={`flex items-center gap-2 p-3 text-sm font-semibold text-semantic-warm-dark ${FILE_AREA} ${list.items.length > 0 ? 'rounded-t-md' : 'rounded-md'}`}>
            <FileSpreadsheet size={16} aria-hidden='true' />
            您檔案裡的科目
          </div>
          <span />
          <div className={`flex items-center gap-2 p-3 text-sm font-semibold text-brand-blue ${SYSTEM_AREA} ${list.items.length > 0 ? 'rounded-t-md' : 'rounded-md'}`}>
            <Layers size={16} aria-hidden='true' />
            對應的系統科目
          </div>
        </div>
        {list.items.map(row => {
          // 已選但失效（例如銀行帳戶被停用）的視為沒選，要使用者重選；沒選過的用系統推薦
          const chosen = row.chosenInvalid ? null : row.chosen;
          const choice = chosen ?? row.suggestion;
          // 使用者選的是銀行母科目（實際存的是預設帳戶的子科目）；和後端目前存的一致才顯示母科目
          const parentPick = bankParentPicks[row.fileCode];
          const shownParent = chosen && parentPick && parentPick.childUuid === chosen.companyAccountingSubjectUuid ? parentPick : null;
          const name = row.fileName || '';
          const sides = [row.debitCount && `借方 ${row.debitCount.toLocaleString()} 列`, row.creditCount && `貸方 ${row.creditCount.toLocaleString()} 列`].filter(Boolean).join('、');
          const failed = row.recognizeStatus === 'FAILED';
          const needsAttention = !choice || row.chosenInvalid;
          const attention = row.chosenInvalid ? '先前選的科目已失效（例如子科目或銀行帳戶已停用），請重新選擇' : !choice ? (row.isBank ? '請選擇「銀行存款」或底下的銀行帳戶' : '請選擇對應的系統科目') : '';
          return (
            <div key={row.fileCode} className={`group flex flex-col ${ROW_GRID}`}>
              <div className={`flex rounded-t-md p-3 nav:rounded-none nav:pt-0 nav:group-last:rounded-b-md ${FILE_AREA}`}>
                <div className={`${ROW_CARD} gap-1`}>
                  <span className='flex items-center gap-2 text-sm font-semibold text-neutral-dark'>
                    {!name && '科目代號'}
                    <span className='shrink-0 font-mono tabular-nums'>{row.fileCode}</span>
                    {name && <span className='min-w-0 break-words'>{name}</span>}
                  </span>
                  <span className='text-xs text-neutral-mid'>
                    {row.isBank && '銀行存款科目　'}用於 {row.usageCount.toLocaleString()} 列明細{sides && `（${sides}）`}
                  </span>
                  {row.sampleSummaries?.map(summary => (
                    <span key={summary} className='truncate text-xs text-neutral-mid' title={summary}>
                      例：{summary}
                    </span>
                  ))}
                  {needsAttention && (
                    <span className='flex items-center gap-1 text-xs text-semantic-warm-dark'>
                      <TriangleAlert size={12} aria-hidden='true' />
                      {attention}
                    </span>
                  )}
                  {failed && (
                    <span className='flex items-center gap-2 text-xs text-semantic-warm-dark'>
                      系統辨識失敗，可重新辨識或直接選擇
                      <button type='button' disabled={busy || recognizing} onClick={() => recognize([row.fileCode])} className='font-semibold text-brand-blue hover:underline disabled:opacity-50'>
                        重新辨識
                      </button>
                    </span>
                  )}
                </div>
              </div>
              {/* 下方留白與小卡相同，箭頭才會對準小卡正中間 */}
              <div className='hidden items-center justify-center pb-3 nav:flex'>
                <ArrowRight aria-hidden='true' size={18} className='text-neutral-mid' />
              </div>
              <div className={`flex rounded-b-md p-3 nav:rounded-none nav:pt-0 nav:group-last:rounded-b-md ${SYSTEM_AREA}`}>
                <div className={`${ROW_CARD} justify-center gap-1.5`}>
                  <JournalSubjectPicker
                    value={choice ? (shownParent ? { id: choice.officialAccountingSubjectId, subjectCode: shownParent.subjectCode, name: shownParent.name } : toOption(choice)) : null}
                    onChange={(option, subject) => pick(row, option, subject)}
                    // 失效的列只是暫時顯示推薦，還沒套用，不標綠框；選母科目是使用者自己選的，也不標
                    suggested={!row.chosenInvalid && !shownParent && isSameChoice(choice, row.suggestion)}
                    bankDepositOnly={row.isBank}
                    onChildrenChanged={refreshSubjects}
                    title={`選擇「${name}」對應的科目`}
                  />
                  {shownParent && choice && <p className='text-xs text-neutral-mid'>會記入預設帳戶：{choice.name}</p>}
                  {pickError?.fileCode === row.fileCode && (
                    <p role='alert' className='text-xs text-semantic-error'>
                      {pickError.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {list.items.length === 0 && <p className='py-6 text-center text-sm text-neutral-mid'>{list.loading ? '讀取中…' : list.error || '沒有符合的科目'}</p>}
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2 text-[13px] text-neutral-mid'>
        <span>
          已對應 {summary.subjects.mapped.toLocaleString()} 個，共 {summary.subjects.total.toLocaleString()} 個
          {summary.subjects.unmapped > 0 && <strong className='ml-2 text-semantic-warm-dark'>尚有 {summary.subjects.unmapped.toLocaleString()} 個沒有對應</strong>}
        </span>
        <span>
          第 {list.rangeStart}–{list.rangeEnd} 個，共 {list.total.toLocaleString()} 個
        </span>
      </div>
      <Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <div className='flex flex-wrap items-center gap-2'>
        <Button variant='ghost' size='sm' onClick={onAddBankAccount}>
          找不到銀行子科目？新增銀行帳戶
        </Button>
        <span className='text-xs text-neutral-mid'>{addBankAccountHint}</span>
      </div>
    </SectionCard>
  );
}
