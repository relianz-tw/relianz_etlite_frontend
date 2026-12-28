'use client';

import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Copy, ExternalLink, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import type { CompanyInfo, Signature } from '../types';

export const signPath = (directorId: string) => `/withholding/earnings-distribution/sign/${directorId}`;

interface SignerPanelProps {
  company: CompanyInfo;
  signatures: Record<string, Signature>;
  /** 簽名曾因內容修改而作廢 */
  voided: boolean;
}

/** 每位董事一條免登入簽署連結（作法同勞報單）：複製連結、簡訊通知、查看簽署狀態 */
export default function SignerPanel({ company, signatures, voided }: SignerPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const signedCount = company.directors.filter(d => signatures[d.id]).length;

  const handleCopy = async (id: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${signPath(id)}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-neutral-blue-gray/30 bg-white p-5">
      {company.directors.map(d => {
        const signed = Boolean(signatures[d.id]);
        return (
          <div key={d.id} className="flex flex-wrap items-center gap-3 py-1">
            <span className="w-24 text-[15px] font-semibold text-neutral-dark">{d.name}</span>
            <Badge tone={signed ? 'success' : 'neutral'}>{signed ? '已簽署' : '待簽署'}</Badge>
            <span className="flex-1" />
            <Button size="sm" variant="outline" icon={Copy} onClick={() => handleCopy(d.id)}>
              {copiedId === d.id ? '已複製連結' : '複製簽署連結'}
            </Button>
            <Button size="sm" variant="outline" icon={MessageSquare} comingSoon="簡訊通知功能尚未開放">
              簡訊通知
            </Button>
            <a
              href={signPath(d.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-brand-blue hover:underline nav:min-h-0"
            >
              <ExternalLink size={14} />
              開啟簽署頁
            </a>
          </div>
        );
      })}
      {voided && <p className="text-[13px] text-semantic-error">分配內容修改過，先前的簽名已作廢，需重新簽署。</p>}
      <p className="text-[13px] text-neutral-mid">
        已簽署 {signedCount} / {company.directors.length} 位。連結免登入、沒有效期限，簽署後不開放重簽。若回上一步修改分配內容，已簽的名會全部作廢，需重新簽署。
      </p>
    </div>
  );
}
