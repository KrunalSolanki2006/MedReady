import { ROLE_LABELS, ROLE_PERMISSIONS, UserRoleSchema } from '@medrelay/shared';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useMedicines, useSystemHealth } from '../hooks/useMedRelayQueries';

export function SettingsPage() {
  const healthQuery = useSystemHealth();
  const medicinesQuery = useMedicines({ limit: 25 });
  const integrations = healthQuery.data?.integrations;

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Formulary safety-stock thresholds, forecasting parameters, RBAC policy, and environment readiness."
      />

      <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-navy-950">Environment &amp; Service Readiness</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Inventory Database', ok: healthQuery.data?.database.connected ?? false },
            { label: 'User Authentication', ok: integrations?.sessionAuthConfigured ?? false },
            { label: 'Email Notifications', ok: integrations?.smtpConfigured ?? false },
            { label: 'Decision Summaries', ok: integrations?.geminiConfigured ?? false },
            { label: 'Route Calculations', ok: integrations?.googleMapsRoutesConfigured ?? false },
            { label: 'Facility & Traffic Lookup', ok: integrations?.serpApiConfigured ?? false },
          ].map((item) => (
            <div
              key={item.label}
              className="px-3 py-2.5 rounded-md border border-border bg-canvas flex items-center justify-between"
            >
              <span className="font-medium text-navy-900">{item.label}</span>
              <StatusBadge
                label={item.ok ? 'Configured' : 'Not Configured'}
                tone={item.ok ? 'healthy' : 'moderate'}
              />
            </div>
          ))}
        </div>
      </div>

      {(medicinesQuery.data?.items.length ?? 0) > 0 && (
        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-navy-950">
            Safety-Stock &amp; Forecast Parameters
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle/60 border-b border-border text-navy-700">
                <tr>
                  <th className="px-3 py-2 font-semibold">Medicine</th>
                  <th className="px-3 py-2 font-semibold">Safety Stock</th>
                  <th className="px-3 py-2 font-semibold">Reorder Point</th>
                  <th className="px-3 py-2 font-semibold">Target Stock</th>
                  <th className="px-3 py-2 font-semibold">Lead Time</th>
                  <th className="px-3 py-2 font-semibold">MOQ / Pack</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {medicinesQuery.data?.items.map((m) => (
                  <tr key={m._id}>
                    <td className="px-3 py-2 font-medium text-navy-950">
                      {m.genericName} {m.strength}
                    </td>
                    <td className="px-3 py-2">{m.reorderConfig.safetyStockDays}d</td>
                    <td className="px-3 py-2">{m.reorderConfig.reorderPointDays}d</td>
                    <td className="px-3 py-2">{m.reorderConfig.targetStockDays}d</td>
                    <td className="px-3 py-2">{m.reorderConfig.leadTimeDays}d</td>
                    <td className="px-3 py-2">
                      {m.reorderConfig.minOrderQuantity} / {m.reorderConfig.packSize}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-navy-950">Role-Based Access Control Matrix</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {UserRoleSchema.options.map((role) => (
            <div key={role} className="p-3 rounded-md border border-border bg-canvas space-y-1.5">
              <div className="font-semibold text-navy-950">{ROLE_LABELS[role]}</div>
              <div className="text-[11px] font-mono text-navy-600">
                {ROLE_PERMISSIONS[role].length} permissions
              </div>
              <div className="flex flex-wrap gap-1">
                {ROLE_PERMISSIONS[role].slice(0, 6).map((perm) => (
                  <span
                    key={perm}
                    className="px-1.5 py-0.5 rounded bg-surface border border-border font-mono text-[10px]"
                  >
                    {perm}
                  </span>
                ))}
                {ROLE_PERMISSIONS[role].length > 6 && (
                  <span className="text-[10px] text-navy-600">
                    +{ROLE_PERMISSIONS[role].length - 6} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
