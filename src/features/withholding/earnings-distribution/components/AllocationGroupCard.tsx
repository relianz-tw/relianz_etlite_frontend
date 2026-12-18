'use client';

import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import TextInput from '@/components/ui/TextInput';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { canAutoSplit, fmtNt, groupPeople, groupRows, toAmount } from '../calc';
import type { AmountUnit, CompanyInfo, GroupDraft, GroupKey } from '../types';

interface GroupMeta {
  title: string;
  subtitle: string;
  /** 可切換「按持股比例自動分配」 */
  supportsAuto: boolean;
  /** 可切金額／百分比 */
  supportsUnit: boolean;
  /** 需要章程提醒 */
  charterNote: boolean;
}

const META: Record<GroupKey, GroupMeta> = {
  directors: { title: '本公司董事', subtitle: '可按出資比例自動分配，也可個別輸入', supportsAuto: true, supportsUnit: true, charterNote: true },
  supervisors: { title: '本公司監察人', subtitle: '每位監察人手動輸入，可選金額或百分比', supportsAuto: false, supportsUnit: true, charterNote: true },
  shareholders: { title: '本公司股東', subtitle: '非董事的股東，名單由系統帶入', supportsAuto: true, supportsUnit: false, charterNote: false },
  parent: { title: '母公司', subtitle: '資料取自公司資料', supportsAuto: false, supportsUnit: false, charterNote: false },
  employees: { title: '本公司員工', subtitle: '先選員工，再各自輸入金額（名單取自 扣繳 > 薪資 > 員工名單）', supportsAuto: false, supportsUnit: false, charterNote: false },
};

const UNIT_OPTIONS: { value: AmountUnit; label: string }[] = [
  { value: 'amount', label: '金額' },
  { value: 'percent', label: '百分比' },
];

/** 百分比輸入：用字串暫存輸入中的狀態（如「1.」），失焦或有效數字時才回寫數值 */
function PercentInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value ? String(value) : '');
  return (
    <div className="flex items-center gap-1.5">
      <TextInput
        widthClassName="w-28"
        inputMode="decimal"
        className="text-right"
        value={text}
        placeholder="0"
        onChange={e => {
          const next = e.target.value.replace(/[^0-9.]/g, '');
          setText(next);
          const num = Number(next);
          onChange(Number.isNaN(num) ? 0 : num);
        }}
      />
      <span className="text-sm text-neutral-mid">%</span>
    </div>
  );
}

interface AllocationGroupCardProps {
  groupKey: GroupKey;
  company: CompanyInfo;
  draft: GroupDraft;
  /** 目前仍可分配餘額，加入群組時預設帶入 */
  remaining: number;
  onChange: (next: GroupDraft) => void;
}

