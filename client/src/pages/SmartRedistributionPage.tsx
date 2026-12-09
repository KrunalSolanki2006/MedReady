import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldAlert, Truck } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { SplitText } from '../components/reactbits/SplitText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import {
  useCreateTransferProposal,
  useRedistributionCandidates,
} from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';
import type { RedistributionCandidate } from '../types/api';

export function SmartRedistributionPage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { principal, can } = useAuth();

  const redistQuery = useRedistributionCandidates({ facilityId: selectedFacilityId || undefined });
  const createProposalMutation = useCreateTransferProposal();

  const [selected, setSelected] = useState<RedistributionCandidate | null>(null);
  const [proposedQty, setProposedQty] = useState<number>(0);
  const [confirmMode, setConfirmMode] = useState<'draft' | 'submit' | null>(null);

  const recommendations = redistQuery.data?.recommendations ?? [];
  const rejected = redistQuery.data?.rejectedCandidates ?? [];

  const activeCandidate =
    selected &&
    recommendations.some(
      (r) =>
        r.donorFacilityId === selected.donorFacilityId &&
        r.recipientFacilityId === selected.recipientFacilityId &&
        r.medicineId === selected.medicineId
    )
      ? selected
      : recommendations[0] ?? null;

  useEffect(() => {
    if (activeCandidate) {
      setProposedQty(activeCandidate.recommendedQuantity);
    }
  }, [activeCandidate]);

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view Smart Redistribution"
        description="Cross-facility surplus matching, donor safety-reserve verification, and transfer proposals require an authenticated session."
      />
    );
  }

  if (redistQuery.isLoading) return <TableSkeleton rows={5} cols={6} />;
  if (redistQuery.error) {
    return (
      <ErrorState
        message={
          redistQuery.error instanceof Error
            ? redistQuery.error.message
            : 'Failed to load redistribution candidates'
        }
        onRetry={() => void redistQuery.refetch()}
      />
    );
  }

  const handleConfirmCreate = async () => {
    if (!activeCandidate || !confirmMode) return;
    const boundedQty = Math.max(1, Math.min(proposedQty, activeCandidate.recommendedQuantity));

    // Proportionally slice allocatedLots up to boundedQty
    let remaining = boundedQty;
    const slicedLots = [];
    for (const lot of activeCandidate.allocatedLots) {
      if (remaining <= 0) break;
      const take = Math.min(lot.quantity, remaining);
      slicedLots.push({ ...lot, quantity: take });
      remaining -= take;
    }

    await createProposalMutation.mutateAsync({
      medicineId: activeCandidate.medicineId,
      sourceFacilityId: activeCandidate.donorFacilityId,
      destinationFacilityId: activeCandidate.recipientFacilityId,
      proposedQuantity: boundedQty,
      allocatedLots: slicedLots,
      estimatedDistanceKm: activeCandidate.estimatedDistanceKm,
      estimatedTransitMinutes: activeCandidate.estimatedTransitMinutes,
      travelTimeSource: activeCandidate.travelTimeSource,
      donorPostTransferDaysOfCover: activeCandidate.donorPostTransferDaysOfCover,
      recipientPostTransferDaysOfCover: activeCandidate.recipientPostTransferDaysOfCover,
      feasibilityScore: activeCandidate.recommendationScore,
      passedConstraints: activeCandidate.passedConstraints,
      rejectedConstraints: activeCandidate.rejectedConstraints,
      rationale: activeCandidate.explanation,
      submitImmediately: confirmMode === 'submit',
    });

    setConfirmMode(null);
  };

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-navy-950">
          <SplitText text="Smart Redistribution" />
        </h1>
        <p className="mt-1 text-sm text-navy-600">
          Donor-safe, FEFO-compliant inter-facility transfer matching with transit feasibility and shared allocation tracking.
        </p>
      </div>

      {recommendations.length === 0 ? (
        <EmptyState
          title="No safe redistribution matches currently available"
          description="Either no facilities have critical/high shortages or candidate donors failed safety-reserve, storage, or shelf-life constraints."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Candidate List */}
          <div className="xl:col-span-5 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-navy-700">
              Prioritised Matches ({recommendations.length})
            </div>
            <div className="space-y-2.5">
              {recommendations.map((rec) => {
                const isSelected =
                  activeCandidate?.donorFacilityId === rec.donorFacilityId &&
                  activeCandidate?.recipientFacilityId === rec.recipientFacilityId &&
                  activeCandidate?.medicineId === rec.medicineId;
                return (
                  <button
                    key={`${rec.donorFacilityId}-${rec.recipientFacilityId}-${rec.medicineId}`}
                    type="button"
                    onClick={() => setSelected(rec)}
                    className={`w-full text-left p-4 rounded-md border transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                      isSelected
                        ? 'bg-teal-50/70 border-teal-700/40'
                        : 'bg-surface border-border hover:bg-subtle/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-semibold text-navy-950">{rec.medicineName}</div>
                      <StatusBadge label={`Score ${rec.recommendationScore}`} tone="teal" />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-navy-700">
                      <span className="font-medium truncate">{rec.donorFacilityName}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                      <span className="font-medium truncate">{rec.recipientFacilityName}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-navy-600">
                      <div>
                        Qty: <span className="font-semibold text-navy-950">{rec.recommendedQuantity}</span>
                      </div>
                      <div>
                        Transit: <span className="font-semibold text-navy-950">{rec.estimatedTransitMinutes}m</span>
                      </div>
                      <div>
                        Donor DoC: <span className="font-semibold text-navy-950">{rec.donorPostTransferDaysOfCover}d</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detailed Recommendation & Route Panel */}
          {activeCandidate && (
            <div className="xl:col-span-7 bg-surface border border-border rounded-md p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-navy-950">
                    {activeCandidate.medicineName}
                  </h2>
                  <p className="text-xs text-navy-600 mt-0.5">
                    FEFO Batch Allocation &amp; Donor-Safe Transfer Plan
                  </p>
                </div>
                <StatusBadge
                  label={
                    activeCandidate.travelTimeSource === 'google_routes'
                      ? 'Live Route Estimate'
                      : 'Estimated Travel Time'
                  }
                  tone={activeCandidate.travelTimeSource === 'google_routes' ? 'healthy' : 'neutral'}
                />
              </div>

              {/* Route Visualisation */}
              <div className="bg-canvas border border-border rounded p-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
                <div className="text-center sm:text-left">
                  <div className="text-[11px] text-navy-600">Donor Facility</div>
                  <div className="font-semibold text-navy-950">{activeCandidate.donorFacilityName}</div>
                  <div className="text-risk-healthy font-medium mt-0.5">
                    Post-transfer: {activeCandidate.donorPostTransferDaysOfCover}d cover (
                    {activeCandidate.donorProjectedRemainingStock}u left)
                  </div>
                </div>

                <div className="flex flex-col items-center px-3">
                  <div className="inline-flex items-center gap-1.5 text-teal-700 font-semibold">
                    <Truck className="h-4 w-4" aria-hidden="true" />
                    <span>{activeCandidate.estimatedDistanceKm} km</span>
                  </div>
                  <div className="text-[11px] text-navy-600">
                    ~{activeCandidate.estimatedTransitMinutes} min · Arrives{' '}
                    {new Date(activeCandidate.estimatedArrivalDate).toLocaleDateString()}
                  </div>
                </div>

                <div className="text-center sm:text-right">
                  <div className="text-[11px] text-navy-600">Recipient Facility</div>
                  <div className="font-semibold text-navy-950">
                    {activeCandidate.recipientFacilityName}
                  </div>
                  <div className="text-teal-700 font-medium mt-0.5">
                    Post-transfer: {activeCandidate.recipientPostTransferDaysOfCover}d cover
                  </div>
                </div>
              </div>

              {/* Explanation & Batches */}
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-navy-900">Why This Match Is Suitable</div>
                <p className="text-navy-700">{activeCandidate.explanation}</p>
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {activeCandidate.allocatedLots.map((lot) => (
                    <span
                      key={lot.lotId}
                      className="px-2 py-1 rounded bg-subtle border border-border font-mono text-[11px]"
                    >
                      {lot.batchNumber}: {lot.quantity}u (exp {lot.expiryDate.slice(0, 10)})
                    </span>
                  ))}
                </div>
              </div>

              {/* Constraints */}
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-navy-900">Passed Constraints</div>
                <ul className="space-y-1">
                  {activeCandidate.passedConstraints.map((c) => (
                    <li key={c} className="flex items-start gap-1.5 text-navy-700">
                      <CheckCircle2 className="h-3.5 w-3.5 text-risk-healthy shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Authorised Proposal Creation */}
              {can('transfer:propose') && (
                <div className="pt-4 border-t border-border flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <label
                      htmlFor="proposed-transfer-qty"
                      className="block text-xs font-medium text-navy-800 mb-1"
                    >
                      Proposed Quantity (Max safe: {activeCandidate.recommendedQuantity})
                    </label>
                    <input
                      id="proposed-transfer-qty"
                      type="number"
                      min={1}
                      max={activeCandidate.recommendedQuantity}
                      value={proposedQty}
                      onChange={(e) =>
                        setProposedQty(
                          Math.max(
                            1,
                            Math.min(activeCandidate.recommendedQuantity, Number(e.target.value))
                          )
                        )
                      }
                      className="w-36 px-2.5 py-1.5 text-xs border border-border rounded bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmMode('draft')}
                      className="px-3 py-1.5 rounded border border-border bg-surface text-xs font-medium text-navy-800 hover:bg-subtle"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMode('submit')}
                      className="px-3.5 py-1.5 rounded bg-teal-700 text-white text-xs font-medium hover:bg-teal-600"
                    >
                      Submit for Approval
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rejected Constraints Transparency */}
      {rejected.length > 0 && (
        <div className="bg-surface border border-border rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-risk-high" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-navy-950">
              Rejected Donor Candidates ({rejected.length})
            </h2>
          </div>
          <div className="divide-y divide-border text-xs">
            {rejected.map((rej, idx) => (
              <div key={`${rej.donorFacilityId}-${rej.recipientFacilityId}-${idx}`} className="py-2.5">
                <div className="font-medium text-navy-900">
                  {rej.medicineName}: {rej.donorFacilityName} → {rej.recipientFacilityName}
                </div>
                <ul className="mt-1 list-disc list-inside text-risk-critical">
                  {rej.rejectedConstraints.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmMode)}
        title={
          confirmMode === 'submit'
            ? 'Submit Transfer Proposal for Approval'
            : 'Save Draft Transfer Proposal'
        }
        description={`Create a TransferProposal for ${proposedQty} unit(s) of ${activeCandidate?.medicineName ?? ''} from ${activeCandidate?.donorFacilityName ?? ''} to ${activeCandidate?.recipientFacilityName ?? ''}. Stock quantities are not mutated until approved.`}
        confirmLabel={confirmMode === 'submit' ? 'Submit Proposal' : 'Save Draft'}
        loading={createProposalMutation.isPending}
        onConfirm={() => void handleConfirmCreate()}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  );
}
