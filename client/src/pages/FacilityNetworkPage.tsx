import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ExternalLink,
  List,
  Map as MapIcon,
  MapPin,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { FacilityTypeSchema, OperatingStatusSchema } from '@medrelay/shared';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import {
  useFacilities,
  useForecasts,
  useRedistributionCandidates,
  useTrafficIncidents,
} from '../hooks/useMedRelayQueries';

export function FacilityNetworkPage() {
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const facilitiesQuery = useFacilities({
    limit: 50,
    facilityType: typeFilter || undefined,
    operatingStatus: statusFilter || undefined,
  });
  const forecastsQuery = useForecasts();
  const redistQuery = useRedistributionCandidates();

  const facilities = useMemo(
    () => facilitiesQuery.data?.items ?? [],
    [facilitiesQuery.data?.items]
  );

  const filteredFacilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return facilities;
    return facilities.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.address.city.toLowerCase().includes(q) ||
        f.address.state.toLowerCase().includes(q)
    );
  }, [facilities, search]);

  const bbox = useMemo(() => {
    if (facilities.length === 0) return null;
    const lats = facilities.map((f) => f.coordinates.latitude);
    const lngs = facilities.map((f) => f.coordinates.longitude);
    return {
      topLat: Math.max(...lats) + 0.05,
      bottomLat: Math.min(...lats) - 0.05,
      topLng: Math.min(...lngs) - 0.05,
      bottomLng: Math.max(...lngs) + 0.05,
    };
  }, [facilities]);

  const trafficQuery = useTrafficIncidents(bbox);

  if (facilitiesQuery.isLoading) return <TableSkeleton rows={4} cols={5} />;
  if (facilitiesQuery.error) {
    return (
      <ErrorState
        message={
          facilitiesQuery.error instanceof Error
            ? facilitiesQuery.error.message
            : 'Failed to load facilities'
        }
        onRetry={() => void facilitiesQuery.refetch()}
      />
    );
  }

  const forecasts = forecastsQuery.data ?? [];
  const recommendations = redistQuery.data?.recommendations ?? [];
  const trafficIncidents = trafficQuery.data?.incidents ?? [];

  const center: [number, number] =
    filteredFacilities.length > 0
      ? [
          filteredFacilities.reduce((s, f) => s + f.coordinates.latitude, 0) /
            filteredFacilities.length,
          filteredFacilities.reduce((s, f) => s + f.coordinates.longitude, 0) /
            filteredFacilities.length,
        ]
      : [37.7749, -122.4194];

  const donorIds = new Set(recommendations.map((r) => r.donorFacilityId));
  const recipientIds = new Set(recommendations.map((r) => r.recipientFacilityId));

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Facility Network"
        subtitle="Explore healthcare facilities, storage capacity, shortage risks, and transfer corridors."
        actions={
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={`px-2.5 py-1 rounded font-medium ${
                viewMode === 'both' ? 'bg-teal-700 text-white' : 'text-navy-700 hover:bg-subtle'
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium ${
                viewMode === 'map' ? 'bg-teal-700 text-white' : 'text-navy-700 hover:bg-subtle'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium ${
                viewMode === 'list' ? 'bg-teal-700 text-white' : 'text-navy-700 hover:bg-subtle'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
        }
      />

      {/* Search & Filters */}
      <div className="bg-surface border border-border rounded-lg p-4 flex flex-wrap items-center gap-3 shadow-sm">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search facility name, code, city, or region…"
          ariaLabel="Search facilities"
          className="flex-1 min-w-[220px]"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by facility type"
          className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
        >
          <option value="">All Facility Types</option>
          {FacilityTypeSchema.options.map((t) => (
            <option key={t} value={t}>
              {t.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by operating status"
          className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
        >
          <option value="">All Statuses</option>
          {OperatingStatusSchema.options.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {/* Interactive OpenStreetMap */}
      {viewMode !== 'list' && (
        <div className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-navy-950">
                Network Map &amp; Transfer Corridors
              </h2>
              <p className="text-xs text-navy-600">
                Click any facility marker or route link to inspect details and driving directions.
              </p>
            </div>
            {trafficIncidents.length > 0 && (
              <StatusBadge label={`${trafficIncidents.length} Traffic Incident(s)`} tone="moderate" />
            )}
          </div>

          {filteredFacilities.length === 0 ? (
            <EmptyState
              title="No facilities match your filters"
              description="Clear search or status filters to view network nodes."
            />
          ) : (
            <div className="h-96 w-full rounded-md border border-border overflow-hidden z-0">
              <MapContainer center={center} zoom={10} className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {recommendations.map((rec, idx) => {
                  const donor = filteredFacilities.find((f) => f._id === rec.donorFacilityId);
                  const recipient = filteredFacilities.find(
                    (f) => f._id === rec.recipientFacilityId
                  );
                  if (!donor || !recipient) return null;
                  const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${donor.coordinates.latitude},${donor.coordinates.longitude}&destination=${recipient.coordinates.latitude},${recipient.coordinates.longitude}&travelmode=driving`;

                  return (
                    <Polyline
                      key={`${rec.donorFacilityId}-${rec.recipientFacilityId}-${idx}`}
                      positions={[
                        [donor.coordinates.latitude, donor.coordinates.longitude],
                        [recipient.coordinates.latitude, recipient.coordinates.longitude],
                      ]}
                      pathOptions={{ color: '#0F766E', weight: 2.5, dashArray: '6 6' }}
                    >
                      <Popup>
                        <div className="text-xs space-y-1">
                          <div className="font-semibold">
                            Schematic Link: {donor.code} → {recipient.code}
                          </div>
                          <div>
                            {rec.medicineName}: {rec.recommendedQuantity} units
                          </div>
                          <div>
                            {rec.estimatedDistanceKm} km · {rec.estimatedTransitMinutes} min (
                            {rec.travelTimeSource})
                          </div>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-teal-700 font-medium underline"
                          >
                            Google Maps Directions <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </Popup>
                    </Polyline>
                  );
                })}

                {filteredFacilities.map((fac) => {
                  const facForecasts = forecasts.filter((f) => f.facilityId === fac._id);
                  const hasCritical = facForecasts.some(
                    (f) => f.simulation.riskLevel === 'critical'
                  );
                  const isDonor = donorIds.has(fac._id);
                  const isRecipient = recipientIds.has(fac._id);
                  const color = hasCritical ? '#B91C1C' : isDonor ? '#0F766E' : '#1A304D';

                  return (
                    <CircleMarker
                      key={fac._id}
                      center={[fac.coordinates.latitude, fac.coordinates.longitude]}
                      radius={10}
                      pathOptions={{ color, fillColor: color, fillOpacity: 0.75, weight: 2 }}
                    >
                      <Popup>
                        <div className="text-xs space-y-1">
                          <div className="font-semibold">{fac.name}</div>
                          <div className="font-mono text-[11px]">
                            {fac.code} · {fac.operatingStatus}
                          </div>
                          <div>
                            Role:{' '}
                            {isDonor && isRecipient
                              ? 'Donor & Recipient'
                              : isDonor
                                ? 'Surplus Donor'
                                : isRecipient
                                  ? 'At-Risk Recipient'
                                  : 'Standard Node'}
                          </div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  );
                })}

                {trafficIncidents.map((inc) => (
                  <CircleMarker
                    key={inc.incidentId}
                    center={[inc.latitude, inc.longitude]}
                    radius={6}
                    pathOptions={{
                      color: '#B45309',
                      fillColor: '#F59E0B',
                      fillOpacity: 0.9,
                      weight: 2,
                    }}
                  >
                    <Popup>
                      <div className="text-xs space-y-1 max-w-xs">
                        <div className="font-semibold text-risk-moderate">
                          Traffic Incident ({inc.type})
                        </div>
                        <div className="font-medium">{inc.title}</div>
                        {inc.description && <div>{inc.description}</div>}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
              </MapContainer>
            </div>
          )}
        </div>
      )}

      {/* Facility Cards */}
      {viewMode !== 'map' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFacilities.map((fac) => {
            const facForecasts = forecasts.filter((f) => f.facilityId === fac._id);
            const criticalCount = facForecasts.filter(
              (f) => f.simulation.riskLevel === 'critical'
            ).length;
            const highCount = facForecasts.filter((f) => f.simulation.riskLevel === 'high').length;
            const totalUsable = Math.round(
              facForecasts.reduce((sum, f) => sum + f.simulation.currentUsableStock, 0)
            );

            return (
              <div
                key={fac._id}
                className="bg-surface border border-border rounded-lg p-5 shadow-sm space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <Link
                          to={`/facilities/${fac._id}`}
                          className="text-sm font-semibold text-navy-950 hover:text-teal-700 hover:underline"
                        >
                          {fac.name}
                        </Link>
                        <div className="text-xs font-mono text-navy-600">
                          {fac.code} · {fac.facilityType.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>
                    <StatusBadge
                      label={fac.operatingStatus.replace(/_/g, ' ')}
                      tone={fac.operatingStatus === 'operational' ? 'healthy' : 'moderate'}
                    />
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-navy-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {fac.address.city}, {fac.address.state}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border text-xs">
                    <div>
                      <div className="text-navy-600">Usable Stock</div>
                      <div className="font-semibold text-navy-950">{totalUsable} units</div>
                    </div>
                    <div>
                      <div className="text-navy-600">Storage Utilization</div>
                      <div className="font-semibold text-navy-950">
                        {fac.storageCapacity.utilizationPercent}%
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                  {criticalCount > 0 || highCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-risk-critical font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {criticalCount} critical, {highCount} high
                    </span>
                  ) : (
                    <span className="text-risk-healthy font-medium">Healthy inventory</span>
                  )}
                  <Link
                    to={`/facilities/${fac._id}`}
                    className="inline-flex items-center gap-1 text-teal-700 font-medium hover:underline"
                  >
                    Details <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
