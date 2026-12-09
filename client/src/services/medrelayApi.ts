import { apiFetch, apiFetchWithMeta } from '../lib/apiClient';
import type {
  AuditEventRecord,
  ExpiryAnalysisResponse,
  FacilityRecord,
  ForecastView,
  HealthStatus,
  InventoryLotRecord,
  MedicineRecord,
  OperationalDecisionItem,
  PaginatedResult,
  ProcurementProposalRecord,
  ProcurementRecommendation,
  RedistributionResponse,
  TransferProposalRecord,
} from '../types/api';

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const medrelayApi = {
  getHealth: () => apiFetch<HealthStatus>('/health'),

  getDashboardSummary: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<{
      generatedAt: string;
      kpis: {
        evaluatedFacilityMedicines: number;
        criticalStockouts: number;
        highRiskStockouts: number;
        expiryValueAtRiskUsd: number;
        expiringWithin30DaysQuantity: number;
        feasibleRedistributions: number;
        procurementItemsRequired: number;
        topPriorityDecisions: number;
      };
      topDecisions: OperationalDecisionItem[];
    }>(`/api/v1/dashboard/summary${toQueryString(params)}`),

  getFacilities: async (params: {
    page?: number;
    limit?: number;
    operatingStatus?: string;
    facilityType?: string;
  } = {}): Promise<PaginatedResult<FacilityRecord>> => {
    const res = await apiFetchWithMeta<FacilityRecord[]>(
      `/api/v1/facilities${toQueryString(params)}`
    );
    return { items: res.data, pagination: res.pagination };
  },

  getMedicines: async (params: {
    page?: number;
    limit?: number;
    criticality?: string;
    storageRequirement?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {}): Promise<PaginatedResult<MedicineRecord>> => {
    const res = await apiFetchWithMeta<MedicineRecord[]>(
      `/api/v1/medicines${toQueryString(params)}`
    );
    return { items: res.data, pagination: res.pagination };
  },

  getMedicineById: (id: string) => apiFetch<MedicineRecord>(`/api/v1/medicines/${id}`),

  getInventoryLots: async (params: {
    page?: number;
    limit?: number;
    facilityId?: string;
    medicineId?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {}): Promise<PaginatedResult<InventoryLotRecord>> => {
    const res = await apiFetchWithMeta<InventoryLotRecord[]>(
      `/api/v1/inventory${toQueryString(params)}`
    );
    return { items: res.data, pagination: res.pagination };
  },

  createInventoryLot: (body: {
    facilityId: string;
    medicineId: string;
    batchNumber: string;
    initialQuantity: number;
    currentQuantity: number;
    reservedQuantity: number;
    quarantinedQuantity: number;
    unitOfMeasurement: string;
    manufacturingDate: string;
    expiryDate: string;
    storageRequirement: string;
    status: string;
  }) =>
    apiFetch<InventoryLotRecord>('/api/v1/inventory', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateInventoryLot: (
    id: string,
    body: {
      currentQuantity?: number;
      reservedQuantity?: number;
      quarantinedQuantity?: number;
      status?: string;
    }
  ) =>
    apiFetch<InventoryLotRecord>(`/api/v1/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  getForecasts: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<ForecastView[]>(`/api/v1/forecasts${toQueryString(params)}`),

  runForecasts: (body: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<{ generatedAt: string; snapshotCount: number; forecasts: ForecastView[] }>(
      '/api/v1/forecasts/run',
      { method: 'POST', body: JSON.stringify(body) }
    ),

  getExpiryAnalysis: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<ExpiryAnalysisResponse>(`/api/v1/expiry${toQueryString(params)}`),

  getRedistributionCandidates: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<RedistributionResponse>(
      `/api/v1/redistribution/candidates${toQueryString(params)}`
    ),

  createTransferProposal: (body: {
    medicineId: string;
    sourceFacilityId: string;
    destinationFacilityId: string;
    proposedQuantity: number;
    allocatedLots: Array<{
      lotId: string;
      batchNumber: string;
      quantity: number;
      expiryDate: string;
    }>;
    estimatedDistanceKm: number;
    estimatedTransitMinutes: number;
    travelTimeSource: 'google_routes' | 'simulated_haversine';
    donorPostTransferDaysOfCover: number;
    recipientPostTransferDaysOfCover: number;
    feasibilityScore: number;
    passedConstraints: string[];
    rejectedConstraints: string[];
    rationale: string;
    submitImmediately: boolean;
  }) =>
    apiFetch<TransferProposalRecord>('/api/v1/transfers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getTransferProposals: async (params: {
    page?: number;
    limit?: number;
    status?: string;
    facilityId?: string;
  } = {}): Promise<PaginatedResult<TransferProposalRecord>> => {
    const res = await apiFetchWithMeta<TransferProposalRecord[]>(
      `/api/v1/transfers${toQueryString(params)}`
    );
    return { items: res.data, pagination: res.pagination };
  },

  transitionTransferProposal: (
    id: string,
    action: 'submit' | 'approve' | 'reject' | 'fulfill' | 'cancel',
    reason?: string
  ) =>
    apiFetch<TransferProposalRecord>(`/api/v1/transfers/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getProcurementRecommendations: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<ProcurementRecommendation[]>(`/api/v1/procurement${toQueryString(params)}`),

  generateProcurementProposals: (body: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<{ createdCount: number; proposals: ProcurementProposalRecord[] }>(
      '/api/v1/procurement/generate',
      { method: 'POST', body: JSON.stringify(body) }
    ),

  getProcurementProposals: () =>
    apiFetch<ProcurementProposalRecord[]>('/api/v1/procurement/proposals'),

  updateProcurementProposalStatus: (
    id: string,
    status: 'approved' | 'rejected' | 'ordered' | 'fulfilled',
    reason?: string
  ) =>
    apiFetch<ProcurementProposalRecord>(`/api/v1/procurement/proposals/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  getDecisions: (params: { facilityId?: string; medicineId?: string } = {}) =>
    apiFetch<{ generatedAt: string; decisions: OperationalDecisionItem[] }>(
      `/api/v1/decisions${toQueryString(params)}`
    ),

  generateAIBrief: (body: { facilityId?: string; medicineId?: string; question: string }) =>
    apiFetch<{
      explanation: {
        headline: string;
        situation: string;
        rootCauses: string[];
        operationalImpact: string;
        recommendedActions: string[];
        evidenceSummary: string[];
        uncertainties: string[];
        confidenceExplanation: string;
      };
      source: 'gemini_ai' | 'deterministic_fallback';
      model: string;
      linkedDecisionIds: string[];
      generatedAt: string;
      fallbackReason?: string;
    }>('/api/v1/decisions/ai-brief', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getIntegrationDiagnostics: () =>
    apiFetch<{
      integrations: Array<{
        key: string;
        name: string;
        connected: boolean;
        mode: string;
        telemetry?: {
          lastSuccessAt: string | null;
          lastErrorAt: string | null;
          lastError: string | null;
          requestCount: number;
          cacheHits: number;
          cacheMisses: number;
        };
        engines?: Record<
          string,
          {
            lastSuccessAt: string | null;
            lastErrorAt: string | null;
            lastError: string | null;
            requestCount: number;
            cacheHits: number;
            cacheMisses: number;
          }
        >;
      }>;
    }>('/api/v1/integrations/status'),

  getTrafficIncidents: (params: {
    topLat: number;
    topLng: number;
    bottomLat: number;
    bottomLng: number;
  }) =>
    apiFetch<{
      incidents: Array<{
        incidentId: string;
        type: string;
        title: string;
        description: string;
        latitude: number;
        longitude: number;
        lastUpdated?: string;
      }>;
      available: boolean;
      warning?: string;
    }>(`/api/v1/integrations/maps/traffic${toQueryString(params)}`),

  getAuditEvents: async (params: {
    page?: number;
    limit?: number;
    resourceType?: string;
    facilityId?: string;
  } = {}): Promise<PaginatedResult<AuditEventRecord>> => {
    const res = await apiFetchWithMeta<AuditEventRecord[]>(
      `/api/v1/audit${toQueryString(params)}`
    );
    return { items: res.data, pagination: res.pagination };
  },

  getUsers: () =>
    apiFetch<
      Array<{
        _id: string;
        fullName: string;
        email: string;
        role: string;
        status: string;
        facilityIds: string[];
        lastLoginAt?: string;
        createdAt: string;
      }>
    >('/api/v1/users'),

  updateUser: (
    id: string,
    body: { role?: string; status?: string; facilityIds?: string[] }
  ) =>
    apiFetch(`/api/v1/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
};
