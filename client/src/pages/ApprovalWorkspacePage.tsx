import { useState } from 'react';
import { TransferProposalStatusSchema } from '@medrelay/shared';
import { SplitText } from '../components/reactbits/SplitText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import {
  useProcurementProposals,
  useTransferProposals,
  useTransitionTransfer,
  useUpdateProcurementProposalStatus,
} from '../hooks/useMedRelayQueries';

export function ApprovalWorkspacePage() {
  const { principal, can } = useAuth();
  const [tab, setTab] = useState<'transfers' | 'procurement'>('transfers');
  const [statusFilter, setStatusFilter] = useState('');

  const [pendingAction, setPendingAction] = useState<{
    type: 'transfer' | 'procurement';
    id: string;
    action: string;
    label: string;
  } | null>(null);
  const [reason, setReason] = useState('');

  const transfersQuery = useTransferProposals({
    status: statusFilter || undefined,
    limit: 50,
  });
  const procQuery = useProcurementProposals();

  const transitionTransfer = useTransitionTransfer();
  const updateProc = useUpdateProcurementProposalStatus();

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view Approval Workspace"
        description="Transfer and procurement proposal reviews require an authenticated session."
      />
    );
  }

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'transfer') {
      await transitionTransfer.mutateAsync({
        id: pendingAction.id,
        action: pendingAction.action as 'submit' | 'approve' | 'reject' | 'fulfill' | 'cancel',
        reason: reason.trim() || undefined,
      });
    } else {
      await updateProc.mutateAsync({
        id: pendingAction.id,
        status: pendingAction.action as 'approved' | 'rejected' | 'ordered' | 'fulfilled',
        reason: reason.trim() || undefined,
      });
    }
    setPendingAction(null);
    setReason('');
  };

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-950">
            <SplitText text="Approval Workspace" />
          </h1>
          <p className="mt-1 text-sm text-navy-600">
            Role-gated review, approval, rejection, and fulfillment of redistribution and procurement proposals.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('transfers')}
            className={`px-3 py-1.5 rounded text-xs font-medium border ${
              tab === 'transfers'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-surface text-navy-700 border-border hover:bg-subtle'
            }`}
          >
            Transfer Proposals ({transfersQuery.data?.items.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('procurement')}
            className={`px-3 py-1.5 rounded text-xs font-medium border ${
              tab === 'procurement'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-surface text-navy-700 border-border hover:bg-subtle'
            }`}
          >
            Procurement Proposals ({procQuery.data?.length ?? 0})
          </button>
        </div>
      </div>

      {tab === 'transfers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter transfer proposals by status"
              className="text-xs border border-border rounded px-2.5 py-1.5 bg-surface"
            >
              <option value="">All Workflow States</option>
              {TransferProposalStatusSchema.options.map((st) => (
                <option key={st} value={st}>
                  {st.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          {transfersQuery.isLoading ? (
            <TableSkeleton rows={4} cols={6} />
          ) : transfersQuery.error ? (
            <ErrorState
              message={
                transfersQuery.error instanceof Error
                  ? transfersQuery.error.message
                  : 'Failed to load transfer proposals'
              }
            />
          ) : (transfersQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title="No transfer proposals found"
              description="Generate a TransferProposal from Smart Redistribution to review it here."
            />
          ) : (
            <div className="space-y-3">
              {transfersQuery.data?.items.map((tp) => {
                const med = typeof tp.medicineId === 'object' ? tp.medicineId : null;
                const src = typeof tp.sourceFacilityId === 'object' ? tp.sourceFacilityId : null;
                const dst =
                  typeof tp.destinationFacilityId === 'object' ? tp.destinationFacilityId : null;

                return (
                  <div
                    key={tp._id}
                    className="bg-surface border border-border rounded-md p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-navy-950">
                          {med ? `${med.genericName} ${med.strength}` : String(tp.medicineId)} ·{' '}
                          {tp.proposedQuantity} units
                        </div>
                        <div className="text-navy-600 mt-0.5">
                          {src ? src.name : String(tp.sourceFacilityId)} →{' '}
                          {dst ? dst.name : String(tp.destinationFacilityId)} ·{' '}
                          {tp.estimatedTransitMinutes} min transit
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-navy-600">v{tp.version}</span>
                        <StatusBadge
                          label={tp.status.replace('_', ' ')}
                          tone={
                            tp.status === 'fulfilled' || tp.status === 'approved'
                              ? 'healthy'
                              : tp.status === 'rejected' || tp.status === 'cancelled'
                                ? 'critical'
                                : 'moderate'
                          }
                        />
                      </div>
                    </div>

                    <p className="text-navy-700">{tp.rationale}</p>

                    {tp.reviewNotes && (
                      <div className="bg-canvas border border-border rounded p-2 text-navy-700">
                        <span className="font-semibold">Review Note:</span> {tp.reviewNotes}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                      {tp.status === 'draft' && can('transfer:propose') && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAction({
                              type: 'transfer',
                              id: tp._id,
                              action: 'submit',
                              label: 'Submit for Approval',
                            })
                          }
                          className="px-3 py-1 rounded bg-teal-700 text-white font-medium hover:bg-teal-600"
                        >
                          Submit for Approval
                        </button>
                      )}
                      {tp.status === 'pending_approval' && can('transfer:approve') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                type: 'transfer',
                                id: tp._id,
                                action: 'approve',
                                label: 'Approve & Reserve Stock',
                              })
                            }
                            className="px-3 py-1 rounded bg-risk-healthy text-white font-medium hover:opacity-90"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                type: 'transfer',
                                id: tp._id,
                                action: 'reject',
                                label: 'Reject Proposal',
                              })
                            }
                            className="px-3 py-1 rounded bg-risk-critical text-white font-medium hover:opacity-90"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {(tp.status === 'approved' || tp.status === 'in_transit') &&
                        can('transfer:execute') && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                type: 'transfer',
                                id: tp._id,
                                action: 'fulfill',
                                label: 'Mark Fulfilled & Credit Destination',
                              })
                            }
                            className="px-3 py-1 rounded bg-teal-700 text-white font-medium hover:bg-teal-600"
                          >
                            Mark Fulfilled
                          </button>
                        )}
                      {['draft', 'pending_approval', 'approved'].includes(tp.status) &&
                        can('transfer:propose') && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                type: 'transfer',
                                id: tp._id,
                                action: 'cancel',
                                label: 'Cancel Proposal',
                              })
                            }
                            className="px-3 py-1 rounded border border-border text-navy-700 hover:bg-subtle"
                          >
                            Cancel
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'procurement' && (
        <div className="space-y-3">
          {procQuery.isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : (procQuery.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="No saved procurement proposals"
              description="Generate procurement proposals from Procurement Intelligence to review and approve them here."
            />
          ) : (
            procQuery.data?.map((pp) => {
              const med = typeof pp.medicineId === 'object' ? pp.medicineId : null;
              const fac = typeof pp.facilityId === 'object' ? pp.facilityId : null;
              return (
                <div
                  key={pp._id}
                  className="bg-surface border border-border rounded-md p-5 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-navy-950">
                        {med ? `${med.genericName} ${med.strength}` : String(pp.medicineId)} ·{' '}
                        {pp.recommendedQuantity} units (${pp.estimatedCostUsd.toFixed(2)})
                      </div>
                      <div className="text-navy-600 mt-0.5">
                        {fac ? fac.name : String(pp.facilityId)} · Order by{' '}
                        {pp.orderByDate.slice(0, 10)}
                      </div>
                    </div>
                    <StatusBadge
                      label={pp.status}
                      tone={pp.status === 'approved' ? 'healthy' : 'moderate'}
                    />
                  </div>
                  <p className="text-navy-700">{pp.rationale}</p>
                  {pp.status === 'recommended' && can('procurement:approve') && (
                    <div className="flex gap-2 pt-2 border-t border-border">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            type: 'procurement',
                            id: pp._id,
                            action: 'approved',
                            label: 'Approve Procurement Order',
                          })
                        }
                        className="px-3 py-1 rounded bg-risk-healthy text-white font-medium"
                      >
                        Approve Order
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            type: 'procurement',
                            id: pp._id,
                            action: 'rejected',
                            label: 'Reject Procurement Order',
                          })
                        }
                        className="px-3 py-1 rounded bg-risk-critical text-white font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.label ?? 'Confirm Action'}
        description="This workflow transition is atomic and will be recorded in the immutable audit log."
        confirmLabel="Confirm"
        destructive={pendingAction?.action === 'reject' || pendingAction?.action === 'rejected'}
        loading={transitionTransfer.isPending || updateProc.isPending}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => {
          setPendingAction(null);
          setReason('');
        }}
      >
        <div>
          <label htmlFor="approval-reason" className="block text-xs font-medium text-navy-800 mb-1">
            Reason / Operational Note (optional)
          </label>
          <textarea
            id="approval-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-border rounded bg-canvas"
            placeholder="Document approval or rejection rationale…"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
