'use client';

import Button from '@/components/ui/Button';
import { CircleCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildDetails, computeTotals } from './calc';
import MinutesDocument from './components/MinutesDocument';
import SignaturePad, { type SignaturePadHandle } from './components/SignaturePad';
import { useEarningsDistribution } from './mockStore';

/** 董事簽署頁（免登入，作法同勞報單簽署）：完整呈現議事錄，簽名框在文件裡該董事的簽名欄。
 *  確認簽署後不開放重簽；公司修改分配內容時舊簽名作廢，同一連結可重新簽署 */
export default function SignView({ directorId }: { directorId: string }) {
  const { company, record, ready, sign } = useEarningsDistribution();
  const padRef = useRef<SignaturePadHandle>(null);
  const [padEmpty, setPadEmpty] = useState(true);
  const [justSigned, setJustSigned] = useState(false);

  if (!ready) return <div className="min-h-screen bg-surface-off-white" />;

  const director = company.directors.find(d => d.id === directorId);
  if (!director || !record.mode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-off-white p-4">
        <div className="rounded-lg border border-neutral-blue-gray/30 bg-white px-6 py-10 text-center text-sm text-neutral-dark">找不到這份議事錄，請向公司確認簽署連結。</div>
      </div>
    );
  }

  const details = buildDetails(company, record);
  const totals = computeTotals(company, details);
  const mySignature = record.signatures[director.id];
  const signedCount = company.directors.filter(d => record.signatures[d.id]).length;

  const handleConfirm = () => {
    if (!padRef.current || padRef.current.isEmpty()) return;
    sign(director.id, { signedAt: new Date().toISOString(), imageDataUrl: padRef.current.toDataUrl() });
    setJustSigned(true);
  };

  if (justSigned) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-off-white p-4">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-3 rounded-lg border border-neutral-blue-gray/30 bg-white px-6 py-12 text-center">
          <CircleCheck size={48} className="text-semantic-success" />
          <div className="font-notoSerif text-[22px] font-semibold text-neutral-dark">簽署完成</div>
          <p className="text-sm text-neutral-dark">您已完成 {company.earningsYearRoc} 年度盈餘分配議事錄的簽署，可以關閉此頁面。</p>
          <p className="text-[13px] text-neutral-mid">
            目前已簽署 {signedCount} / {company.directors.length} 位董事
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-off-white">
      <div className="mx-auto flex max-w-[860px] flex-col gap-4 px-4 pb-10 pt-6">
        <p className="text-[15px] leading-relaxed text-neutral-dark">
          {director.name} 您好，{company.name} 邀請您簽署下方議事錄。請閱讀完整內容後，在文件末端簽名。
        </p>

        {record.signaturesVoided && !mySignature && (
          <p className="rounded-md border border-semantic-error bg-white px-4 py-3 text-sm text-semantic-error">議事錄內容已更新，您先前的簽名已作廢，請重新確認內容並簽署。</p>
        )}
        {mySignature && (
          <p className="rounded-md bg-semantic-success-muted/40 px-4 py-3 text-sm text-semantic-success">
            您已於 {new Date(mySignature.signedAt).toLocaleString('zh-TW', { hour12: false })} 簽署此文件，無法重簽。
          </p>
        )}

        <div className="overflow-x-auto rounded-lg border border-neutral-blue-gray/30 bg-white">
          <MinutesDocument
            company={company}
            mode={record.mode}
            details={details}
            totals={totals}
            signatures={record.signatures}
            signingDirector={mySignature ? undefined : director}
            signingSlot={mySignature ? undefined : <SignaturePad ref={padRef} heightClassName="h-36" onChange={setPadEmpty} />}
          />
        </div>

        {!mySignature && (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-neutral-mid">確認簽署後無法重簽，請確認簽名無誤再送出。</p>
            <Button size="lg" onClick={handleConfirm} disabled={padEmpty}>
              確認簽署
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
