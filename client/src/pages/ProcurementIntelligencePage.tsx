import { ShoppingCart } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { SplitText } from '../components/reactbits/SplitText';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import {
  useGenerateProcurementProposals,
  useProcurementRecommendations,
} from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';

export function ProcurementIntelligencePage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { principal, can } = useAuth();

  const procQuery = useProcurementRecommendations({
    facilityId: selectedFacilityId || undefined,
  });
  const generateMutation = useGenerateProcurementProposals();

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view Procurement Intelligence"
        description="Net-shortfall purchase planning and supplier lead-time calculations require an authenticated session."
      />
    );
  }

  if (procQuery.isLoading) return <TableSkeleton rows={5} cols={7} />;
  if (procQuery.error) {
    return (
      <ErrorState
        message={
          procQuery.error instanceof Error
            ? procQuery.error.message
            : 'Failed to load procurement recommendations'
        }
        onRetry={() => void procQuery.refetch()}
      />
    );
  }

  const items = procQuery.data ?? [];

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-950">
            <SplitText text="Procurement Intelligence" />
          </h1>
          <p className="mt-1 text-sm text-navy-600">
            Post-redistribution net shortfall planning accounting for lead times, MOQ, pack sizes, and inbound POs.
          </p>
        </div>

        {can('procurement:propose') && items.some((i) => i.recommendedQuantity > 0) && (
          <button
            type="button"
            disabled={generateMutation.isPending}
            onClick={() =>
              generateMutation.mutate({ facilityId: selectedFacilityId || undefined })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-teal-700 text-white text-xs font-medium hover:bg-teal-600 disabled:opacity-50"
          >
            <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
            {generateMutation.isPending ? 'Generating…' : 'Create Procurement Proposals'}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No procurement required"
          description="Current usable stock, inbound shipments, and feasible redistributions meet target stock across all facilities."
        />
      ) : (
        <div className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle/60 border-b border-border text-navy-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine &amp; Facility</th>
                  <th className="px-4 py-3 font-semibold">Current / Target</th>
                  <th className="px-4 py-3 font-semibold">At Lead Time</th>
                  <th className="px-4 py-3 font-semibold">Order Qty</th>
                  <th className="px-4 py-3 font-semibold">Order By</th>
                  <th className="px-4 py-3 font-semibold">Redistribution Impact</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr key={`${item.facilityId}-${item.medicineId}`} className="hover:bg-subtle/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-950">{item.medicineName}</div>
                      <div className="text-[11px] text-navy-600">{item.facilityName}</div>
                    </td>
                    <td className="px-4 py-3">
                      {item.currentUsableStock} / <span className="font-semibold">{item.targetStock}</span>
                    </td>
                    <td className="px-4 py-3">
                      {item.projectedStockAtLeadTime} ({item.supplierLeadTimeDays}d lead)
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-navy-950">{item.recommendedQuantity}</span>
                      {item.estimatedCostUsd > 0 && (
                        <div className="text-[11px] text-navy-600">
                          ${item.estimatedCostUsd.toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">{item.suggestedOrderDate.slice(0, 10)}</td>
                    <td className="px-4 py-3 max-w-xs">
                      {item.resolvedByRedistribution ? (
                        <StatusBadge label="Resolved by Redistribution" tone="healthy" />
                      ) : item.recommendedQuantityBeforeRedistribution > item.recommendedQuantity ? (
                        <StatusBadge
                          label={`Reduced from ${item.recommendedQuantityBeforeRedistribution}`}
                          tone="teal"
                        />
                      ) : (
                        <span className="text-navy-600">No donor offset</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={item.urgency} tone={riskToTone(item.urgency)} />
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
