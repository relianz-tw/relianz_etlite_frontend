'use client';

import Button from '@/components/ui/Button';
import Stepper from '@/components/ui/Stepper';
import { ChevronLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import LockedBanner from '../components/LockedBanner';
import { useLock } from '../components/LockContext';
import { buildDetails, computeTotals, fmtNt } from './calc';
import BalanceBar from './components/BalanceBar';
import LeftoverDialog from './LeftoverDialog';
import { useEarningsDistribution } from './mockStore';
import AllocateStep from './steps/AllocateStep';
import MinutesStep from './steps/MinutesStep';
import ModeStep from './steps/ModeStep';
import SubmitStep from './steps/SubmitStep';
import SummaryView from './SummaryView';
import type { DistributionMode, GroupDraft, GroupKey } from './types';

const STEPS = [{ label: '確認盈餘' }, { label: '選擇方式' }, { label: '分配對象' }, { label: '議事錄' }, { label: '確認送出' }];
const STEP_CONFIRM = 0;
const STEP_MODE = 1;
const STEP_ALLOCATE = 2;
const STEP_MINUTES = 3;
const STEP_SUBMIT = 4;

export default function EarningsDistributionView() {
  const { company, record, ready, update } = useEarningsDistribution();
  const { isLocked } = useLock();
  const [step, setStep] = useState(STEP_CONFIRM);
  const [reached, setReached] = useState(STEP_CONFIRM);
  const [leftoverOpen, setLeftoverOpen] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);

  const details = useMemo(() => buildDetails(company, record), [company, record]);
  const totals = useMemo(() => computeTotals(company, details), [company, details]);
  const signedCount = company.directors.filter(d => record.signatures[d.id]).length;
  const allSigned = signedCount === company.directors.length;
  const retain = record.mode === 'retain';

  const goTo = (next: number) => {
    setStep(next);
    setReached(r => Math.max(r, next));
  };

  const handleModeChange = (mode: DistributionMode) => update(prev => ({ ...prev, mode }));
  const handleAgreeChange = (retainAgreed: boolean) => update(prev => ({ ...prev, retainAgreed }));
  const handleGroupChange = (key: GroupKey, next: GroupDraft) => update(prev => ({ ...prev, groups: { ...prev.groups, [key]: next } }));

  const canNext =
    step === STEP_CONFIRM ||
    (step === STEP_MODE && (record.mode === 'distribute' || (retain && record.retainAgreed))) ||
    (step === STEP_ALLOCATE && totals.remaining >= 0 && totals.allocated > 0) ||
    (step === STEP_MINUTES && allSigned) ||
    step === STEP_SUBMIT;

  const handleNext = () => {
    if (!canNext) return;
    if (step === STEP_MODE && retain) return goTo(STEP_MINUTES); // 保留盈餘不需要選分配對象
    if (step === STEP_ALLOCATE && totals.remaining > 0) return setLeftoverOpen(true);
    if (step === STEP_SUBMIT) {
      const now = new Date().toISOString();
      update(prev => ({ ...prev, status: 'completed', completedAt: now, agreedAt: prev.mode === 'retain' ? now : undefined }));
      setJustCompleted(true);
      return;
    }
    goTo(step + 1);
  };

  const handleBack = () => {
    if (step === STEP_MINUTES && retain) return setStep(STEP_MODE);
    if (step > STEP_CONFIRM) setStep(step - 1);
  };

  // 修改已完成的分配：回到可編輯狀態，已簽的議事錄作廢（內容可能會改）
  const handleEdit = () => {
    update(prev => ({ ...prev, status: 'draft', signatures: {}, signaturesVoided: Object.keys(prev.signatures).length > 0 }));
    setJustCompleted(false);
    setStep(retain ? STEP_MODE : STEP_ALLOCATE);
    setReached(STEP_SUBMIT);
  };

  if (!ready) return <div className="min-h-screen bg-surface-off-white" />;

  const eligible = company.earnings > 0;

  return (
    <div className="min-h-screen bg-surface-off-white">
      <div className="mx-auto max-w-[1200px] px-4 pb-24 pt-4 nav:px-7 nav:pb-7 nav:pt-7">
        <div className="mb-6">
          <h1 className="font-notoSerif text-[26px] font-semibold tracking-tight text-neutral-dark nav:text-[28px]">盈餘分配</h1>
          <p className="mt-1 text-sm text-neutral-mid">營所稅申報後，選擇上一年度盈餘的分配方式；結果會在隔年度各類扣繳申報時帶入</p>
        </div>

        <LockedBanner className="mb-5" />

        {!eligible ? (
          <div className="rounded-lg border border-neutral-blue-gray/30 bg-white px-6 py-12 text-center">
            <div className="text-base font-semibold text-neutral-dark">目前沒有需要分配的盈餘</div>
            <div className="mt-1 text-[13px] text-neutral-mid">
              {company.earningsYearRoc} 年度累計盈餘為 {fmtNt(Math.max(company.earnings, 0))}，不需要做盈餘分配。
            </div>
          </div>
        ) : record.status === 'completed' ? (
          <SummaryView company={company} record={record} details={details} totals={totals} locked={isLocked} justCompleted={justCompleted} onEdit={handleEdit} />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="rounded-lg border border-neutral-blue-gray/30 bg-white px-5 py-5 nav:px-8">
              <Stepper steps={STEPS} currentIndex={step} reachedIndex={reached} canGoTo={i => i < step} onStepClick={setStep} />
            </div>

            <BalanceBar companyName={company.name} yearRoc={company.earningsYearRoc} earnings={company.earnings} totals={totals} showAllocation={step === STEP_ALLOCATE} />

            {step === STEP_CONFIRM && (
              <div className="flex flex-col gap-3 rounded-lg border border-neutral-blue-gray/30 bg-white p-6">
                <h2 className="font-notoSerif text-[22px] font-semibold text-neutral-dark">確認盈餘金額</h2>
                <p className="text-base leading-relaxed text-neutral-dark">
                  您 <b>{company.name}</b> <b>{company.earningsYearRoc} 年度</b> 尚有 <b>{fmtNt(company.earnings)}</b> 盈餘。
                </p>
                <p className="text-[15px] leading-relaxed text-neutral-dark">
                  依規定先提列 <b>{fmtNt(totals.reserve)}</b>（10%）作為法定盈餘公積，剩下 <b>{fmtNt(totals.distributable)}</b> 才是可分配盈餘。
                </p>
                <p className="text-sm text-neutral-mid">分配結果會在隔年度各類扣繳申報時帶入。</p>
              </div>
            )}
            {step === STEP_MODE && (
              <ModeStep mode={record.mode} retainAgreed={record.retainAgreed} totals={totals} onModeChange={handleModeChange} onAgreeChange={handleAgreeChange} />
            )}
            {step === STEP_ALLOCATE && (
              <AllocateStep company={company} record={record} details={details} totals={totals} signedCount={signedCount} onGroupChange={handleGroupChange} />
            )}
            {step === STEP_MINUTES && <MinutesStep company={company} record={record} details={details} totals={totals} />}
            {step === STEP_SUBMIT && record.mode && <SubmitStep mode={record.mode} details={details} totals={totals} />}

            {/* 手機版底部固定操作條（見 DESIGN.md Sticky Action Bar）；桌機改為一般排列 */}
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-neutral-blue-gray/30 bg-white px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] nav:static nav:z-auto nav:border-0 nav:bg-transparent nav:p-0">
              <Button variant="outline" icon={ChevronLeft} onClick={handleBack} disabled={step === STEP_CONFIRM}>
                上一步
              </Button>
              <Button onClick={handleNext} disabled={!canNext}>
                {step === STEP_SUBMIT ? '儲存分配' : '下一步'}
              </Button>
            </div>
          </div>
        )}
      </div>

      <LeftoverDialog
        open={leftoverOpen}
        remaining={Math.max(totals.remaining, 0)}
        tax={totals.leftoverTax}
        onBack={() => setLeftoverOpen(false)}
        onConfirm={() => {
          setLeftoverOpen(false);
          goTo(STEP_MINUTES);
        }}
      />
    </div>
  );
}
