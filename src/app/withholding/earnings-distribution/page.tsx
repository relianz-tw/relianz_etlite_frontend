import EarningsDistributionView from '@/features/withholding/earnings-distribution/EarningsDistributionView';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '盈餘分配 | EasyTax Lite',
};

export default function EarningsDistributionPage() {
  return <EarningsDistributionView />;
}
