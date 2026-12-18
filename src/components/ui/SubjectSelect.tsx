"use client";

import {
  filterOfficialSubjects,
  listSubjectUsage,
  type SubjectFilterParams,
  type SubjectUsageScenario,
} from "@/api/subjects";
import type { OfficialSubjectDto, SubjectChildDto } from "@/api/types";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { Check, ChevronDown, Search, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";

export interface SubjectOption {
  /** 官方科目 id（送出 API 時對應 officialAccountingSubjectId）；SubjectNameSelect 純字串情境無此值。
   * 選到子科目時此欄位仍為「父科目」id，子科目另見 companyAccountingSubjectUuid */
  id?: number;
  subjectCode: string;
  name: string;
  /** 公司自訂子科目 uuid；選到子科目時才有值，送出 API 時對應 companyAccountingSubjectUuid（選填） */
  companyAccountingSubjectUuid?: string;
  /** 選到銀行子科目時帶該銀行帳戶 uuid（見 SubjectChildDto.bankAccountUuid） */
  bankAccountUuid?: string;
  /** 是否為固定資產折舊與減損科目，來自 OfficialSubjectDto.isFixedAssetDepreciationImpairment */
  isFixedAssetDepreciationImpairment?: boolean;
}

/** 科目下拉的語境：決定打 /ael/subject/official/list/filter 時帶哪些參數 */
export type SubjectScope = "purchase" | "sales" | "bank" | "general";

const SCOPE_PARAMS: Record<SubjectScope, SubjectFilterParams> = {
  purchase: { calculationType: 0, buyOrSell: 2 }, // 進項費用科目
  sales: { calculationType: 0, buyOrSell: 3 }, // 銷項收入科目
  bank: { calculationType: 0, isBank: 1 }, // 銀行專用科目（股東往來、銀行手續費等）
  general: { calculationType: 0 }, // 不分進銷，僅排除合計型欄位／棄置科目
};

// /ael/subject/usage 的 scenario 為後端必填參數（0進項／1銷項／2銀行提匯），無「不分」選項；
// general 情境（如額外扣款科目）沒有對應語意，退而求其次採用進項（0）
const SCOPE_TO_USAGE_SCENARIO: Record<SubjectScope, SubjectUsageScenario> = {
  purchase: 0,
  sales: 1,
  bank: 2,
  general: 0,
};

interface SubjectSelectProps {
  value: SubjectOption | null;
  onChange: (value: SubjectOption) => void;
  disabled?: boolean;
  placeholder?: string;
  /** 科目語境，預設 general（僅排除合計型／棄置科目，不分進銷項） */
  scope?: SubjectScope;
}

/** 可搜尋的會計科目選擇器：串接官方科目清單與使用者常用科目，常用科目獨立分區並以星號標示 */
export default function SubjectSelect({
  value,
  onChange,
  disabled,
  placeholder = "請選擇科目",
  scope = "general",
}: SubjectSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [official, setOfficial] = useState<OfficialSubjectDto[]>([]);
  const [frequentNames, setFrequentNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  // scope 改變時重新抓取（理論上同一個實例不會換 scope，但保險起見不讓快取旗標跨 scope 誤用）
  useEffect(() => {
    setLoaded(false);
  }, [scope]);

  // 開啟下拉且尚未載入過時才抓取，避免每次開關都重打 API
  useEffect(() => {
    if (!open || loaded) return;
    setLoading(true);
    setError("");
    Promise.all([
      filterOfficialSubjects(SCOPE_PARAMS[scope]),
      listSubjectUsage(SCOPE_TO_USAGE_SCENARIO[scope]),
    ])
      .then(([officialList, usageList]) => {
        setOfficial(officialList);
        setFrequentNames(usageList.map((u) => u.subjectName));
        setLoaded(true);
      })
      .catch((err) => setError(getFriendlyErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [open, loaded, scope]);

  const q = query.trim();
  const matches = (s: OfficialSubjectDto) =>
    !q || s.subjectCode.includes(q) || s.name.includes(q);

  const frequentOptions = useMemo(
    () =>
      frequentNames
        .map((name) => official.find((s) => s.name === name))
        .filter((s): s is OfficialSubjectDto => Boolean(s))
        .filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frequentNames, official, q],
  );
  const allOptions = useMemo(() => official.filter(matches), [official, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDisabled = disabled;
  const triggerLabel = value
    ? value.subjectCode
      ? `${value.subjectCode} ${value.name}`
      : value.name
    : placeholder;

  // value 若無 subjectCode（例如 SubjectNameSelect 只有名稱可比對），退回以名稱比對選中項；
  // value 若帶 companyAccountingSubjectUuid 代表選中的是子科目，母科目列不反白（見 isChildSelected）
  const isSelected = (s: OfficialSubjectDto) =>
    value && !value.companyAccountingSubjectUuid
      ? value.subjectCode
        ? value.subjectCode === s.subjectCode
        : value.name === s.name
      : false;

  const isChildSelected = (child: SubjectChildDto) =>
    !!value && value.companyAccountingSubjectUuid === child.uuid;

  const handleSelect = (s: SubjectOption) => {
    onChange(s);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (isDisabled) return;
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={isDisabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border-[1.5px] border-neutral-blue-gray/50 bg-white px-3 text-sm text-neutral-dark outline-none transition-colors focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 disabled:cursor-not-allowed disabled:bg-surface-cream disabled:text-neutral-mid"
        >
          <span className={`truncate ${!value ? "text-neutral-mid" : ""}`}>
            {triggerLabel}
          </span>
          <ChevronDown
            size={15}
            className={`shrink-0 text-neutral-mid transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[max(var(--radix-popover-trigger-width),280px)] p-0"
      >
        <div className="flex items-center gap-2 border-b border-neutral-blue-gray/30 px-3 py-2">
          <Search size={15} className="shrink-0 text-neutral-mid" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋科目代碼或名稱"
            className="w-full min-w-0 bg-transparent text-base text-neutral-dark outline-none placeholder:text-neutral-mid nav:text-sm"
          />
        </div>
        <div role="listbox" className="max-h-72 overflow-auto py-1">
          {loading && (
            <p className="px-3 py-2 text-sm text-neutral-mid">載入中…</p>
          )}
          {!loading && error && (
            <p className="px-3 py-2 text-sm text-semantic-error">{error}</p>
          )}
          {!loading && !error && (
            <>
              {frequentOptions.length > 0 && (
                <>
                  <p className="px-3 pb-1 pt-2 text-xs font-semibold text-neutral-mid">
                    常用科目
                  </p>
                  {frequentOptions.map((s) => (
                    <SubjectRowGroup
                      key={`freq-${s.subjectCode}`}
                      subject={s}
                      selected={isSelected(s)}
                      isChildSelected={isChildSelected}
                      frequent
                      onSelect={handleSelect}
                    />
                  ))}
                  <div className="my-1 border-t border-neutral-blue-gray/20" />
                  <p className="px-3 pb-1 pt-1 text-xs font-semibold text-neutral-mid">
                    全部科目
                  </p>
                </>
              )}
              {allOptions.length === 0 && (
                <p className="px-3 py-2 text-sm text-neutral-mid">
                  查無符合的科目
                </p>
              )}
              {allOptions.map((s) => (
                <SubjectRowGroup
                  key={s.subjectCode}
                  subject={s}
                  selected={isSelected(s)}
                  isChildSelected={isChildSelected}
                  onSelect={handleSelect}
                />
              ))}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface SubjectNameSelectProps {
  value: string;
  onChange: (name: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** 科目語境，預設 general，見 SubjectSelectProps.scope */
  scope?: SubjectScope;
}

/**
 * SubjectSelect 的字串版本：適用於只需要科目名稱、不追蹤代碼的場景（帳簿篩選條件、表格列內編輯／批次操作），
 * 這些欄位目前的資料模型仍是純字串，改用物件會牽動既有欄位型別與假資料，故在此做名稱字串轉接。
 */
export function SubjectNameSelect({
  value,
  onChange,
  disabled,
  placeholder,
  scope,
}: SubjectNameSelectProps) {
  return (
    <SubjectSelect
      value={value ? { subjectCode: "", name: value } : null}
      onChange={(s) => onChange(s.name)}
      disabled={disabled}
      placeholder={placeholder}
      scope={scope}
    />
  );
}

interface SubjectRowGroupProps {
  subject: OfficialSubjectDto;
  selected: boolean;
  isChildSelected: (child: SubjectChildDto) => boolean;
  frequent?: boolean;
  onSelect: (s: SubjectOption) => void;
}

/** 母科目列 + 子科目列（縮排、副標題樣式，永遠展開）；母科目本身仍可單獨選取，見 DESIGN.md Subject Picker */
function SubjectRowGroup({
  subject,
  selected,
  isChildSelected,
  frequent,
  onSelect,
}: SubjectRowGroupProps) {
  return (
    <>
      <button
        type="button"
        role="option"
        aria-selected={selected}
        onClick={() =>
          onSelect({
            id: subject.id,
            subjectCode: subject.subjectCode,
            name: subject.name,
          })
        }
        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
          selected
            ? "bg-brand-blue/10 font-semibold text-brand-blue"
            : "text-neutral-dark hover:bg-surface-cream"
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {frequent && (
            <Star size={13} className="shrink-0 fill-brand-tan text-brand-tan" />
          )}
          <span className="truncate">
            {subject.subjectCode} {subject.name}
          </span>
        </span>
        {selected && <Check size={14} className="shrink-0" />}
      </button>
      {subject.children?.map((child) => (
        <ChildSubjectRow
          key={child.uuid}
          parent={subject}
          child={child}
          selected={isChildSelected(child)}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

interface ChildSubjectRowProps {
  parent: OfficialSubjectDto;
  child: SubjectChildDto;
  selected: boolean;
  onSelect: (s: SubjectOption) => void;
}

/** 子科目列：縮排＋較淡的副標題樣式，選中時送出父科目 id + 子科目 uuid（companyAccountingSubjectUuid） */
function ChildSubjectRow({ parent, child, selected, onSelect }: ChildSubjectRowProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() =>
        onSelect({
          id: parent.id,
          subjectCode: child.subjectCode,
          name: child.name,
          companyAccountingSubjectUuid: child.uuid,
        })
      }
      className={`flex w-full items-center justify-between gap-2 py-1.5 pl-8 pr-3 text-left text-xs transition-colors ${
        selected
          ? "bg-brand-blue/10 font-semibold text-brand-blue"
          : "text-neutral-mid hover:bg-surface-cream"
      }`}
    >
      <span className="truncate">
        {child.subjectCode} {child.name}
      </span>
      {selected && <Check size={13} className="shrink-0" />}
    </button>
  );
}
