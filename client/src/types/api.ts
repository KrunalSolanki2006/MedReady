import type {
  DosageForm,
  FacilityType,
  LotStatus,
  MedicineCriticality,
  OperatingStatus,
  PaginationMeta,
  Permission,
  RiskLevel,
  StorageRequirement,
  TransferProposalStatus,
  UserRole,
} from '@medrelay/shared';

export interface AuthPrincipal {
  userId: string;
  fullName: string;
  email: string;
  role: UserRole;
  organisationId: string;
  facilityIds: string[];
  status?: string;
  lastLoginAt?: string;
  permissions: readonly Permission[];
}

export interface HealthStatus {
  service: string;
  status: string;
  uptimeSeconds: number;
  database: { connected: boolean };
  integrations: {
    mongodbConfigured: boolean;
    sessionAuthConfigured: boolean;
    smtpConfigured: boolean;
    geminiConfigured: boolean;
    serpApiConfigured?: boolean;
    googleMapsRoutesConfigured: boolean;
    cloudLoggingEnabled: boolean;
  };
}

export interface FacilityRecord {
  _id: string;
  organisationId: string;
  name: string;
  code: string;
  facilityType: FacilityType;
  operatingStatus: OperatingStatus;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  coordinates: { latitude: number; longitude: number };
  storageCapacity: {
    totalPallets: number;
    ambientUnits: number;
    coldChainUnits: number;
    controlledUnits: number;
    utilizationPercent: number;
  };
  supportedStorage: StorageRequirement[];
  leadTimeDaysDefault: number;
}

export interface MedicineRecord {
  _id: string;
  organisationId: string;
  sku: string;
  genericName: string;
  brandName?: string;
  strength: string;
  dosageForm: DosageForm;
  unit: string;
  therapeuticCategory: string;
  criticality: MedicineCriticality;
  storageRequirement: StorageRequirement;
  reorderConfig: {
    safetyStockDays: number;
    reorderPointDays: number;
    targetStockDays: number;
    reviewPeriodDays: number;
    minOrderQuantity: number;
    packSize: number;
    leadTimeDays: number;
  };
  unitCostUsd: number;
  isActive: boolean;
}

export interface InventoryLotRecord {
  _id: string;
  facilityId: string | { _id: string; name: string; code: string };
  medicineId: string | { _id: string; genericName: string; strength: string; sku: string };
  batchNumber: string;
  initialQuantity: number;
  currentQuantity: number;
  reservedQuantity: number;
  quarantinedQuantity: number;
  unitOfMeasurement: string;
  manufacturingDate: string;
  expiryDate: string;
  storageRequirement: StorageRequirement;
  status: LotStatus;
}

export interface DailyStockProjection {
  dayIndex: number;
  date: string;
  openingStock: number;
  inboundApplied: number;
  expiredRemoved: number;
  consumed: number;
  closingStock: number;
  unmetDemand: number;
}

export interface ForecastView {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  criticality: MedicineCriticality;
  forecastDailyDemand: number;
  avg7d: number;
  avg30d: number;
  confidence: 'high' | 'medium' | 'low';
  forecastMethod: string;
  incompleteDataDetected: boolean;
  spikeAlerts: string[];
  simulation: {
    currentUsableStock: number;
    reservedStock: number;
    quarantinedStock: number;
    expiringWithin30Days: number;
    inboundWithinLeadTime: number;
    daysOfCover: number;
    expectedStockoutDate: string | null;
    expectedShortageQuantity: number;
    riskLevel: RiskLevel;
    projectedSeries: DailyStockProjection[];
    explanation: string;
    primaryDrivers: string[];
  };
}

export interface ExpiryLotAnalysis {
  lotId: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  currentQuantity: number;
  usableQuantity: number;
  expiryDate: string;
  daysToExpiry: number;
  bucket:
    | 'expired'
    | 'within_7_days'
    | 'within_30_days'
    | 'within_60_days'
    | 'within_90_days'
    | 'beyond_90_days';
  projectedConsumableBeforeExpiry: number;
  projectedUnusedBeforeExpiry: number;
  estimatedValueAtRiskUsd: number;
  riskLevel: RiskLevel;
  redistributionEligible: boolean;
  recommendedActions: string[];
  explanation: string;
}

