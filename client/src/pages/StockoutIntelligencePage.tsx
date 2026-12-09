import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import {
  Area,
  Bar,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SplitText } from '../components/reactbits/SplitText';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import { useForecasts, useRunForecasts } from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';
import type { ForecastView } from '../types/api';

const RISK_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  moderate: 2,
  low: 3,
  healthy: 4,
};

export function StockoutIntelligencePage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { principal, can } = useAuth();
  const [riskFilter, setRiskFilter] = useState('');
  const [selected, setSelected] = useState<ForecastView | null>(null);

  const forecastsQuery = useForecasts({ facilityId: selectedFacilityId || undefined });
  const runForecastMutation = useRunForecasts();

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view Stockout Intelligence"
        description="Lot-aware FEFO stockout simulations and demand forecasts require an authenticated session."
      />
    );
  }

  if (forecastsQuery.isLoading) return <TableSkeleton rows={6} cols={7} />;
  if (forecastsQuery.error) {
    return (
      <ErrorState
        message={
          forecastsQuery.error instanceof Error
            ? forecastsQuery.error.message
            : 'Failed to load stockout forecasts'
        }
        onRetry={() => void forecastsQuery.refetch()}
      />
    );
  }

  const sorted = [...(forecastsQuery.data ?? [])]
    .filter((f) => (!riskFilter ? true : f.simulation.riskLevel === riskFilter))
    .sort((a, b) => {
      const rDiff =
        (RISK_ORDER[a.simulation.riskLevel] ?? 9) - (RISK_ORDER[b.simulation.riskLevel] ?? 9);
      if (rDiff !== 0) return rDiff;
      return a.simulation.daysOfCover - b.simulation.daysOfCover;
    });

  const activeSelection =
    selected && sorted.some((s) => s.facilityId === selected.facilityId && s.medicineId === selected.medicineId)
      ? selected
      : sorted[0] ?? null;

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-950">
            <SplitText text="Stockout Intelligence" />
          </h1>
          <p className="mt-1 text-sm text-navy-600">
            Day-by-day FEFO inventory simulation with weighted moving-average demand and confidence indicators.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            aria-label="Filter by risk level"
            className="text-xs border border-border rounded px-2.5 py-1.5 bg-surface focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="">All Risk Levels</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
            <option value="healthy">Healthy</option>
          </select>

          {can('forecast:run') && (
            <button
              type="button"
              disabled={runForecastMutation.isPending}
              onClick={() =>
                runForecastMutation.mutate({ facilityId: selectedFacilityId || undefined })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-teal-700 text-white text-xs font-medium hover:bg-teal-600 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${runForecastMutation.isPending ? 'animate-spin' : ''}`}
              />
              Save Snapshots
            </button>
          )}
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          title="No forecast records match this filter"
          description="Try selecting All Risk Levels or clearing the facility filter."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Prioritised List */}
          <div className="xl:col-span-7 bg-surface border border-border rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle/60 border-b border-border text-navy-700">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Medicine &amp; Facility</th>
                    <th className="px-3.5 py-2.5 font-semibold">Usable</th>
                    <th className="px-3.5 py-2.5 font-semibold">Demand/d</th>
                    <th className="px-3.5 py-2.5 font-semibold">Cover</th>
                    <th className="px-3.5 py-2.5 font-semibold">Stockout</th>
                    <th className="px-3.5 py-2.5 font-semibold">Risk / Conf.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sorted.map((item) => {
                    const isSelected =
                      activeSelection?.facilityId === item.facilityId &&
                      activeSelection?.medicineId === item.medicineId;
                    return (
                      <tr
                        key={`${item.facilityId}-${item.medicineId}`}
                        onClick={() => setSelected(item)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-teal-50/70' : 'hover:bg-subtle/40'
                        }`}
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-navy-950">{item.medicineName}</div>
                          <div className="text-[11px] text-navy-600">{item.facilityName}</div>
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold">
                          {item.simulation.currentUsableStock}
                        </td>
                        <td className="px-3.5 py-2.5">{item.forecastDailyDemand}</td>
                        <td className="px-3.5 py-2.5 font-medium">
                          {item.simulation.daysOfCover}d
                        </td>
                        <td className="px-3.5 py-2.5">
                          {item.simulation.expectedStockoutDate
                            ? item.simulation.expectedStockoutDate.slice(0, 10)
                            : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 space-y-1">
                          <div>
                            <StatusBadge
                              label={item.simulation.riskLevel}
                              tone={riskToTone(item.simulation.riskLevel)}
                            />
                          </div>
                          <div className="text-[10px] text-navy-600 font-mono">
                            conf: {item.confidence}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Forecast Timeline Detail */}
          <div className="xl:col-span-5 bg-surface border border-border rounded-md p-5 space-y-4">
            {activeSelection && (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-navy-950">
                      {activeSelection.medicineName}
                    </h2>
                    <div className="text-xs text-navy-600">{activeSelection.facilityName}</div>
                  </div>
                  <StatusBadge
                    label={activeSelection.simulation.riskLevel}
                    tone={riskToTone(activeSelection.simulation.riskLevel)}
                  />
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="bg-canvas p-2.5 rounded border border-border">
                    <div className="text-navy-600">Usable Stock</div>
                    <div className="font-semibold text-navy-950 mt-0.5">
                      {activeSelection.simulation.currentUsableStock}
                    </div>
                  </div>
                  <div className="bg-canvas p-2.5 rounded border border-border">
                    <div className="text-navy-600">Weighted Demand</div>
                    <div className="font-semibold text-navy-950 mt-0.5">
                      {activeSelection.forecastDailyDemand}/day
                    </div>
                  </div>
                  <div className="bg-canvas p-2.5 rounded border border-border">
                    <div className="text-navy-600">30d Shortage</div>
                    <div className="font-semibold text-risk-critical mt-0.5">
                      {activeSelection.simulation.expectedShortageQuantity} units
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-navy-800 mb-2">
                    30-Day Lot-Aware Stock Projection
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={activeSelection.simulation.projectedSeries}
                        margin={{ top: 5, right: 8, left: -16, bottom: 0 }}
                      >
                        <XAxis
                          dataKey="date"
                          tickFormatter={(v: string) => v.slice(5)}
                          tick={{ fontSize: 10, fill: '#476180' }}
                        />
                        <YAxis tick={{ fontSize: 10, fill: '#476180' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            borderColor: '#E2DFD7',
                            fontSize: '11px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="closingStock"
                          name="Projected Stock"
                          fill="#CCFBF1"
                          stroke="#0F766E"
                          strokeWidth={2}
                        />
                        <Bar dataKey="inboundApplied" name="Inbound PO" fill="#15803D" />
                        <Bar dataKey="unmetDemand" name="Unmet Demand" fill="#B91C1C" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-canvas border border-border rounded p-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-navy-900">Prediction Explanation</div>
                  <p className="text-navy-700">{activeSelection.simulation.explanation}</p>
                  <div className="text-[11px] font-mono text-navy-600 pt-1">
                    Method: {activeSelection.forecastMethod} · 7d avg: {activeSelection.avg7d} · 30d
                    avg: {activeSelection.avg30d}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
