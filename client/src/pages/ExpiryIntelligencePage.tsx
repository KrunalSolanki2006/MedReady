import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { SplitText } from '../components/reactbits/SplitText';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import { useExpiryAnalysis } from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';

export function ExpiryIntelligencePage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { principal } = useAuth();
  const [bucketFilter, setBucketFilter] = useState('');

  const expiryQuery = useExpiryAnalysis({ facilityId: selectedFacilityId || undefined });

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view Expiry Intelligence"
        description="Batch-level expiry projections and waste-prevention insights require an authenticated session."
      />
    );
  }

  if (expiryQuery.isLoading) return <TableSkeleton rows={6} cols={6} />;
  if (expiryQuery.error) {
    return (
      <ErrorState
        message={
          expiryQuery.error instanceof Error
            ? expiryQuery.error.message
            : 'Failed to load expiry analysis'
        }
        onRetry={() => void expiryQuery.refetch()}
      />
    );
  }

  const summary = expiryQuery.data?.summary;
  const lots = (expiryQuery.data?.lots ?? []).filter((l) =>
    !bucketFilter ? true : l.bucket === bucketFilter
  );

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-950">
            <SplitText text="Expiry Intelligence" />
          </h1>
          <p className="mt-1 text-sm text-navy-600">
            FEFO batch-level shelf-life projection identifying stock likely to expire before local consumption.
          </p>
        </div>

        <select
          value={bucketFilter}
          onChange={(e) => setBucketFilter(e.target.value)}
          aria-label="Filter by expiry horizon"
          className="text-xs border border-border rounded px-2.5 py-1.5 bg-surface focus:outline-none focus:ring-2 focus:ring-teal-700"
        >
          <option value="">All Expiry Horizons</option>
          <option value="expired">Already Expired</option>
          <option value="within_7_days">Within 7 Days</option>
          <option value="within_30_days">Within 30 Days</option>
          <option value="within_60_days">Within 60 Days</option>
          <option value="within_90_days">Within 90 Days</option>
        </select>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="bg-surface border border-border rounded-md p-4">
            <div className="text-xs text-navy-600">Already Expired</div>
            <div className="mt-1 text-xl font-semibold text-risk-critical">
              {summary.alreadyExpiredQuantity}
            </div>
          </div>
          <div className="bg-surface border border-border rounded-md p-4">
            <div className="text-xs text-navy-600">Expiring ≤ 7 Days</div>
            <div className="mt-1 text-xl font-semibold text-risk-high">
              {summary.expiringWithin7DaysQuantity}
            </div>
          </div>
          <div className="bg-surface border border-border rounded-md p-4">
            <div className="text-xs text-navy-600">Expiring ≤ 30 Days</div>
            <div className="mt-1 text-xl font-semibold text-risk-moderate">
              {summary.expiringWithin30DaysQuantity}
            </div>
          </div>
          <div className="bg-surface border border-border rounded-md p-4">
            <div className="text-xs text-navy-600">Expiring ≤ 60 Days</div>
            <div className="mt-1 text-xl font-semibold text-navy-950">
              {summary.expiringWithin60DaysQuantity}
            </div>
          </div>
          <div className="bg-surface border border-border rounded-md p-4">
            <div className="text-xs text-navy-600">Est. Value at Risk</div>
            <div className="mt-1 text-xl font-semibold text-navy-950">
              ${summary.totalValueAtRiskUsd.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {lots.length === 0 ? (
        <EmptyState
          title="No batches in this expiry horizon"
          description="Adjust the horizon filter to inspect other inventory lots."
        />
      ) : (
        <div className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle/60 border-b border-border text-navy-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine &amp; Batch</th>
                  <th className="px-4 py-3 font-semibold">Facility</th>
                  <th className="px-4 py-3 font-semibold">Usable</th>
                  <th className="px-4 py-3 font-semibold">Days Left</th>
                  <th className="px-4 py-3 font-semibold">Projected Unused</th>
                  <th className="px-4 py-3 font-semibold">Value at Risk</th>
                  <th className="px-4 py-3 font-semibold">Recommended Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lots.map((lot) => (
                  <tr key={lot.lotId} className="hover:bg-subtle/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-950">{lot.medicineName}</div>
                      <div className="font-mono text-[11px] text-navy-600">{lot.batchNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-navy-800">{lot.facilityName}</td>
                    <td className="px-4 py-3 font-semibold">{lot.usableQuantity}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={lot.daysToExpiry <= 0 ? 'Expired' : `${lot.daysToExpiry}d`}
                        tone={riskToTone(lot.riskLevel)}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium">{lot.projectedUnusedBeforeExpiry}</td>
                    <td className="px-4 py-3">${lot.estimatedValueAtRiskUsd.toFixed(2)}</td>
                    <td className="px-4 py-3 space-y-1">
                      <div className="flex flex-wrap gap-1">
                        {lot.recommendedActions.map((act) => (
                          <span
                            key={act}
                            className="px-1.5 py-0.5 rounded bg-subtle border border-border font-mono text-[10px]"
                          >
                            {act}
                          </span>
                        ))}
                      </div>
                      {lot.redistributionEligible && (
                        <Link
                          to="/redistribution"
                          className="inline-block text-[11px] font-medium text-teal-700 hover:underline"
                        >
                          Eligible for redistribution →
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