export interface ExpiryAnalysisResponse {
  summary: {
    alreadyExpiredQuantity: number;
    expiringWithin7DaysQuantity: number;
    expiringWithin30DaysQuantity: number;
    expiringWithin60DaysQuantity: number;
    expiringWithin90DaysQuantity: number;
    totalProjectedWasteQuantity: number;
    totalValueAtRiskUsd: number;
  };
  lots: ExpiryLotAnalysis[];
}

export interface RedistributionCandidate {
  donorFacilityId: string;
  donorFacilityName: string;
  recipientFacilityId: string;
  recipientFacilityName: string;
  medicineId: string;
  medicineName: string;
  recommendedQuantity: number;
  allocatedLots: Array<{
    lotId: string;
    batchNumber: string;
    quantity: number;
    expiryDate: string;
  }>;
  estimatedDistanceKm: number;
  estimatedTransitMinutes: number;
  estimatedArrivalDate: string;
  travelTimeSource: 'google_routes' | 'simulated_haversine';
  donorPostTransferDaysOfCover: number;
  recipientPostTransferDaysOfCover: number;
  recipientShortageReduction: number;
  donorProjectedRemainingStock: number;
  expiryWasteAvoided: number;
  recommendationScore: number;
  passedConstraints: string[];
  rejectedConstraints: string[];
  explanation: string;
}

export interface RedistributionResponse {
  recommendations: RedistributionCandidate[];
  rejectedCandidates: Array<{
    donorFacilityId: string;
    donorFacilityName: string;
    recipientFacilityId: string;
    recipientFacilityName: string;
    medicineId: string;
    medicineName: string;
    rejectedConstraints: string[];
    passedConstraints: string[];
  }>;
}

export interface ProcurementRecommendation {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  recommendedQuantity: number;
  recommendedQuantityBeforeRedistribution: number;
  netShortfallAfterTransfers: number;
  resolvedByRedistribution: boolean;
  currentUsableStock: number;
  projectedStockAtLeadTime: number;
  supplierLeadTimeDays: number;
  targetStock: number;
  suggestedOrderDate: string;
  expectedDeliveryDate: string;
  estimatedShortageAvoided: number;
  estimatedCostUsd: number;
  urgency: RiskLevel;
  reason: string;
}

export interface OperationalDecisionItem {
  id: string;
  category: 'redistribution' | 'procurement' | 'expiry_mitigation' | 'stockout_alert';
  priority: RiskLevel;
  priorityScore: number;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  what: string;
  why: string;
  impact: string;
  action: string;
  evidence: Record<string, string | number | boolean | null>;
}

export interface TransferProposalRecord {
  _id: string;
  medicineId: string | { _id: string; genericName: string; strength: string; sku: string };
  sourceFacilityId: string | { _id: string; name: string; code: string };
  destinationFacilityId: string | { _id: string; name: string; code: string };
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
  status: TransferProposalStatus;
  version: number;
  reviewNotes?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementProposalRecord {
  _id: string;
  facilityId: string | { _id: string; name: string; code: string };
  medicineId: string | { _id: string; genericName: string; strength: string; sku: string };
  recommendedQuantity: number;
  netShortfallAfterTransfers: number;
  currentUsableStock: number;
  projectedStockAtLeadTime: number;
  supplierLeadTimeDays: number;
  targetStock: number;
  estimatedShortageAvoided: number;
  estimatedCostUsd: number;
  urgency: RiskLevel;
  orderByDate: string;
  expectedDeliveryDate: string;
  rationale: string;
  status: string;
  createdAt: string;
}

export interface AuditEventRecord {
  _id: string;
  actorUserId?: string;
  actorRole?: UserRole;
  action: string;
  resourceType: string;
  resourceId?: string;
  facilityId?: string;
  outcome: 'success' | 'denied' | 'failure';
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination?: PaginationMeta;
}
