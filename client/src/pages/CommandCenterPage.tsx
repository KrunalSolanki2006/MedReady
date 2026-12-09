import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CheckSquare,
  Clock,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer } from '../components/charts/ChartContainer';
import { CountUpNumber } from '../components/reactbits/CountUpNumber';
import { ScrollReveal } from '../components/reactbits/ScrollReveal';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SkeletonBlock } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import {
  useAuditEvents,
  useDashboardSummary,
  useExpiryAnalysis,
  useFacilities,
  useForecasts,
  useProcurementRecommendations,
  useRedistributionCandidates,
  useTransferProposals,
} from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';

const RISK_BAR_COLORS: Record<string, string> = {
  Critical: '#B91C1C',
  High: '#C2410C',
  Moderate: '#B45309',
  Low: '#0F766E',
  Healthy: '#15803D',
};

export function CommandCenterPage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const facilityId = selectedFacilityId || undefined;
  const navigate = useNavigate();
  const [horizonDays, setHorizonDays] = useState<7 | 14 | 30>(30);

  const summaryQuery = useDashboardSummary(facilityId);
  const facilitiesQuery = useFacilities({ limit: 50 });
  const forecastsQuery = useForecasts({ facilityId });
  const expiryQuery = useExpiryAnalysis({ facilityId });
  const redistQuery = useRedistributionCandidates({ facilityId });
  const procQuery = useProcurementRecommendations({ facilityId });
  const transfersQuery = useTransferProposals({ status: 'pending_approval', limit: 10 });
  const auditQuery = useAuditEvents({ limit: 6, facilityId });

  const isLoading =
    summaryQuery.isLoading || facilitiesQuery.isLoading || forecastsQuery.isLoading;
  const error = summaryQuery.error || facilitiesQuery.error || forecastsQuery.error;

  const handleRefresh = () => {
    void summaryQuery.refetch();
    void facilitiesQuery.refetch();
    void forecastsQuery.refetch();
    void expiryQuery.refetch();
    void redistQuery.refetch();
    void procQuery.refetch();
    void transfersQuery.refetch();
    void auditQuery.refetch();
  };

  if (error) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load command center data'}
        onRetry={handleRefresh}
      />
    );
  }

  const forecasts = forecastsQuery.data ?? [];
  const totalFacilities =
    facilitiesQuery.data?.pagination?.totalItems ?? facilitiesQuery.data?.items.length ?? 0;
  const atRiskInHorizon = forecasts.filter(
    (f) =>
      (f.simulation.riskLevel === 'critical' || f.simulation.riskLevel === 'high') &&
      f.simulation.daysOfCover <= horizonDays
  );
  const expiringBatchesCount = (expiryQuery.data?.lots ?? []).filter(
    (l) => l.daysToExpiry <= horizonDays
  ).length;
  const transferOpportunitiesCount = redistQuery.data?.recommendations.length ?? 0;
  const pendingApprovals =
    transfersQuery.data?.pagination?.totalItems ?? transfersQuery.data?.items.length ?? 0;
  const procurementCount = (procQuery.data ?? []).filter((p) => p.recommendedQuantity > 0).length;

  const riskChartData = [
    { level: 'Critical', count: forecasts.filter((f) => f.simulation.riskLevel === 'critical').length },
    { level: 'High', count: forecasts.filter((f) => f.simulation.riskLevel === 'high').length },
    { level: 'Moderate', count: forecasts.filter((f) => f.simulation.riskLevel === 'moderate').length },
    { level: 'Low', count: forecasts.filter((f) => f.simulation.riskLevel === 'low').length },
    { level: 'Healthy', count: forecasts.filter((f) => f.simulation.riskLevel === 'healthy').length },
  ];

  const facilityStockMap = new Map<string, number>();
  for (const f of forecasts) {
    facilityStockMap.set(
      f.facilityName,
      (facilityStockMap.get(f.facilityName) ?? 0) + f.simulation.currentUsableStock
    );
  }
  const facilityAvailabilityData = Array.from(facilityStockMap.entries()).map(([name, usable]) => ({
    facility: name.split('—')[0]?.trim() ?? name,
    usable: Math.round(usable),
  }));

  const criticalShortages = [...atRiskInHorizon]
    .sort((a, b) => a.simulation.daysOfCover - b.simulation.daysOfCover)
    .slice(0, 5);

  const upcomingExpiries = (expiryQuery.data?.lots ?? [])
    .filter((l) => l.daysToExpiry <= 60)
    .slice(0, 5);

  const kpiCards = [
    {
      label: 'Healthcare Facilities',
      value: totalFacilities,
      sub: 'Network nodes',
      icon: Building2,
      to: '/facilities',
    },
    {
      label: 'At Stockout Risk',
      value: atRiskInHorizon.length,
      sub: `Within ${horizonDays}d horizon`,
      icon: AlertTriangle,
      to: '/stockout-intelligence',
      highlight: atRiskInHorizon.length > 0 ? 'text-risk-critical' : undefined,
    },
    {
      label: 'Expiring Batches',
      value: expiringBatchesCount,
      sub: `Expiring ≤ ${horizonDays}d`,
      icon: Clock,
      to: '/expiry-intelligence',
    },
    {
      label: 'Transfer Opportunities',
      value: transferOpportunitiesCount,
      sub: 'Donor-safe matches',
      icon: ArrowLeftRight,
      to: '/redistribution',
    },
    {
      label: 'Pending Approvals',
      value: pendingApprovals,
      sub: 'Awaiting review',
      icon: CheckSquare,
      to: '/approvals',
    },
    {
      label: 'Procurement Needed',
      value: procurementCount,
      sub: 'Net shortfall items',
      icon: ShoppingCart,
      to: '/procurement',
    },
  ];

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Command Center"
        subtitle="Monitor medicine availability and coordinate supply decisions across your healthcare network."
        meta={
          <span className="text-xs font-mono text-navy-600 px-2.5 py-1.5 bg-surface border border-border rounded-md">
            {new Date().toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        }
        actions={
          <>
            <select
              aria-label="Forecast horizon filter"
              value={horizonDays}
              onChange={(e) => setHorizonDays(Number(e.target.value) as 7 | 14 | 30)}
              className="text-xs border border-border rounded-md px-2.5 py-1.5 bg-surface text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value={7}>Next 7 days</option>
              <option value={14}>Next 14 days</option>
              <option value={30}>Next 30 days</option>
            </select>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-surface text-xs font-medium text-navy-800 hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      />

      {/* 6 Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <SpotlightCard key={card.label} onClick={() => navigate(card.to)} className="p-4">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-navy-600">
                <span className="truncate">{card.label}</span>
                <div className="h-7 w-7 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div className={`mt-2.5 text-2xl font-semibold ${card.highlight ?? 'text-navy-950'}`}>
                {isLoading ? (
                  <SkeletonBlock className="h-7 w-16" />
                ) : (
                  <CountUpNumber value={card.value} />
                )}
              </div>
              <div className="mt-1.5 text-xs text-navy-600 flex items-center justify-between">
                <span className="truncate">{card.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Charts */}
      <ScrollReveal className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartContainer
          title="Stockout Risk Distribution"
          subtitle="Evaluated facility-medicine pairs by simulation risk tier."
          action={
            <Link to="/stockout-intelligence" className="text-xs font-medium text-teal-700 hover:underline">
              Inspect
            </Link>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={riskChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#476180' }} />
              <YAxis tick={{ fontSize: 11, fill: '#476180' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2DFD7',
                  fontSize: '12px',
                  borderRadius: '6px',
                }}
              />
              <Bar dataKey="count" name="Pairs" radius={[3, 3, 0, 0]}>
                {riskChartData.map((entry) => (
                  <Cell key={entry.level} fill={RISK_BAR_COLORS[entry.level] ?? '#0F766E'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer
          title="Inventory Distribution Across Facilities"
          subtitle="Usable, non-expired stock units per facility."
          action={
            <Link to="/facilities" className="text-xs font-medium text-teal-700 hover:underline">
              Network view
            </Link>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={facilityAvailabilityData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <XAxis dataKey="facility" tick={{ fontSize: 11, fill: '#476180' }} />
              <YAxis tick={{ fontSize: 11, fill: '#476180' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2DFD7',
                  fontSize: '12px',
                  borderRadius: '6px',
                }}
              />
              <Bar dataKey="usable" name="Usable Units" fill="#0F766E" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </ScrollReveal>

      {/* Operational Lists */}
      <ScrollReveal className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <SectionHeader
            title="Critical Medicine Alerts"
            subtitle={`Shortages predicted within ${horizonDays} days`}
            action={
              <Link to="/stockout-intelligence" className="text-xs font-medium text-teal-700 hover:underline">
                All predictions
              </Link>
            }
          />
          {criticalShortages.length === 0 ? (
            <p className="text-xs text-navy-600 py-4">No shortages within the selected horizon.</p>
          ) : (
            <div className="divide-y divide-border">
              {criticalShortages.map((item) => (
                <div
                  key={`${item.facilityId}-${item.medicineId}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-navy-950 truncate">{item.medicineName}</div>
                    <div className="text-navy-600 truncate">
                      {item.facilityName} · {item.simulation.currentUsableStock} usable ·{' '}
                      {item.simulation.daysOfCover}d cover
                    </div>
                  </div>
                  <StatusBadge
                    label={item.simulation.riskLevel}
                    tone={riskToTone(item.simulation.riskLevel)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <SectionHeader
            title="Top Redistribution Opportunities"
            subtitle="Donor-safe surplus transfers"
            action={
              <Link to="/redistribution" className="text-xs font-medium text-teal-700 hover:underline">
                Open workspace
              </Link>
            }
          />
          {(redistQuery.data?.recommendations ?? []).length === 0 ? (
            <p className="text-xs text-navy-600 py-4">No eligible transfers currently matched.</p>
          ) : (
            <div className="divide-y divide-border">
              {redistQuery.data?.recommendations.slice(0, 4).map((rec, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-navy-950 truncate">{rec.medicineName}</div>
                    <div className="text-navy-600 truncate">
                      {rec.donorFacilityName} → {rec.recipientFacilityName} ·{' '}
                      {rec.recommendedQuantity}u ({rec.estimatedTransitMinutes}m)
                    </div>
                  </div>
                  <StatusBadge label={`Score ${rec.recommendationScore}`} tone="teal" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <SectionHeader
            title="Upcoming Expiry"
            subtitle="Batches approaching expiration"
            action={
              <Link to="/expiry-intelligence" className="text-xs font-medium text-teal-700 hover:underline">
                Expiry workspace
              </Link>
            }
          />
          {upcomingExpiries.length === 0 ? (
            <p className="text-xs text-navy-600 py-4">No batches expiring within 60 days.</p>
          ) : (
            <div className="divide-y divide-border">
              {upcomingExpiries.map((lot) => (
                <div key={lot.lotId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-navy-950 truncate">
                      {lot.medicineName} ({lot.batchNumber})
                    </div>
                    <div className="text-navy-600 truncate">
                      {lot.facilityName} · {lot.daysToExpiry <= 0 ? 'Expired' : `${lot.daysToExpiry}d left`} ·{' '}
                      ${lot.estimatedValueAtRiskUsd.toFixed(2)} at risk
                    </div>
                  </div>
                  <StatusBadge label={lot.riskLevel} tone={riskToTone(lot.riskLevel)} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <SectionHeader
            title="Recent Operational Activities"
            subtitle="Latest audited supply-chain events"
            action={
              <Link to="/audit-logs" className="text-xs font-medium text-teal-700 hover:underline">
                Audit logs
              </Link>
            }
          />
          {(auditQuery.data?.items ?? []).length === 0 ? (
            <p className="text-xs text-navy-600 py-4">No audit events recorded yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {auditQuery.data?.items.map((ev) => (
                <div key={ev._id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono text-navy-900 truncate">{ev.action}</div>
                    <div className="text-navy-600">
                      {ev.resourceType} · {new Date(ev.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <StatusBadge
                    label={ev.outcome}
                    tone={ev.outcome === 'success' ? 'healthy' : 'critical'}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
