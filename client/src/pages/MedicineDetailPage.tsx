import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import {
  useExpiryAnalysis,
  useForecasts,
  useInventoryLots,
  useMedicineDetail,
  useProcurementProposals,
  useTransferProposals,
} from '../hooks/useMedRelayQueries';

export function MedicineDetailPage() {
  const { id } = useParams<{ id: string }>();
  const medicineQuery = useMedicineDetail(id);
  const lotsQuery = useInventoryLots({
    medicineId: id,
    limit: 100,
    sortBy: 'expiryDate',
    sortOrder: 'asc',
  });
  const forecastsQuery = useForecasts({ medicineId: id });
  const expiryQuery = useExpiryAnalysis({ medicineId: id });
  const transfersQuery = useTransferProposals({ limit: 50 });
  const procQuery = useProcurementProposals();

  if (medicineQuery.isLoading || lotsQuery.isLoading) {
    return <TableSkeleton rows={5} cols={6} />;
  }

  if (medicineQuery.error) {
    return (
      <ErrorState
        message={
          medicineQuery.error instanceof Error
            ? medicineQuery.error.message
            : 'Failed to load medicine details'
        }
      />
    );
  }

  const med = medicineQuery.data;
  if (!med) {
    return (
      <EmptyState
        title="Medicine not found"
        description="The requested formulary item does not exist or is outside your organisation."
      />
    );
  }

  const lots = lotsQuery.data?.items ?? [];
  const forecasts = forecastsQuery.data ?? [];
  const expiryLots = expiryQuery.data?.lots ?? [];
  const transfers = (transfersQuery.data?.items ?? []).filter((t) => {
    const mId = typeof t.medicineId === 'object' ? t.medicineId._id : t.medicineId;
    return mId === med._id;
  });
  const procProposals = (procQuery.data ?? []).filter((p) => {
    const mId = typeof p.medicineId === 'object' ? p.medicineId._id : p.medicineId;
    return mId === med._id;
  });

  return (
    <div className="max-w-7xl space-y-6">
      <Link
        to="/inventory"
        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Medicine Inventory
      </Link>

      <PageHeader
        title={`${med.genericName} ${med.strength}`}
        subtitle={`${med.sku} · ${med.dosageForm} · ${med.therapeuticCategory} · ${med.storageRequirement}`}
        breadcrumbs={[
          { label: 'Medicine Inventory', to: '/inventory' },
          { label: med.sku },
        ]}
        actions={<StatusBadge label={med.criticality.replace('_', ' ')} tone="teal" />}
      />

      {/* 1. Medicine Overview & Reorder Configuration */}
      <section className="bg-surface border border-border rounded-lg p-5 shadow-sm grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
        <div>
          <div className="text-navy-600">Safety Stock</div>
          <div className="font-semibold text-navy-950 mt-0.5">
            {med.reorderConfig.safetyStockDays} days
          </div>
        </div>
        <div>
          <div className="text-navy-600">Reorder Point</div>
          <div className="font-semibold text-navy-950 mt-0.5">
            {med.reorderConfig.reorderPointDays} days
          </div>
        </div>
        <div>
          <div className="text-navy-600">Target Stock</div>
          <div className="font-semibold text-navy-950 mt-0.5">
            {med.reorderConfig.targetStockDays} days
          </div>
        </div>
        <div>
          <div className="text-navy-600">Lead Time</div>
          <div className="font-semibold text-navy-950 mt-0.5">
            {med.reorderConfig.leadTimeDays} days
          </div>
        </div>
        <div>
          <div className="text-navy-600">MOQ / Pack</div>
          <div className="font-semibold text-navy-950 mt-0.5">
            {med.reorderConfig.minOrderQuantity} / {med.reorderConfig.packSize}
          </div>
        </div>
        <div>
          <div className="text-navy-600">Unit Cost</div>
          <div className="font-semibold text-navy-950 mt-0.5">${med.unitCostUsd.toFixed(2)}</div>
        </div>
      </section>

      {/* 2. Facility Availability & Forecast Information */}
      <section className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-border">
          <h2 className="text-sm font-semibold text-navy-950">
            Facility Availability &amp; Forecast Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle/60 border-b border-border text-navy-700">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Facility</th>
                <th className="px-4 py-2.5 font-semibold">Usable</th>
                <th className="px-4 py-2.5 font-semibold">7d / 30d Avg</th>
                <th className="px-4 py-2.5 font-semibold">Weighted Demand</th>
                <th className="px-4 py-2.5 font-semibold">Days of Cover</th>
                <th className="px-4 py-2.5 font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {forecasts.map((f) => (
                <tr key={f.facilityId}>
                  <td className="px-4 py-2.5 font-medium text-navy-950">{f.facilityName}</td>
                  <td className="px-4 py-2.5">{f.simulation.currentUsableStock}</td>
                  <td className="px-4 py-2.5">
                    {f.avg7d} / {f.avg30d}
                  </td>
                  <td className="px-4 py-2.5">{f.forecastDailyDemand}/day</td>
                  <td className="px-4 py-2.5">{f.simulation.daysOfCover}d</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      label={f.simulation.riskLevel}
                      tone={riskToTone(f.simulation.riskLevel)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Batch Inventory (FEFO) */}
      <section className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy-950">
            Batch Inventory (FEFO Order)
          </h2>
          <span className="text-xs text-navy-600">{lots.length} batch(es)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle/60 border-b border-border text-navy-700">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Facility</th>
                <th className="px-4 py-2.5 font-semibold">Batch</th>
                <th className="px-4 py-2.5 font-semibold">Current</th>
                <th className="px-4 py-2.5 font-semibold">Reserved</th>
                <th className="px-4 py-2.5 font-semibold">Quarantined</th>
                <th className="px-4 py-2.5 font-semibold">Expiry Date</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lots.map((lot) => {
                const fac = typeof lot.facilityId === 'object' ? lot.facilityId : null;
                return (
                  <tr key={lot._id}>
                    <td className="px-4 py-2.5 font-medium text-navy-900">
                      {fac ? `${fac.code} — ${fac.name}` : String(lot.facilityId)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{lot.batchNumber}</td>
                    <td className="px-4 py-2.5 font-semibold">{lot.currentQuantity}</td>
                    <td className="px-4 py-2.5">{lot.reservedQuantity}</td>
                    <td className="px-4 py-2.5">{lot.quarantinedQuantity}</td>
                    <td className="px-4 py-2.5">{new Date(lot.expiryDate).toLocaleDateString()}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        label={lot.status}
                        tone={lot.status === 'available' ? 'healthy' : 'critical'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Expiry, Transfers & Procurement History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-2.5">
          <h2 className="text-sm font-semibold text-navy-950">Expiry Exposure</h2>
          {expiryLots.filter((l) => l.projectedUnusedBeforeExpiry > 0).length === 0 ? (
            <p className="text-navy-600">No projected expiry waste.</p>
          ) : (
            expiryLots
              .filter((l) => l.projectedUnusedBeforeExpiry > 0)
              .map((l) => (
                <div key={l.lotId} className="py-1.5 border-b border-border last:border-0">
                  <div className="font-medium text-navy-950">
                    {l.batchNumber} ({l.facilityName})
                  </div>
                  <div className="text-navy-600">
                    {l.projectedUnusedBeforeExpiry}u unused · {l.daysToExpiry}d left
                  </div>
                </div>
              ))
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-2.5">
          <h2 className="text-sm font-semibold text-navy-950">Transfer History</h2>
          {transfers.length === 0 ? (
            <p className="text-navy-600">No transfer proposals for this medicine.</p>
          ) : (
            transfers.map((t) => (
              <div key={t._id} className="py-1.5 border-b border-border last:border-0">
                <div className="font-medium text-navy-950">
                  {t.proposedQuantity}u · {t.status.replace('_', ' ')}
                </div>
                <div className="text-navy-600">{new Date(t.createdAt).toLocaleDateString()}</div>
              </div>
            ))
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-2.5">
          <h2 className="text-sm font-semibold text-navy-950">Procurement History</h2>
          {procProposals.length === 0 ? (
            <p className="text-navy-600">No procurement proposals for this medicine.</p>
          ) : (
            procProposals.map((p) => (
              <div key={p._id} className="py-1.5 border-b border-border last:border-0">
                <div className="font-medium text-navy-950">
                  {p.recommendedQuantity}u · {p.status}
                </div>
                <div className="text-navy-600">Order by {p.orderByDate.slice(0, 10)}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