export default function AllocationGroupCard({ groupKey, company, draft, remaining, onChange }: AllocationGroupCardProps) {
  const meta = META[groupKey];
  const autoAvailable = meta.supportsAuto && canAutoSplit(groupKey, company);
  const fill = Math.max(remaining, 0);
  const rows = groupRows(groupKey, company, draft);
  const subtotal = rows.reduce((sum, r) => sum + r.amount, 0);
  const isAuto = draft.split === 'auto' && meta.supportsAuto;
  const unit: AmountUnit = groupKey === 'directors' || groupKey === 'supervisors' ? draft.unit : 'amount';

  const patch = (partial: Partial<GroupDraft>) => onChange({ ...draft, ...partial });

  // 加入分配時預設帶入目前剩餘全額，使用者再調整
  const handleToggle = () => {
    if (draft.enabled) {
      patch({ enabled: false });
      return;
    }
    const first = groupPeople(groupKey, company, { ...draft, picked: groupKey === 'employees' ? [company.employees[0]?.id ?? ''] : draft.picked })[0];
    if (meta.supportsAuto && autoAvailable) {
      patch({ enabled: true, split: 'auto', unit: 'amount', total: fill });
    } else if (groupKey === 'employees') {
      patch({ enabled: true, picked: first ? [first.id] : [], amounts: first ? { [first.id]: fill } : {} });
    } else {
      patch({ enabled: true, split: 'manual', unit: 'amount', amounts: first ? { [first.id]: fill } : {} });
    }
  };

  // 單位切換時把既有數字換算過去，避免使用者輸入的錢憑空變動
  const handleUnitChange = (next: AmountUnit) => {
    if (next === unit) return;
    const convert = (v: number) => (next === 'percent' ? Math.round((v / company.earnings) * 1000) / 10 : toAmount('percent', v, company.earnings));
    patch({ unit: next, total: convert(draft.total), amounts: Object.fromEntries(Object.entries(draft.amounts).map(([k, v]) => [k, convert(v)])) });
  };

  const handleAutoToggle = () => {
    if (isAuto) {
      // 自動 → 逐人：把目前自動分配的結果填進各人欄位，之後可個別調整
      patch({ split: 'manual', unit: 'amount', amounts: Object.fromEntries(rows.map(r => [r.personId, r.amount])) });
    } else {
      patch({ split: 'auto', unit: 'amount', total: subtotal });
    }
  };

  const setPersonAmount = (id: string, value: number) => patch({ amounts: { ...draft.amounts, [id]: value } });

  const togglePick = (id: string) => {
    const picked = draft.picked.includes(id) ? draft.picked.filter(x => x !== id) : [...draft.picked, id];
    patch({ picked });
  };

  // 平均分配：把「扣掉員工以外已分配」之後的剩餘額平分給已選員工
  const handleAverage = () => {
    if (draft.picked.length === 0) return;
    const per = Math.floor((fill + subtotal) / draft.picked.length);
    patch({ amounts: { ...draft.amounts, ...Object.fromEntries(draft.picked.map(id => [id, per])) } });
  };

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-neutral-blue-gray/30 bg-white p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="font-notoSerif text-lg font-semibold text-neutral-dark">{meta.title}</div>
          <div className="text-[13px] text-neutral-mid">{meta.subtitle}</div>
        </div>
        <Button variant={draft.enabled ? 'outline' : 'primary'} size="sm" onClick={handleToggle}>
          {draft.enabled ? '移除' : '加入分配'}
        </Button>
      </div>

      {draft.enabled && (
        <div className="flex flex-col gap-3 border-t border-neutral-blue-gray/30 pt-4">
          {meta.supportsAuto && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-dark">
              <Checkbox checked={isAuto} onChange={handleAutoToggle} disabled={!autoAvailable} aria-label="按持股比例自動分配" />
              按持股比例自動分配
            </label>
          )}
          {meta.supportsAuto && !autoAvailable && (
            <p className="rounded-md border border-semantic-error px-3 py-2 text-sm text-semantic-error">
              {meta.title.replace('本公司', '')}持股皆為 0 股，無法按持股比例自動分配。請先到公司資料補填持股。
            </p>
          )}

          {/* 自動分配：輸入總額（董事可切百分比），各人金額由系統依持股算出；其餘群組逐人輸入 */}
          {(isAuto && (groupKey === 'directors' || groupKey === 'shareholders')) && (
            <div className="flex flex-wrap items-center gap-3">
              {groupKey === 'directors' && <SegmentedControl options={UNIT_OPTIONS} value={unit} onChange={handleUnitChange} size="sm" fit />}
              {unit === 'percent' ? (
                <PercentInput key="total-pct" value={draft.total} onChange={v => patch({ total: v })} />
              ) : (
                <MoneyInput value={draft.total} onChange={v => patch({ total: v })} widthClassName="w-56" />
              )}
              {unit === 'percent' && <span className="text-sm text-neutral-dark">換算金額：{fmtNt(subtotal)}</span>}
            </div>
          )}
          {!isAuto && groupKey === 'supervisors' && (
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl options={UNIT_OPTIONS} value={unit} onChange={handleUnitChange} size="sm" fit />
            </div>
          )}

          {groupKey === 'employees' && (
            <div className="flex flex-wrap items-center gap-2">
              {company.employees.map(e => {
                const on = draft.picked.includes(e.id);
                return (
                  <button
                    key={e.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePick(e.id)}
                    className={cn(
                      'min-h-10 rounded-md border-[1.5px] px-4 text-sm transition-colors',
                      on ? 'border-brand-blue bg-brand-blue/10 text-neutral-dark' : 'border-neutral-blue-gray/50 bg-white text-neutral-dark hover:bg-surface-off-white',
                    )}
                  >
                    {e.name}
                  </button>
                );
              })}
              <Button size="sm" variant="ghost" onClick={handleAverage} disabled={draft.picked.length === 0}>
                平均分配剩餘額
              </Button>
            </div>
          )}

          <div className="flex flex-col">
            {rows.map(r => (
              <div key={r.personId} className="flex flex-wrap items-center gap-3 border-b border-neutral-blue-gray/30 py-2">
                <span className="w-14 text-[13px] text-neutral-mid">{r.role}</span>
                <span className="min-w-[120px] flex-1 text-[15px] font-semibold text-neutral-dark">{r.name}</span>
                <span className="w-36 text-[13px] text-neutral-mid">{groupKey === 'directors' || groupKey === 'shareholders' ? `${r.note}，持股 ${groupPeople(groupKey, company, draft).find(p => p.id === r.personId)?.sharePercent ?? 0}%` : r.note}</span>
                {isAuto ? (
                  <span className="w-48 text-right font-semibold tabular-nums text-neutral-dark">{fmtNt(r.amount)}</span>
                ) : unit === 'percent' && groupKey === 'supervisors' ? (
                  <div className="flex w-48 items-center justify-end gap-2">
                    <PercentInput value={draft.amounts[r.personId] ?? 0} onChange={v => setPersonAmount(r.personId, v)} />
                  </div>
                ) : (
                  <MoneyInput value={draft.amounts[r.personId] ?? 0} onChange={v => setPersonAmount(r.personId, v)} widthClassName="w-48" />
                )}
                {unit === 'percent' && groupKey === 'supervisors' && <span className="w-full text-right text-xs text-neutral-mid">換算 {fmtNt(r.amount)}</span>}
              </div>
            ))}
            <div className="flex justify-between pt-2 text-sm">
              <span className="text-neutral-mid">小計</span>
              <b className="tabular-nums text-neutral-dark">{fmtNt(subtotal)}</b>
            </div>
          </div>

          {meta.charterNote && <p className="text-[13px] text-neutral-mid">請參閱公司章程所記載之相關規定，不得超過或低於其所記載之金額。</p>}
        </div>
      )}
    </div>
  );
}
