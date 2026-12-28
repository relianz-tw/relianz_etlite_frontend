import SignView from '@/features/withholding/earnings-distribution/SignView';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '簽署盈餘分配議事錄 | EasyTax Lite',
};

export default function EarningsDistributionSignPage({ params }: { params: { directorId: string } }) {
  return <SignView directorId={params.directorId} />;
}
