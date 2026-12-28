import { fmtNt, type Totals } from '../calc';
import type { CompanyInfo, DetailRow, DistributionMode, Person, Signature } from '../types';
import { UNDISTRIBUTED_TAX_RATE } from '../calc';

interface MinutesDocumentProps {
  company: CompanyInfo;
  mode: DistributionMode;
  details: DetailRow[];
  totals: Totals;
  signatures: Record<string, Signature>;
  /** 簽署頁用：指定哪位董事正在簽（簽名處留白，其餘顯示已簽或待簽） */
  signingDirector?: Person;
  /** 簽署頁用：簽名板節點，放在該董事簽名處 */
  signingSlot?: React.ReactNode;
}

/** 盈餘分配議事錄（A4 直式）。分配與保留都要，內容由分配結果自動帶入；
 *  董事簽名處顯示手寫簽名圖，未簽者留空線 */
export default function MinutesDocument({ company, mode, details, totals, signatures, signingDirector, signingSlot }: MinutesDocumentProps) {
  const retain = mode === 'retain';
  return (
    <div className="mx-auto w-full max-w-[794px] bg-white p-6 text-[13px] leading-[1.9] text-neutral-dark nav:min-h-[1040px] nav:p-[72px] nav:text-[15px]">
      <div className="text-center font-notoSerif text-lg font-semibold leading-snug nav:text-[22px]">
        {company.name}
        <br />
        {company.earningsYearRoc} 年度盈餘分配議事錄
      </div>

      <div className="mt-6">
        時間：民國 ___ 年 ___ 月 ___ 日
        <br />
        地點：本公司會議室
        <br />
        出席：全體董事　　主席：___________
      </div>

      <div className="mt-4">
        <b>案由：</b>
        {company.earningsYearRoc} 年度盈餘分配案。
        <br />
        <b>說明：</b>本公司 {company.earningsYearRoc} 年度稅後盈餘為 {fmtNt(company.earnings)}，依法提列法定盈餘公積 {fmtNt(totals.reserve)}，可分配盈餘{' '}
        {fmtNt(totals.distributable)}。
      </div>

      <div className="mt-4">
        <b>決議：</b>
        {retain ? (
          <>
            本年度盈餘不予分配，可分配盈餘 {fmtNt(totals.distributable)} 全數保留。全體董事已瞭解依《所得稅法》第 66 條之 9，未分配盈餘將加徵{' '}
            {UNDISTRIBUTED_TAX_RATE * 100}% 未分配盈餘營利事業所得稅（試算 {fmtNt(totals.leftoverTax)}）。
          </>
        ) : (
          '分配如下。'
        )}
      </div>

      {!retain && (
        <table className="mt-2 w-full border border-neutral-dark text-left">
          <tbody>
            <tr className="border-b border-neutral-dark">
              <td className="px-3 py-1">法定盈餘公積</td>
              <td className="px-3 py-1 text-right tabular-nums">{fmtNt(totals.reserve)}</td>
            </tr>
            {details.map(d => (
              <tr key={`${d.groupKey}-${d.personId}`} className="border-b border-neutral-dark">
                <td className="px-3 py-1">
                  {d.role}　{d.name}
                </td>
                <td className="px-3 py-1 text-right tabular-nums">{fmtNt(d.amount)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="px-3 py-1">保留盈餘（未分配）</td>
              <td className="px-3 py-1 text-right tabular-nums">{fmtNt(Math.max(totals.remaining, 0))}</td>
            </tr>
          </tbody>
        </table>
      )}

      <div className="mt-12 font-semibold">全體董事簽名：</div>
      <div className="mt-4 flex flex-wrap gap-x-8 gap-y-10">
        {company.directors.map(d => {
          const sig = signatures[d.id];
          const signing = signingDirector?.id === d.id;
          return (
            <div key={d.id} className="w-full nav:w-[200px]">
              <div className="relative flex h-16 items-end border-b border-neutral-dark">
                {signing ? signingSlot : sig && <img src={sig.imageDataUrl} alt={`${d.name}的簽名`} className="max-h-16 object-contain" />}
              </div>
              <div className="mt-1 text-[13px] text-neutral-mid">
                {d.name}
                {sig ? '（已簽署）' : signing ? '（本人，請簽名）' : '（待簽署）'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
