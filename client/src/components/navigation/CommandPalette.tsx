import { useEffect, useMemo, useState } from 'react';
import { Building2, Pill, Search, AlertTriangle, ArrowLeftRight, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  useFacilities,
  useForecasts,
  useMedicines,
  useTransferProposals,
} from '../../hooks/useMedRelayQueries';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  category: 'Medicine' | 'Facility' | 'Prediction' | 'Transfer';
  title: string;
  subtitle: string;
  to: string;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const medicinesQuery = useMedicines({ limit: 50 });
  const facilitiesQuery = useFacilities({ limit: 50 });
  const forecastsQuery = useForecasts();
  const transfersQuery = useTransferProposals({ limit: 25 });

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const m of medicinesQuery.data?.items ?? []) {
      if (
        !q ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.therapeuticCategory.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `med-${m._id}`,
          category: 'Medicine',
          title: `${m.genericName} ${m.strength}`,
          subtitle: `${m.sku} · ${m.dosageForm} · ${m.criticality}`,
          to: `/inventory/medicine/${m._id}`,
        });
      }
    }

    for (const f of facilitiesQuery.data?.items ?? []) {
      if (
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.address.city.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `fac-${f._id}`,
          category: 'Facility',
          title: f.name,
          subtitle: `${f.code} · ${f.address.city}, ${f.address.state}`,
          to: `/facilities/${f._id}`,
        });
      }
    }

    for (const fc of forecastsQuery.data ?? []) {
      if (
        (fc.simulation.riskLevel === 'critical' || fc.simulation.riskLevel === 'high') &&
        (!q ||
          fc.medicineName.toLowerCase().includes(q) ||
          fc.facilityName.toLowerCase().includes(q))
      ) {
        hits.push({
          id: `fc-${fc.facilityId}-${fc.medicineId}`,
          category: 'Prediction',
          title: `${fc.medicineName} @ ${fc.facilityName}`,
          subtitle: `${fc.simulation.riskLevel.toUpperCase()} · ${fc.simulation.daysOfCover}d cover`,
          to: '/stockout-intelligence',
        });
      }
    }

    for (const tp of transfersQuery.data?.items ?? []) {
      const medName =
        typeof tp.medicineId === 'object' ? tp.medicineId.genericName : String(tp.medicineId);
      if (!q || medName.toLowerCase().includes(q) || tp.status.toLowerCase().includes(q)) {
        hits.push({
          id: `tp-${tp._id}`,
          category: 'Transfer',
          title: `Transfer: ${medName} (${tp.proposedQuantity}u)`,
          subtitle: `Status: ${tp.status.replace('_', ' ')}`,
          to: '/approvals',
        });
      }
    }

    return hits.slice(0, 14);
  }, [
    query,
    medicinesQuery.data?.items,
    facilitiesQuery.data?.items,
    forecastsQuery.data,
    transfersQuery.data?.items,
  ]);

  if (!open) return null;

  const CategoryIcon = (cat: SearchHit['category']) => {
    switch (cat) {
      case 'Medicine':
        return <Pill className="h-4 w-4 text-teal-700" />;
      case 'Facility':
        return <Building2 className="h-4 w-4 text-navy-700" />;
      case 'Prediction':
        return <AlertTriangle className="h-4 w-4 text-risk-critical" />;
      case 'Transfer':
        return <ArrowLeftRight className="h-4 w-4 text-teal-700" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-navy-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search"
    >
      <div className="bg-surface border border-border rounded-lg shadow-xl max-w-xl w-full overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
          <Search className="h-4 w-4 text-navy-600 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search medicines, facilities, stockout alerts, transfers…"
            className="flex-1 text-sm bg-transparent text-navy-950 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded text-navy-600 hover:bg-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-border">
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs text-navy-600">
              No matching medicines, facilities, or proposals found.
            </div>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  navigate(hit.to);
                  onClose();
                }}
                className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-subtle/60 focus:bg-subtle focus:outline-none"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {CategoryIcon(hit.category)}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-navy-950 truncate">{hit.title}</div>
                    <div className="text-[11px] text-navy-600 truncate">{hit.subtitle}</div>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-canvas border border-border text-navy-700 shrink-0">
                  {hit.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
