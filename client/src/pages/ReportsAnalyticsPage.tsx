import { useOutletContext } from 'react-router-dom';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer } from '../components/charts/ChartContainer';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import {
  useExpiryAnalysis,
  useForecasts,
  useProcurementRecommendations,
  useRedistributionCandidates,
} from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';

export function ReportsAnalyticsPage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const facilityId = selectedFacilityId || undefined;

  const forecastsQuery = useForecasts({ facilityId });
  const expiryQuery = useExpiryAnalysis({ facilityId });
  const redistQuery = useRedistributionCandidates({ facilityId });
  const procQuery = useProcurementRecommendations({ facilityId });

  if (forecastsQuery.isLoading || expiryQuery.isLoading) {
    return <TableSkeleton rows={5} cols={4} />;
  }
  if (forecastsQuery.error) {
    return (
      <ErrorState
        message={
          forecastsQuery.error instanceof Error
            ? forecastsQuery.error.message
            : 'Failed to load analytics'
        }
      />
    );
  }

  const forecasts = forecastsQuery.data ?? [];
  const expirySummary = expiryQuery.data?.summary;
  const recommendations = redistQuery.data?.recommendations ?? [];
  const procurements = procQuery.data ?? [];

  const expiryByHorizonData = expirySummary
    ? [
        { horizon: 'Expired', qty: expirySummary.alreadyExpiredQuantity },
        { horizon: '≤ 7d', qty: expirySummary.expiringWithin7DaysQuantity },
        { horizon: '≤ 30d', qty: expirySummary.expiringWithin30DaysQuantity },
        { horizon: '≤ 60d', qty: expirySummary.expiringWithin60DaysQuantity },
        { horizon: '≤ 90d', qty: expirySummary.expiringWithin90DaysQuantity },
      ]
    : [];

  const offsetComparisonData = procurements.slice(0, 8).map((p) => ({
    medicine: p.medicineName.split('(')[0]?.trim() ?? p.medicineName,
    beforeTransfer: p.recommendedQuantityBeforeRedistribution,
    afterTransfer: p.recommendedQuantity,
  }));

  const totalShortageAvoided = recommendations.reduce(
    (sum, r) => sum + r.recipientShortageReduction,
    0
  );
  const totalProcurementSpend = procurements.reduce((sum, p) => sum + p.estimatedCostUsd, 0);

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Network-wide supply efficiency, expiry exposure, and redistribution cost-avoidance metrics."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-lg p-4 shadow-sm">
          <div className="text-xs text-navy-600">Evaluated Pairs</div>
          <div className="mt-1 text-2xl font-semibold text-navy-950">{forecasts.length}</div>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 shadow-sm">
          <div className="text-xs text-navy-600">Shortage Units Avoidable</div>
          <div className="mt-1 text-2xl font-semibold text-teal-700">{totalShortageAvoided}</div>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 shadow-sm">
          <div className="text-xs text-navy-600">Expiry Value at Risk</div>
          <div className="mt-1 text-2xl font-semibold text-risk-high">
            ${(expirySummary?.totalValueAtRiskUsd ?? 0).toFixed(2)}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 shadow-sm">
          <div className="text-xs text-navy-600">Est. Net Procurement</div>
          <div className="mt-1 text-2xl font-semibold text-navy-950">
            ${totalProcurementSpend.toFixed(2)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartContainer
          title="Expiry Exposure by Horizon"
          subtitle="Usable units falling within each shelf-life window."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={expiryByHorizonData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <XAxis dataKey="horizon" tick={{ fontSize: 11, fill: '#476180' }} />
              <YAxis tick={{ fontSize: 11, fill: '#476180' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2DFD7',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="qty" name="Units" fill="#B45309" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer
          title="Procurement Offset by Redistribution"
          subtitle="Recommended purchase quantity before vs after intra-network transfers."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={offsetComparisonData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <XAxis dataKey="medicine" tick={{ fontSize: 10, fill: '#476180' }} />
              <YAxis tick={{ fontSize: 11, fill: '#476180' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2DFD7',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="beforeTransfer" name="Before Transfer" fill="#94A3B8" radius={[3, 3, 0, 0]} />
              <Bar dataKey="afterTransfer" name="Net After Transfer" fill="#0F766E" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>
    </div>
  );
}
