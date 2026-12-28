'use client';

import Button from '@/components/ui/Button';
import { FileDown, Printer } from 'lucide-react';
import type { Totals } from '../calc';
import MinutesDocument from '../components/MinutesDocument';
import SignerPanel from '../components/SignerPanel';
import type { CompanyInfo, DetailRow, DistributionRecord } from '../types';

interface MinutesStepProps {
  company: CompanyInfo;
  record: DistributionRecord;
  details: DetailRow[];
  totals: Totals;
}

export default function MinutesStep({ company, record, details, totals }: MinutesStepProps) {
  if (!record.mode) return null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-mid">內容依上一步輸入自動帶入（A4 直式）。請將簽署連結傳給每位董事，由董事在線上手寫簽名，全體簽完才能進入下一步。</p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" icon={FileDown} comingSoon="議事錄下載功能尚未開放">
            下載 PDF
          </Button>
          <Button size="sm" variant="outline" icon={Printer} comingSoon="議事錄列印功能尚未開放">
            列印
          </Button>
        </div>
      </div>
      <SignerPanel company={company} signatures={record.signatures} voided={record.signaturesVoided} />
      <div className="overflow-x-auto rounded-lg bg-surface-cream p-4 nav:p-8">
        <MinutesDocument company={company} mode={record.mode} details={details} totals={totals} signatures={record.signatures} />
      </div>
    </div>
  );
}
