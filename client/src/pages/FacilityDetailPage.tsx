import { ArrowLeft, Building2, MapPin } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import {
  useExpiryAnalysis,
  useFacilities,
  useForecasts,
  useTransferProposals,
} from '../hooks/useMedRelayQueries';

export function FacilityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const facilitiesQuery = useFacilities({ limit: 50 });
  const forecastsQuery = useForecasts({ facilityId: id });
  const expiryQuery = useExpiryAnalysis({ facilityId: id });
  const transfersQuery = useTransferProposals({ facilityId: id, limit: 25 });

  if (facilitiesQuery.isLoading || forecastsQuery.isLoading) {
    return <TableSkeleton rows={5} cols={5} />;
  }

  if (facilitiesQuery.error) {
    return (
      <ErrorState
        message={
          facilitiesQuery.error instanceof Error
            ? facilitiesQuery.error.message
            : 'Failed to load facility'
        }
      />
    );
  }

  const facility = facilitiesQuery.data?.items.find((f) => f._id === id);
  if (!facility) {
    return (
      <EmptyState
        title="Facility not found"
        description="The requested facility does not exist or is outside your access scope."
        action={
          <Link to="/facilities" className="text-xs font-medium text-teal-700 hover:underline">
            Return to Facility Network
          </Link>
        }
      />
    );
  }

  const forecasts = forecastsQuery.data ?? [];
  const expiryLots = (expiryQuery.data?.lots ?? []).filter((l) => l.daysToExpiry <= 60);
  const transfers = transfersQuery.data?.items ?? [];
  const incomingTransfers = transfers.filter((t) => {
    const dstId =
      typeof t.destinationFacilityId === 'object'
        ? t.destinationFacilityId._id
        : t.destinationFacilityId;
    return dstId === facility._id;
  });
  const outgoingTransfers = transfers.filter((t) => {
    const srcId =
      typeof t.sourceFacilityId === 'object' ? t.sourceFacilityId._id : t.sourceFacilityId;
    return srcId === facility._id;
  });

  return (
    <div className="max-w-7xl space-y-6">
      <Link
        to="/facilities"
        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Facility Network
      </Link>

      <PageHeader
        title={facility.name}
        subtitle={`${facility.code} · ${facility.facilityType.replace(/_/g, ' ')}`}
        breadcrumbs={[{ label: 'Facility Network', to: '/facilities' }, { label: facility.code }]}
        actions={
          <StatusBadge
            label={facility.operatingStatus.replace(/_/g, ' ')}
            tone={facility.operatingStatus === 'operational' ? 'healthy' : 'moderate'}
          />
        }
      />

      {/* Facility Metadata */}
      <div className="bg-surface border border-border rounded-lg p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="flex items-start gap-2.5">
          <MapPin className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-navy-950">Address &amp; Coordinates</div>
            <div className="text-navy-600 mt-0.5">
              {facility.address.line1}, {facility.address.city}, {facility.address.state}{' '}
              {facility.address.postalCode}
            </div>
            <div className="font-mono text-[11px] text-navy-600 mt-0.5">
              {facility.coordinates.latitude.toFixed(4)}, {facility.coordinates.longitude.toFixed(4)}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Building2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-navy-950">Storage Capacity</div>
            <div className="text-navy-600 mt-0.5">
              Utilization: {facility.storageCapacity.utilizationPercent}% · Total:{' '}
              {facility.storageCapacity.totalPallets} pallets
            </div>
          </div>
        </div>

        <div>
          <div className="font-semibold text-navy-950 mb-1.5">Supported Storage</div>
          <div className="flex flex-wrap gap-1.5">
            {facility.supportedStorage.map((s) => (
              <span
                key={s}
                className="px-2 py-0.5 rounded bg-canvas border border-border font-mono text-[11px]"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Medicine Inventory & Shortages */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy-950">
            Medicine Availability &amp; Shortage Risk ({forecasts.length})
          </h2>
          <Link to="/stockout-intelligence" className="text-xs font-medium text-teal-700 hover:underline">
            Forecast timelines
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle/60 border-b border-border text-navy-700">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Medicine</th>
                <th className="px-4 py-2.5 font-semibold">Usable</th>
                <th className="px-4 py-2.5 font-semibold">Demand / day</th>
                <th className="px-4 py-2.5 font-semibold">Days of Cover</th>
                <th className="px-4 py-2.5 font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {forecasts.map((f) => (
                <tr key={f.medicineId}>
                  <td className="px-4 py-2.5 font-medium text-navy-950">
                    <Link
                      to={`/inventory/medicine/${f.medicineId}`}
                      className="text-teal-700 hover:underline"
                    >
                      {f.medicineName}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">{f.simulation.currentUsableStock}</td>
                  <td className="px-4 py-2.5">{f.forecastDailyDemand}</td>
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
      </div>

      {/* Expiry & Transfers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-navy-950">
            Expiry Risks ≤ 60 Days ({expiryLots.length})
          </h2>
          {expiryLots.length === 0 ? (
            <p className="text-xs text-navy-600">No near-expiry batches at this facility.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {expiryLots.map((l) => (
                <div key={l.lotId} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-navy-950">
                      {l.medicineName} ({l.batchNumber})
                    </div>
                    <div className="text-navy-600">
                      {l.daysToExpiry <= 0 ? 'Expired' : `${l.daysToExpiry}d left`} ·{' '}
                      {l.projectedUnusedBeforeExpiry}u unused projected
                    </div>
                  </div>
                  <StatusBadge label={l.riskLevel} tone={riskToTone(l.riskLevel)} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-navy-950">
            Incoming ({incomingTransfers.length}) &amp; Outgoing ({outgoingTransfers.length}) Transfers
          </h2>
          {transfers.length === 0 ? (
            <p className="text-xs text-navy-600">No transfer proposals involving this facility.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {transfers.slice(0, 6).map((t) => {
                const med = typeof t.medicineId === 'object' ? t.medicineId.genericName : String(t.medicineId);
                return (
                  <div key={t._id} className="py-2 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-navy-950">
                        {med} · {t.proposedQuantity}u
                      </div>
                      <div className="text-navy-600">
                        {incomingTransfers.includes(t) ? 'Incoming' : 'Outgoing'} ·{' '}
                        {t.estimatedTransitMinutes}m transit
                      </div>
                    </div>
                    <StatusBadge label={t.status.replace('_', ' ')} tone="teal" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
