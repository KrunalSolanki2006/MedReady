import { useState } from 'react';
import { ROLE_LABELS } from '@medrelay/shared';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import { useAuditEvents } from '../hooks/useMedRelayQueries';

export function AuditLogsPage() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [resourceFilter, setResourceFilter] = useState('');

  const auditQuery = useAuditEvents({
    page,
    limit: 20,
    resourceType: resourceFilter || undefined,
  });

  if (!can('audit:read')) {
    return (
      <EmptyState
        title="Audit access restricted"
        description="Your current role does not have permission to view organisation audit logs."
      />
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Audit Logs"
        subtitle="Immutable record of authentication events, inventory adjustments, and transfer approvals."
        actions={
          <select
            value={resourceFilter}
            onChange={(e) => {
              setResourceFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter audit logs by resource type"
            className="text-xs border border-border rounded-md px-2.5 py-1.5 bg-surface"
          >
            <option value="">All Resource Types</option>
            <option value="User">User</option>
            <option value="TransferProposal">TransferProposal</option>
            <option value="ProcurementProposal">ProcurementProposal</option>
            <option value="InventoryLot">InventoryLot</option>
            <option value="ForecastSnapshot">ForecastSnapshot</option>
            <option value="Facility">Facility</option>
          </select>
        }
      />

      <div className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
        {auditQuery.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : (auditQuery.data?.items.length ?? 0) === 0 ? (
          <div className="p-8 text-center text-xs text-navy-600">
            No audit events recorded for this filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle/60 border-b border-border text-navy-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Resource</th>
                    <th className="px-4 py-3 font-semibold">Actor Role</th>
                    <th className="px-4 py-3 font-semibold">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {auditQuery.data?.items.map((ev) => (
                    <tr key={ev._id} className="hover:bg-subtle/30">
                      <td className="px-4 py-3 text-navy-600">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-950">{ev.action}</td>
                      <td className="px-4 py-3">
                        {ev.resourceType}{' '}
                        {ev.resourceId && (
                          <span className="font-mono text-[11px] text-navy-600">
                            ({ev.resourceId.slice(-6)})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {ev.actorRole ? ROLE_LABELS[ev.actorRole] : 'System'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={ev.outcome}
                          tone={ev.outcome === 'success' ? 'healthy' : 'critical'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {auditQuery.data?.pagination && auditQuery.data.pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-navy-600">
                <span>
                  Page {auditQuery.data.pagination.page} of {auditQuery.data.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-2.5 py-1 border border-border rounded disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= auditQuery.data.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-2.5 py-1 border border-border rounded disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
