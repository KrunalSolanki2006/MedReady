import { useState, type FormEvent } from 'react';
import { ArrowUpDown, Edit3, LayoutGrid, Plus, SlidersHorizontal, Table as TableIcon } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { LotStatusSchema, StorageRequirementSchema } from '@medrelay/shared';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import {
  useCreateInventoryLot,
  useFacilities,
  useForecasts,
  useInventoryLots,
  useMedicines,
  useUpdateInventoryLot,
} from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';
import type { InventoryLotRecord } from '../types/api';

export function MedicineInventoryPage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { can } = useAuth();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [expiryFilter, setExpiryFilter] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [sortBy, setSortBy] = useState<'expiryDate' | 'currentQuantity'>('expiryDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  const [createOpen, setCreateOpen] = useState(false);
  const [adjustLot, setAdjustLot] = useState<InventoryLotRecord | null>(null);
  const [adjustQty, setAdjustQty] = useState(0);
  const [adjustQuarantined, setAdjustQuarantined] = useState(0);
  const [adjustStatus, setAdjustStatus] = useState('available');

  const [newFacilityId, setNewFacilityId] = useState('');
  const [newMedicineId, setNewMedicineId] = useState('');
  const [newBatchNumber, setNewBatchNumber] = useState('');
  const [newQuantity, setNewQuantity] = useState(50);
  const [newMfgDate, setNewMfgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newExpiryDate, setNewExpiryDate] = useState('');
  const [newStorage, setNewStorage] = useState('ambient');
  const [formError, setFormError] = useState<string | null>(null);

  const lotsQuery = useInventoryLots({
    page,
    limit,
    facilityId: selectedFacilityId || undefined,
    status: statusFilter || undefined,
    sortBy,
    sortOrder,
  });
  const medicinesQuery = useMedicines({ limit: 100 });
  const facilitiesQuery = useFacilities({ limit: 50 });
  const forecastsQuery = useForecasts({ facilityId: selectedFacilityId || undefined });

  const createLotMutation = useCreateInventoryLot();
  const updateLotMutation = useUpdateInventoryLot();

  const handleToggleSort = (field: 'expiryDate' | 'currentQuantity') => {
    if (sortBy === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newFacilityId || !newMedicineId || !newBatchNumber.trim() || !newExpiryDate) {
      setFormError('Please complete all required batch fields.');
      return;
    }
    const med = medicinesQuery.data?.items.find((m) => m._id === newMedicineId);
    await createLotMutation.mutateAsync({
      facilityId: newFacilityId,
      medicineId: newMedicineId,
      batchNumber: newBatchNumber.trim(),
      initialQuantity: newQuantity,
      currentQuantity: newQuantity,
      reservedQuantity: 0,
      quarantinedQuantity: 0,
      unitOfMeasurement: med?.unit ?? 'unit',
      manufacturingDate: new Date(newMfgDate).toISOString(),
      expiryDate: new Date(newExpiryDate).toISOString(),
      storageRequirement: newStorage,
      status: 'available',
    });
    setCreateOpen(false);
    setNewBatchNumber('');
  };

  const openAdjustModal = (lot: InventoryLotRecord) => {
    setAdjustLot(lot);
    setAdjustQty(lot.currentQuantity);
    setAdjustQuarantined(lot.quarantinedQuantity);
    setAdjustStatus(lot.status);
  };

  const handleConfirmAdjust = async () => {
    if (!adjustLot) return;
    await updateLotMutation.mutateAsync({
      id: adjustLot._id,
      body: {
        currentQuantity: adjustQty,
        quarantinedQuantity: adjustQuarantined,
        status: adjustStatus,
      },
    });
    setAdjustLot(null);
  };

  const forecastMap = new Map(
    (forecastsQuery.data ?? []).map((f) => [`${f.facilityId}:${f.medicineId}`, f])
  );

  const lots = lotsQuery.data?.items ?? [];
  const filteredLots = lots.filter((l) => {
    const medName =
      typeof l.medicineId === 'object' ? `${l.medicineId.genericName} ${l.medicineId.sku}` : '';
    const matchesSearch =
      !search.trim() ||
      medName.toLowerCase().includes(search.toLowerCase()) ||
      l.batchNumber.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (!expiryFilter) return true;

    const daysLeft = Math.floor((new Date(l.expiryDate).getTime() - Date.now()) / 86_400_000);
    if (expiryFilter === 'expired') return daysLeft <= 0;
    if (expiryFilter === '30d') return daysLeft > 0 && daysLeft <= 30;
    if (expiryFilter === '90d') return daysLeft > 0 && daysLeft <= 90;
    return true;
  });

  const pagination = lotsQuery.data?.pagination;

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="Medicine Inventory"
        subtitle="Browse lot-level inventory, usable reserves, days of cover, and FEFO expiry status."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`p-1.5 rounded ${
                  viewMode === 'table' ? 'bg-teal-700 text-white' : 'text-navy-700 hover:bg-subtle'
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Compact grid view"
                className={`p-1.5 rounded ${
                  viewMode === 'grid' ? 'bg-teal-700 text-white' : 'text-navy-700 hover:bg-subtle'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
            {can('inventory:write') && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Receive Lot
              </button>
            )}
          </div>
        }
      />

      {/* Multi-Facet Filter Bar */}
      <div className="bg-surface border border-border rounded-lg p-4 shadow-sm flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search medicine name, SKU, or batch…"
          ariaLabel="Search inventory lots"
          className="flex-1 min-w-[220px]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-navy-600" aria-hidden="true" />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by lot status"
            className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="">All Stock Statuses</option>
            {LotStatusSchema.options.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value)}
            aria-label="Filter by expiry status"
            className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="">All Expiry Windows</option>
            <option value="expired">Expired</option>
            <option value="30d">Expiring ≤ 30d</option>
            <option value="90d">Expiring ≤ 90d</option>
          </select>

          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Rows per page"
            className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value={10}>10 / page</option>
            <option value={15}>15 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {lotsQuery.isLoading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : lotsQuery.error ? (
        <ErrorState
          message={
            lotsQuery.error instanceof Error ? lotsQuery.error.message : 'Failed to load lots'
          }
          onRetry={() => void lotsQuery.refetch()}
        />
      ) : filteredLots.length === 0 ? (
        <EmptyState
          title="No matching inventory lots"
          description="Try clearing your search or filters, or receive a new batch."
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredLots.map((lot) => {
            const medObj = typeof lot.medicineId === 'object' ? lot.medicineId : null;
            const facObj = typeof lot.facilityId === 'object' ? lot.facilityId : null;
            const usable = Math.max(
              0,
              lot.currentQuantity - lot.reservedQuantity - lot.quarantinedQuantity
            );
            const isExpired = new Date(lot.expiryDate).getTime() <= Date.now();

            return (
              <div
                key={lot._id}
                className="bg-surface border border-border rounded-lg p-4 shadow-sm space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {medObj ? (
                      <Link
                        to={`/inventory/medicine/${medObj._id}`}
                        className="text-sm font-semibold text-teal-700 hover:underline"
                      >
                        {medObj.genericName} {medObj.strength}
                      </Link>
                    ) : (
                      <span className="font-mono">{String(lot.medicineId)}</span>
                    )}
                    <div className="font-mono text-[11px] text-navy-600 mt-0.5">
                      Batch: {lot.batchNumber}
                    </div>
                  </div>
                  <StatusBadge
                    label={lot.status}
                    tone={lot.status === 'available' && !isExpired ? 'healthy' : 'critical'}
                  />
                </div>
                <div className="text-navy-700">
                  {facObj ? `${facObj.code} — ${facObj.name}` : String(lot.facilityId)}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
                  <div>
                    <div className="text-navy-600">Current</div>
                    <div className="font-semibold text-navy-950">{lot.currentQuantity}</div>
                  </div>
                  <div>
                    <div className="text-navy-600">Usable</div>
                    <div className="font-semibold text-teal-700">{usable}</div>
                  </div>
                  <div>
                    <div className="text-navy-600">Expires</div>
                    <div className={isExpired ? 'text-risk-critical font-semibold' : 'font-medium'}>
                      {new Date(lot.expiryDate).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subtle/60 border-b border-border text-navy-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine</th>
                  <th className="px-4 py-3 font-semibold">Facility</th>
                  <th className="px-4 py-3 font-semibold">Batch</th>
                  <th className="px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('currentQuantity')}
                      className="inline-flex items-center gap-1 hover:text-navy-950"
                    >
                      Total / Usable <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">Reserved</th>
                  <th className="px-4 py-3 font-semibold">Cover</th>
                  <th className="px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('expiryDate')}
                      className="inline-flex items-center gap-1 hover:text-navy-950"
                    >
                      Expiry <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {can('inventory:write') && (
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredLots.map((lot) => {
                  const medObj = typeof lot.medicineId === 'object' ? lot.medicineId : null;
                  const facObj = typeof lot.facilityId === 'object' ? lot.facilityId : null;
                  const medIdStr = medObj ? medObj._id : String(lot.medicineId);
                  const facIdStr = facObj ? facObj._id : String(lot.facilityId);
                  const fc = forecastMap.get(`${facIdStr}:${medIdStr}`);

                  const usable = Math.max(
                    0,
                    lot.currentQuantity - lot.reservedQuantity - lot.quarantinedQuantity
                  );
                  const isExpired = new Date(lot.expiryDate).getTime() <= Date.now();

                  return (
                    <tr key={lot._id} className="hover:bg-subtle/30">
                      <td className="px-4 py-3">
                        {medObj ? (
                          <Link
                            to={`/inventory/medicine/${medObj._id}`}
                            className="font-medium text-teal-700 hover:underline"
                          >
                            {medObj.genericName} {medObj.strength}
                          </Link>
                        ) : (
                          <span className="font-mono">{medIdStr}</span>
                        )}
                        {medObj && (
                          <div className="text-[11px] font-mono text-navy-600">{medObj.sku}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-navy-800">
                        {facObj ? (
                          <Link to={`/facilities/${facObj._id}`} className="hover:underline">
                            {facObj.code} — {facObj.name}
                          </Link>
                        ) : (
                          facIdStr
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-900">{lot.batchNumber}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-navy-950">{lot.currentQuantity}</span>{' '}
                        <span className="text-navy-600">({usable} usable)</span>
                      </td>
                      <td className="px-4 py-3 text-navy-700">{lot.reservedQuantity}</td>
                      <td className="px-4 py-3 font-medium">
                        {fc ? `${fc.simulation.daysOfCover}d` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={isExpired ? 'text-risk-critical font-semibold' : ''}>
                          {new Date(lot.expiryDate).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={lot.status}
                          tone={
                            lot.status === 'available' && !isExpired
                              ? 'healthy'
                              : lot.status === 'quarantined' || isExpired
                                ? 'critical'
                                : 'moderate'
                          }
                        />
                      </td>
                      {can('inventory:write') && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openAdjustModal(lot)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border text-navy-700 hover:bg-subtle"
                          >
                            <Edit3 className="h-3 w-3" /> Adjust
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-navy-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.totalItems} lots)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-2.5 py-1 rounded border border-border disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-border disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Receive Lot Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface border border-border rounded-lg shadow-lg max-w-lg w-full p-5 space-y-4">
            <h2 className="text-sm font-semibold text-navy-950">Receive New Inventory Lot</h2>
            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              {formError && (
                <div className="p-2 rounded bg-risk-criticalBg text-risk-critical">{formError}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Facility</label>
                  <select
                    required
                    value={newFacilityId}
                    onChange={(e) => setNewFacilityId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                  >
                    <option value="">Select facility…</option>
                    {facilitiesQuery.data?.items.map((f) => (
                      <option key={f._id} value={f._id}>
                        {f.code} — {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Medicine</label>
                  <select
                    required
                    value={newMedicineId}
                    onChange={(e) => setNewMedicineId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                  >
                    <option value="">Select medicine…</option>
                    {medicinesQuery.data?.items.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.genericName} {m.strength}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Batch Number</label>
                  <input
                    required
                    value={newBatchNumber}
                    onChange={(e) => setNewBatchNumber(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                    placeholder="BATCH-2026-01"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Manufacturing Date</label>
                  <input
                    type="date"
                    required
                    value={newMfgDate}
                    onChange={(e) => setNewMfgDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={newExpiryDate}
                    onChange={(e) => setNewExpiryDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Storage Requirement</label>
                <select
                  value={newStorage}
                  onChange={(e) => setNewStorage(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
                >
                  {StorageRequirementSchema.options.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3 py-1.5 border border-border rounded text-navy-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLotMutation.isPending}
                  className="px-3 py-1.5 bg-teal-700 text-white rounded hover:bg-teal-600 disabled:opacity-50"
                >
                  {createLotMutation.isPending ? 'Saving…' : 'Create Lot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Lot Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(adjustLot)}
        title={`Adjust Batch ${adjustLot?.batchNumber ?? ''}`}
        description="Confirm physical stock count, quarantine allocation, or status change. All adjustments are logged to the immutable audit trail."
        confirmLabel="Save Adjustment"
        loading={updateLotMutation.isPending}
        onConfirm={() => void handleConfirmAdjust()}
        onCancel={() => setAdjustLot(null)}
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Current Quantity</label>
            <input
              type="number"
              min={0}
              value={adjustQty}
              onChange={(e) => setAdjustQty(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Quarantined Quantity</label>
            <input
              type="number"
              min={0}
              value={adjustQuarantined}
              onChange={(e) => setAdjustQuarantined(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Lot Status</label>
            <select
              value={adjustStatus}
              onChange={(e) => setAdjustStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-border rounded bg-canvas"
            >
              {LotStatusSchema.options.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
