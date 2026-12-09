import { RefreshCw } from 'lucide-react';
import { SplitText } from '../components/reactbits/SplitText';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import { useIntegrationDiagnostics } from '../hooks/useMedRelayQueries';

function modeLabel(mode: string): { label: string; tone: 'healthy' | 'moderate' | 'neutral' } {
  switch (mode) {
    case 'live_google_service':
    case 'live_external_service':
    case 'live_service':
      return { label: 'Live', tone: 'healthy' };
    case 'local_development_fallback':
      return { label: 'Fallback Mode', tone: 'moderate' };
    case 'simulated_demonstration':
      return { label: 'Estimated Mode', tone: 'neutral' };
    default:
      return { label: 'Disconnected', tone: 'neutral' };
  }
}

export function SystemIntegrationsPage() {
  const { principal } = useAuth();
  const diagQuery = useIntegrationDiagnostics();

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view System Integrations"
        description="Live Google Cloud, Gemini, Session Auth, and SerpAPI diagnostics require an authenticated session."
      />
    );
  }

  if (diagQuery.isLoading) return <TableSkeleton rows={5} cols={4} />;
  if (diagQuery.error) {
    return (
      <ErrorState
        message={
          diagQuery.error instanceof Error
            ? diagQuery.error.message
            : 'Failed to load integration diagnostics'
        }
        onRetry={() => void diagQuery.refetch()}
      />
    );
  }

  const integrations = diagQuery.data?.integrations ?? [];

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-950">
            <SplitText text="System Integrations" />
          </h1>
          <p className="mt-1 text-sm text-navy-600">
            Service connectivity, operational modes, and route cache status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void diagQuery.refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-surface text-xs font-medium text-navy-800 hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Diagnostics
        </button>
      </div>

      <div className="space-y-4">
        {integrations.map((item) => {
          const modeInfo = modeLabel(item.mode);
          return (
            <div
              key={item.key}
              className="bg-surface border border-border rounded-md p-5 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <div className="text-sm font-semibold text-navy-950">{item.name}</div>
                  <div className="font-mono text-[11px] text-navy-600">{item.key}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={modeInfo.label} tone={modeInfo.tone} />
                  <StatusBadge
                    label={item.connected ? 'Connected' : 'Disconnected'}
                    tone={item.connected ? 'healthy' : 'critical'}
                  />
                </div>
              </div>

              {item.telemetry && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <div className="text-navy-600">Requests Recorded</div>
                    <div className="font-semibold text-navy-950">{item.telemetry.requestCount}</div>
                  </div>
                  <div>
                    <div className="text-navy-600">Cache Hits / Misses</div>
                    <div className="font-semibold text-navy-950">
                      {item.telemetry.cacheHits} / {item.telemetry.cacheMisses}
                    </div>
                  </div>
                  <div>
                    <div className="text-navy-600">Last Success</div>
                    <div className="font-mono text-[11px]">
                      {item.telemetry.lastSuccessAt
                        ? new Date(item.telemetry.lastSuccessAt).toLocaleString()
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-navy-600">Last Error</div>
                    <div className="text-risk-critical truncate">
                      {item.telemetry.lastError ?? 'None'}
                    </div>
                  </div>
                </div>
              )}

              {item.engines && (
                <div className="space-y-2">
                  <div className="font-semibold text-navy-800">
                    Location &amp; Route Service Activity
                  </div>
                  <div className="overflow-x-auto border border-border rounded">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-subtle/60 border-b border-border text-navy-700">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Engine</th>
                          <th className="px-3 py-2 font-semibold">Requests</th>
                          <th className="px-3 py-2 font-semibold">Cache Hits</th>
                          <th className="px-3 py-2 font-semibold">Cache Misses</th>
                          <th className="px-3 py-2 font-semibold">Last Success</th>
                          <th className="px-3 py-2 font-semibold">Last Error</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {Object.entries(item.engines).map(([eng, stat]) => (
                          <tr key={eng}>
                            <td className="px-3 py-2 font-mono">{eng}</td>
                            <td className="px-3 py-2">{stat.requestCount}</td>
                            <td className="px-3 py-2 text-risk-healthy font-medium">
                              {stat.cacheHits}
                            </td>
                            <td className="px-3 py-2">{stat.cacheMisses}</td>
                            <td className="px-3 py-2">
                              {stat.lastSuccessAt
                                ? new Date(stat.lastSuccessAt).toLocaleTimeString()
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-risk-critical">
                              {stat.lastError ?? 'None'}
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
        })}
      </div>
    </div>
  );
}
