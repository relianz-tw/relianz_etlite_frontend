'use client';

import { useInitialization } from '../../state/InitializationContext';
import { isMaskedValue, lockedCoverValues, STEP } from '../../state/initializationReducer';
import { useAddressPostal } from '../../hooks/useAddressPostal';
import { isSameAddress } from '../../utils/addressCompare';
import { saveOpeningSetup } from '../../utils/saveOpeningSetup';
import { StageProgress } from '../../journal-import/components/StageProgress';
import type { JournalImportDraft } from '../../journal-import/types';
import { useJournalImport, WORKING_TITLES } from '../../journal-import/useJournalImport';
import { ORG_TYPE_LABEL, findFormInMessage, formTitleOf, getPageLabel, isIntroPage, isPageFilled, resolveReportPage } from '../../reports';
import { orgTypeMatchesName } from '../../reports/registrationDocs';
import { buildConfirmForms } from '../../reports/confirmPayload';
import { createDefaultOtherChannel } from '@/api/channelRules';
import { confirmCit } from '@/api/peit';
import { StepPageHeader } from '@/components/initialization/StepPageHeader';
import Button from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { fmtCurrency, formatYyyymmddRoc } from '@/lib/utils';
import { TriangleAlert } from 'lucide-react';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';

/** 確認開帳失敗時要顯示的內容；formCode 對得到時附「回去修正」直接跳到該份文件 */
interface ConfirmError {
  message: string;
  formCode?: string;
}

