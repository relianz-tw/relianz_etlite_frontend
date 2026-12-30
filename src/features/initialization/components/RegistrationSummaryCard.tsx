'use client';

import { CircleCheck, FileText, Loader2, TriangleAlert } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import { useFormMetadata } from '../hooks/useFormMetadata';
import { missingRequiredKeys, summaryGroupsFor, type DocRowSection, type IdentifiableDocSpec } from '../reports';
import { isLimitedCompany } from '../reports/registrationDocs';
import { syncDocValues } from '../hooks/useRegistrationIdentify';
import { useInitialization } from '../state/InitializationContext';
import { ReportFieldRow } from './ReportFieldRow';
import { RowCards } from './ReportTable';
import { PaperStoreProvider } from './paper/PaperStore';
import { useInitPaperStore } from './paper/useInitPaperStore';

/**
 * 登記文件（登記事項表、商業登記抄本、統一發票購票證）的辨識結果摘要。
 * 這幾張表最多近百個欄位、開帳只用得到十幾個，所以不畫完整紙本頁、也不給對照面板；
 * 要顯示哪些欄位由該文件的 IdentifiableDocSpec 決定，欄位標籤與型別一律取自 metadata。
 * 欄位一律顯示，上傳辨識前也能手填。
 */
export function RegistrationSummaryCard({ spec, uploaded }: { spec: IdentifiableDocSpec; uploaded: boolean }) {
  const { state, dispatch } = useInitialization();
  const { page, loading, error, retry } = useFormMetadata(spec.formNo, spec.formYear);
  const report = state.reports[spec.formCode];

  if (loading) {
    return (
      <SectionCard>
        <span className='flex items-center gap-2 text-sm text-neutral-mid'>
          <Loader2 size={16} className='shrink-0 animate-spin text-brand-blue' />
          載入欄位資訊…
        </span>
      </SectionCard>
    );
  }

  // metadata 拿不到就畫不出欄位名稱（版面一律依後端，前端不寫死）；資料本身已經帶進後面的頁面了
  if (error || !page) {
    return (
      <SectionCard>
        <p className='flex items-start gap-1.5 text-sm text-semantic-error'>
          <TriangleAlert size={16} className='mt-0.5 shrink-0' />
          <span>
            欄位資訊載入失敗，暫時無法顯示欄位。
            <button type='button' onClick={retry} className='ml-1 font-medium text-brand-blue underline-offset-2 hover:underline'>
              重試
            </button>
          </span>
        </p>
      </SectionCard>
    );
  }

  const fields = report?.fields ?? {};
  const groups = summaryGroupsFor(spec, isLimitedCompany(state.payment.companyName, state.orgType))
    .map(group => ({
      title: group.title,
      fields: group.keys
        .map(key => page.fieldMap[key])
        .filter(Boolean)
        .map(field => ({ ...field, label: spec.labels?.[field.key] ?? field.label })),
    }))
    .filter(group => group.fields.length > 0);

  const rowSection = spec.rowSection;
  const rowColumns = rowSection ? rowSection.columnKeys.map(key => page.fieldMap[key]).filter(Boolean) : [];
  const hasRows = (report?.rows.length ?? 0) > 0 && rowColumns.length > 0;
  const appliedCount =
    groups.reduce((sum, group) => sum + group.fields.filter(field => (fields[field.key]?.value ?? '') !== '').length, 0) + (report?.rows.length ?? 0);
  const missing = new Set(missingRequiredKeys(spec, state.reports));

  const handleChange = (key: string, value: string | number) => {
    dispatch({ type: 'SET_REPORT_FIELD', payload: { reportId: spec.formCode, key, value } });
    // 手動修改要跟著帶到封面與公司資料
    syncDocValues(spec, { [key]: value }, [], state, dispatch);
  };

  return (
    <SectionCard>
      <span className='flex items-center gap-2 text-sm font-bold text-neutral-dark'>
        {uploaded ? <CircleCheck size={18} className='shrink-0 text-semantic-success' /> : <FileText size={18} className='shrink-0 text-neutral-mid' />}
        {uploaded ? `目前帶入 ${appliedCount} 項資料` : '請填寫欄位，或上傳文件自動帶入'}
      </span>

      {groups.map(group => (
        <div key={group.title} className='flex flex-col gap-3'>
          <span className='text-xs font-medium text-neutral-mid'>{group.title}</span>
          <div className='grid grid-cols-1 gap-4 nav:grid-cols-2 nav:gap-x-6'>
            {group.fields.map(field => (
              <ReportFieldRow
                key={field.key}
                field={field}
                data={fields[field.key] ?? { value: '', aiFilled: false }}
                // 公司聯絡電話等是各份文件共用的欄位，改這裡會一併更新封面與其餘報表（見 setReportFieldSynced）
                onChange={value => handleChange(field.key, value)}
                required={spec.requiredKeys.includes(field.key)}
                error={uploaded && missing.has(field.key) ? '此欄位為必填' : undefined}
              />
            ))}
          </div>
        </div>
      ))}

      {hasRows && rowSection && <DocRowList formCode={spec.formCode} section={rowSection} columns={rowColumns} page={page} />}

      <div className='flex flex-col gap-0.5 text-xs text-neutral-mid'>
        <span>{spec.summaryNote}</span>
        {hasRows && rowSection?.note && <span>{rowSection.note}</span>}
      </div>
    </SectionCard>
  );
}

/** 明細列沿用可重複列的卡片式明細；這幾張表的 metadata 沒有 tables[]，欄位由 spec 自己挑 */
function DocRowList({
  formCode,
  section,
  columns,
  page,
}: {
  formCode: string;
  section: DocRowSection;
  columns: Parameters<typeof RowCards>[0]['columns'];
  page: NonNullable<ReturnType<typeof useFormMetadata>['page']>;
}) {
  const store = useInitPaperStore(formCode, page);
  if (!store) return null;
  return (
    <div className='flex flex-col gap-3'>
      <span className='text-xs font-medium text-neutral-mid'>{section.title}</span>
      <PaperStoreProvider value={store}>
        <RowCards columns={columns} addLabel={section.addLabel} />
      </PaperStoreProvider>
    </div>
  );
}