export function Step5Confirm() {
  const { state, dispatch } = useInitialization();
  const [submitting, setSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState<ConfirmError | null>(null);
  // 日記帳在上一步只準備好內容，這裡接回同一批，確認開帳時才寫進帳簿
  const saveJournal = useCallback((patch: Partial<JournalImportDraft>) => dispatch({ type: 'SET_JOURNAL_IMPORT', payload: patch }), [dispatch]);
  const journal = useJournalImport({ saved: state.journalImport, save: saveJournal, wizard: { openingDate: state.openingBalance.baseDate, saveOpening: () => saveOpeningSetup(state) } });
  const busy = submitting || journal.working !== null;
  // 送出後批次狀態會變動，這時不顯示「尚未完成」
  const journalMessage = busy ? '' : journal.error || (journal.restoring ? '' : (journal.wizardBlock ?? ''));
  const balanceSheetFields = state.reports.CIT_BALANCE_SHEET.fields;
  const totalAssets = Number(balanceSheetFields.BS_1000?.value) || 0; // 資產總計
  const totalLiabilitiesAndEquity = Number(balanceSheetFields.BS_9000?.value) || 0; // 負債及權益總計
  const isBalanced = totalAssets === totalLiabilitiesAndEquity;
  const hasReports = state.operatingStatus === 'over_one_year';

  // 尚未填寫的頁面：只提醒不阻擋，點了可跳回該頁補填（補完用「下一頁」走回確認頁）
  const missingPages = hasReports
    ? state.reportPages.flatMap((spec, index) =>
        // 營業稅開始頁沒有要填的東西，不列進未填清單
        isIntroPage(spec) || isPageFilled(state.reports, resolveReportPage(spec, state.vatChoices).reportKey)
          ? []
          : [{ index, label: getPageLabel(spec, state.vatChoices) }]
      )
    : [];

  // 儲存失敗的那份文件在逐頁清單的位置（營所稅頁的 key 就是 formCode）；對不到就不給跳轉按鈕
  const errorPageIndex = confirmError?.formCode ? state.reportPages.findIndex(p => p.key === confirmError.formCode) : -1;

  // 組織型態由步驟 2 決定
  const orgTypeLabel = state.orgType ? ORG_TYPE_LABEL[state.orgType] : '';
  // 組織型態是依公司名稱判定的，兩邊對不上多半是名稱打錯；只提醒不阻擋
  const orgTypeMismatch = !orgTypeMatchesName(state.orgType, state.company.name);

  // 付款資料的公司地址 vs 登記事項表的登記地址。同一個地址在兩份文件上的寫法常常不同
  // （臺／台、十樓／10樓、六段／6段），所以先查兩邊的郵遞區號再比，規則見 utils/addressCompare
  const paymentAddress = state.payment.address;
  const registeredAddress = String(lockedCoverValues(state.reports)?.HDR_ADDRESS ?? '');
  // 任一邊沒值或被遮蔽（含 *）時對不上是正常的，不比
  const canCompareAddress =
    paymentAddress.trim() !== '' && registeredAddress.trim() !== '' && !isMaskedValue(paymentAddress) && !isMaskedValue(registeredAddress);
  const paymentPostal = useAddressPostal(paymentAddress, canCompareAddress);
  const registeredPostal = useAddressPostal(registeredAddress, canCompareAddress);
  // 查詢中先不顯示，避免提醒閃一下又消失；查不到郵遞區號時 isSameAddress 會退回純字串比對
  const addressMismatch =
    canCompareAddress &&
    !paymentPostal.loading &&
    !registeredPostal.loading &&
    !isSameAddress(
      { address: paymentAddress, postal: paymentPostal.result?.postal ?? '', correct: paymentPostal.result?.correct ?? false },
      { address: registeredAddress, postal: registeredPostal.result?.postal ?? '', correct: registeredPostal.result?.correct ?? false }
    );

  const handleConfirm = async () => {
    // 逐頁核對的資料先寫入後端；失敗就擋在這一步，避免使用者以為已存但實際沒存
    setSubmitting(true);
    setConfirmError(null);
    try {
      const forms = await buildConfirmForms(state);
      if (forms.length > 0) {
        const result = await confirmCit(forms);
        // 前端只送有資料的表、present 一律 true，後端還是略過代表那份資料真的有問題（缺年、缺期），不默默帶過
        const skipped = result.forms.filter(f => f.skipped);
        if (skipped.length > 0) {
          setConfirmError({
            message: `以下 ${skipped.length} 份文件沒有寫入：${skipped.map(f => `${formTitleOf(f.formCode)}（${f.skipReason ?? '原因不明'}）`).join('、')}`,
            formCode: skipped[0].formCode,
          });
          setSubmitting(false);
          return;
        }
        toast.success(`已儲存 ${result.writtenFormCount} 份文件`);
      }
    } catch (error) {
      // 後端把驗證與跨表不符的原文放在 message，可直接給使用者看（如「財產目錄未折減餘額總計與資產負債表 1400 欄不符」）
      const message = getFriendlyErrorMessage(error, '開帳資料儲存失敗，請稍後再試');
      setConfirmError({ message, formCode: findFormInMessage(message) ?? undefined });
      setSubmitting(false);
      return;
    }

    // 公司資料與開帳日失敗就擋在這一步（避免重蹈 cashflow /startUp 失敗仍照樣前進的問題）；重送會覆寫，故重試安全
    try {
      await saveOpeningSetup(state);
    } catch (error) {
      setConfirmError({ message: `開帳基準日儲存失敗，請再按一次確認。${getFriendlyErrorMessage(error, '')}` });
      setSubmitting(false);
      return;
    }
    // 日記帳放在開帳日之後、最後才寫：後端會核對分析時的開帳日。失敗原因由 journal.error 顯示，再按一次會接續
    if (state.journalImport.batchId && !(await journal.confirmImport())) {
      setSubmitting(false);
      return;
    }
    // 開帳資料都寫入後才建預設銷售管道「其他」（收款帳戶由上一頁的銀行帳戶頁選定）。
    // 開帳本身已經完成，建管道失敗不回頭擋使用者：設定頁與第一次新增銷項交易時都還有既有的開通入口可補
    if (state.receivingAccountUuid) {
      await createDefaultOtherChannel(state.receivingAccountUuid).catch(() => {
        toast.error('預設銷售管道「其他」建立失敗，可於「設定／收款設定」手動啟用');
      });
    }

    setSubmitting(false);
    dispatch({ type: 'NEXT_STEP' });
  };

  return (
    <>
      <StepPageHeader
        kicker='確認'
        title='確認開帳'
        nav={{
          onPrev: busy ? undefined : () => dispatch({ type: 'PREV_STEP' }),
          onNext: handleConfirm,
          nextLabel: busy ? '儲存中…' : '確認開帳',
          nextDisabled: busy || journal.wizardBlock !== null,
          hint: busy || !journal.wizardBlock ? undefined : journal.restoring ? journal.wizardBlock : '日記帳需要處理，請見上方說明',
        }}
      >
        <p className='text-sm text-neutral-mid'>確認以下資料無誤後即完成開帳設定，開帳基準日設定後將作為日後記帳的起點。</p>
      </StepPageHeader>

      <>
        {journal.progress && journal.working && <StageProgress open title={WORKING_TITLES[journal.working]} progress={journal.progress} />}
        {journalMessage && (
          <div role='alert' className='flex flex-col gap-3 rounded-md border border-semantic-error bg-semantic-error/10 p-4 nav:flex-row nav:items-center'>
            <TriangleAlert size={20} className='shrink-0 text-semantic-error' />
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-sm font-bold text-semantic-error'>{journal.openingDateConflict ? '開帳基準日與已匯入的日記帳不一致' : journal.batch?.frozen ? '日記帳尚未全部匯入' : '日記帳尚未匯入'}</span>
              <span className='text-[13px] leading-relaxed text-neutral-dark'>
                {journalMessage}
                {journal.batch?.frozen && !journal.wizardBlock && <span className='block'>再按一次「確認開帳」會接續未完成的部分，已寫入的不會重複。</span>}
              </span>
            </div>
            <Button size='sm' className='shrink-0 nav:ml-auto' onClick={() => dispatch({ type: 'GO_TO_STEP', payload: { step: journal.openingDateConflict ? STEP.OPERATING : STEP.JOURNAL_IMPORT } })}>
              回到「{journal.openingDateConflict ? '營運狀況' : '日記帳'}」
            </Button>
          </div>
        )}
        {confirmError && (
          <div role='alert' className='flex flex-col gap-3 rounded-md border border-semantic-error bg-semantic-error/10 p-4 nav:flex-row nav:items-center'>
            <TriangleAlert size={20} className='shrink-0 text-semantic-error' />
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-sm font-bold text-semantic-error'>開帳資料儲存失敗</span>
              <span className='text-[13px] leading-relaxed text-neutral-dark'>{confirmError.message}</span>
            </div>
            {errorPageIndex >= 0 && (
              <Button
                size='sm'
                className='shrink-0 nav:ml-auto'
                onClick={() => dispatch({ type: 'GO_TO_STEP', payload: { step: STEP.REPORTS, reportIndex: errorPageIndex } })}
              >
                回去修正「{formTitleOf(confirmError.formCode!)}」
              </Button>
            )}
          </div>
        )}

        {orgTypeMismatch && (
          <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
            <TriangleAlert size={16} className='mt-0.5 shrink-0' />
            <div className='flex flex-col gap-1.5'>
              <span className='text-sm font-bold'>組織型態和公司名稱對不上</span>
              <span className='text-[13px] leading-relaxed'>
                這裡顯示的是「{orgTypeLabel}」，但公司名稱是「{state.company.name}」。
                組織型態是依公司名稱判定的，請確認是不是名稱打錯了；要更正請回到「付款資料」修改公司名稱。
              </span>
            </div>
          </div>
        )}

        {addressMismatch && (
          <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
            <TriangleAlert size={16} className='mt-0.5 shrink-0' />
            <div className='flex flex-col gap-1.5'>
              <span className='text-sm font-bold'>地址和登記事項表對不上</span>
              <span className='text-[13px] leading-relaxed'>
                付款資料填的是「{paymentAddress}」，登記事項表上是「{registeredAddress}」。
                請確認是不是打錯了；要更正請回到「付款資料」修改地址。
              </span>
            </div>
          </div>
        )}

        {missingPages.length > 0 && (
          <div className='flex items-start gap-2 rounded-md border border-brand-tan/40 bg-brand-tan/10 p-3 text-semantic-warm-dark'>
            <TriangleAlert size={16} className='mt-0.5 shrink-0' />
            <div className='flex flex-col gap-1.5'>
              <span className='text-sm font-bold'>以下 {missingPages.length} 份尚未填寫</span>
              <span className='text-[13px] leading-relaxed'>不影響確認開帳，需要時可點選回去補填，補完按「下一頁」即可走回此頁。</span>
              <ul className='flex flex-wrap gap-x-4 gap-y-1 text-[13px]'>
                {missingPages.map(page => (
                  <li key={page.index}>
                    <button
                      type='button'
                      onClick={() => dispatch({ type: 'GO_TO_STEP', payload: { step: STEP.REPORTS, reportIndex: page.index } })}
                      className='font-medium text-brand-blue underline-offset-2 hover:underline'
                    >
                      {page.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <SectionCard title='公司資料'>
          <dl className='grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm'>
            <dt className='text-neutral-mid'>組織型態</dt>
            <dd className='text-neutral-dark'>{orgTypeLabel || '—'}</dd>
            <dt className='text-neutral-mid'>統一編號</dt>
            <dd className='text-neutral-dark'>{state.company.taxId || '—'}</dd>
            <dt className='text-neutral-mid'>公司名稱</dt>
            <dd className='text-neutral-dark'>{state.company.name || '—'}</dd>
            <dt className='text-neutral-mid'>負責人</dt>
            <dd className='text-neutral-dark'>{state.company.representative || '—'}</dd>
            <dt className='text-neutral-mid'>地址</dt>
            <dd className='text-neutral-dark'>{state.company.address || '—'}</dd>
            <dt className='text-neutral-mid'>負責人電話</dt>
            <dd className='text-neutral-dark'>{state.company.phone || '—'}</dd>
            <dt className='text-neutral-mid'>稅籍編號</dt>
            <dd className='text-neutral-dark'>{state.company.taxRegNo || '—'}</dd>
            {hasReports ? (
              <>
                <dt className='text-neutral-mid'>行業別</dt>
                <dd className='text-neutral-dark'>{state.company.industryName || '—'}</dd>
              </>
            ) : (
              <>
                {/* 未滿一年的公司資料表單沒有行業別輸入，改顯示郵寄區號與聯絡人 */}
                <dt className='text-neutral-mid'>郵寄區號</dt>
                <dd className='text-neutral-dark'>{state.company.zipCode || '—'}</dd>
                <dt className='text-neutral-mid'>聯絡人姓名</dt>
                <dd className='text-neutral-dark'>{state.company.contactName || '—'}</dd>
                <dt className='text-neutral-mid'>聯絡人電話</dt>
                <dd className='text-neutral-dark'>{state.company.contactPhone || '—'}</dd>
                <dt className='text-neutral-mid'>聯絡人信箱</dt>
                <dd className='text-neutral-dark'>{state.company.contactEmail || '—'}</dd>
              </>
            )}
            <dt className='text-neutral-mid'>開帳基準日</dt>
            <dd className='font-semibold text-brand-blue'>
              {state.openingBalance.baseDate ? formatYyyymmddRoc(state.openingBalance.baseDate) : '—'}
            </dd>
          </dl>
        </SectionCard>

        {journal.batch && journal.summary && !journal.wizardBlock && (
          <SectionCard title='日記帳'>
            <p className='text-sm leading-relaxed text-neutral-dark'>
              {journal.batch.status === 'IMPORTED' ? (
                <>「{journal.batch.fileName}」的傳票已寫入帳簿。</>
              ) : (
                <>
                  「{journal.batch.fileName}」在開帳基準日之後共 <strong>{journal.importableCount.toLocaleString()} 張傳票</strong>，按下「確認開帳」後才會寫入帳簿；您選擇不匯入的不會寫入。資料量較大時需要數分鐘。
                </>
              )}
            </p>
          </SectionCard>
        )}

        {hasReports && (
          <SectionCard title='期初試算表摘要'>
            <dl className='grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm'>
              <dt className='text-neutral-mid'>資產總計</dt>
              <dd className='text-neutral-dark'>{fmtCurrency(totalAssets)}</dd>
              <dt className='text-neutral-mid'>負債及業主權益總計</dt>
              <dd className='text-neutral-dark'>{fmtCurrency(totalLiabilitiesAndEquity)}</dd>
            </dl>
            {!isBalanced && (
              <p className='mt-2 text-xs text-semantic-error'>
                借貸尚未平衡（差額 {fmtCurrency(totalAssets - totalLiabilitiesAndEquity)}），建議返回上一步調整。
              </p>
            )}
          </SectionCard>
        )}
      </>
    </>
  );
}
