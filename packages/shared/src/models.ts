import { z } from 'zod';
import {
  AuditOutcomeSchema,
  DosageFormSchema,
  FacilityTypeSchema,
  InboundShipmentStatusSchema,
  LotStatusSchema,
  MedicineCriticalitySchema,
  OperatingStatusSchema,
  ProcurementProposalStatusSchema,
  RiskLevelSchema,
  StorageRequirementSchema,
  TransferProposalStatusSchema,
  UserRoleSchema,
  UserStatusSchema,
} from './enums.js';

export const ObjectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, 'Invalid MongoDB ObjectId');

export const GeoCoordinateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const AddressSchema = z.object({
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(1).max(30),
  country: z.string().trim().min(2).max(100),
});

export const OrganisationSchema = z.object({
  id: ObjectIdStringSchema,
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(32),
  region: z.string().trim().min(2).max(100),
  timezone: z.string().trim().min(2).max(64).default('UTC'),
  contactEmail: z.string().email(),
  isActive: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Organisation = z.infer<typeof OrganisationSchema>;

export const PasswordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const UserSchema = z.object({
  id: ObjectIdStringSchema,
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email().toLowerCase(),
  role: UserRoleSchema,
  organisationId: ObjectIdStringSchema,
  facilityIds: z.array(ObjectIdStringSchema).default([]),
  status: UserStatusSchema.default('INVITED'),
  emailVerifiedAt: z.string().datetime().optional(),
  lastLoginAt: z.string().datetime().optional(),
  passwordChangedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const StorageCapacitySchema = z.object({
  totalPallets: z.number().nonnegative(),
  ambientUnits: z.number().nonnegative().default(0),
  coldChainUnits: z.number().nonnegative().default(0),
  controlledUnits: z.number().nonnegative().default(0),
  utilizationPercent: z.number().min(0).max(100).default(0),
});

export const FacilitySchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(32),
  facilityType: FacilityTypeSchema,
  operatingStatus: OperatingStatusSchema,
  address: AddressSchema,
  coordinates: GeoCoordinateSchema,
  storageCapacity: StorageCapacitySchema,
  supportedStorage: z.array(StorageRequirementSchema).min(1),
  leadTimeDaysDefault: z.number().int().min(0).max(90).default(3),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Facility = z.infer<typeof FacilitySchema>;

export const ReorderConfigSchema = z.object({
  safetyStockDays: z.number().int().min(1).max(180),
  reorderPointDays: z.number().int().min(1).max(180),
  targetStockDays: z.number().int().min(1).max(365),
  reviewPeriodDays: z.number().int().min(1).max(90).default(7),
  minOrderQuantity: z.number().int().positive(),
  packSize: z.number().int().positive().default(1),
  leadTimeDays: z.number().int().min(1).max(120),
});

export const MedicineSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  sku: z.string().trim().min(2).max(64),
  genericName: z.string().trim().min(2).max(160),
  brandName: z.string().trim().max(160).optional(),
  strength: z.string().trim().min(1).max(64),
  dosageForm: DosageFormSchema,
  unit: z.string().trim().min(1).max(32),
  therapeuticCategory: z.string().trim().min(2).max(120),
  criticality: MedicineCriticalitySchema,
  storageRequirement: StorageRequirementSchema,
  reorderConfig: ReorderConfigSchema,
  unitCostUsd: z.number().nonnegative().default(0),
  isActive: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Medicine = z.infer<typeof MedicineSchema>;

export const InventoryLotSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  batchNumber: z.string().trim().min(1).max(80),
  initialQuantity: z.number().nonnegative(),
  currentQuantity: z.number().nonnegative(),
  reservedQuantity: z.number().nonnegative().default(0),
  quarantinedQuantity: z.number().nonnegative().default(0),
  unitOfMeasurement: z.string().trim().min(1).max(32),
  manufacturingDate: z.string().datetime(),
  expiryDate: z.string().datetime(),
  storageRequirement: StorageRequirementSchema,
  status: LotStatusSchema,
  supplierId: ObjectIdStringSchema.optional(),
  receivedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type InventoryLot = z.infer<typeof InventoryLotSchema>;

export const DailyConsumptionSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  date: z.string().datetime(),
  quantityDispensed: z.number().nonnegative(),
  quantityWasted: z.number().nonnegative().default(0),
  patientEncounters: z.number().int().nonnegative().default(0),
  isOutlier: z.boolean().default(false),
  notes: z.string().trim().max(300).optional(),
  createdAt: z.string().datetime(),
});
export type DailyConsumption = z.infer<typeof DailyConsumptionSchema>;

export const SupplierSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(32),
  contactEmail: z.string().email(),
  contactPhone: z.string().trim().max(40).optional(),
  averageLeadTimeDays: z.number().int().min(1).max(120),
  reliabilityScore: z.number().min(0).max(100),
  supportedStorage: z.array(StorageRequirementSchema).min(1),
  isActive: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Supplier = z.infer<typeof SupplierSchema>;

export const InboundShipmentSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  supplierId: ObjectIdStringSchema,
  purchaseOrderRef: z.string().trim().min(1).max(80),
  expectedQuantity: z.number().positive(),
  receivedQuantity: z.number().nonnegative().default(0),
  expectedArrivalDate: z.string().datetime(),
  actualArrivalDate: z.string().datetime().optional(),
  status: InboundShipmentStatusSchema,
  coldChainCompliant: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type InboundShipment = z.infer<typeof InboundShipmentSchema>;

export const TransferProposalSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  sourceFacilityId: ObjectIdStringSchema,
  destinationFacilityId: ObjectIdStringSchema,
  proposedQuantity: z.number().positive(),
  allocatedLotIds: z.array(ObjectIdStringSchema).default([]),
  estimatedDistanceKm: z.number().nonnegative(),
  estimatedTransitMinutes: z.number().nonnegative(),
  routePolyline: z.string().optional(),
  donorPostTransferDaysOfCover: z.number().nonnegative(),
  recipientPostTransferDaysOfCover: z.number().nonnegative(),
  feasibilityScore: z.number().min(0).max(100),
  rationale: z.string().trim().min(1).max(1000),
  status: TransferProposalStatusSchema,
  proposedByUserId: ObjectIdStringSchema,
  reviewedByUserId: ObjectIdStringSchema.optional(),
  reviewedAt: z.string().datetime().optional(),
  reviewNotes: z.string().trim().max(500).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type TransferProposal = z.infer<typeof TransferProposalSchema>;

export const ProcurementProposalSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  supplierId: ObjectIdStringSchema.optional(),
  recommendedQuantity: z.number().positive(),
  netShortfallAfterTransfers: z.number().nonnegative(),
  estimatedCostUsd: z.number().nonnegative(),
  urgency: RiskLevelSchema,
  orderByDate: z.string().datetime(),
  expectedDeliveryDate: z.string().datetime(),
  rationale: z.string().trim().min(1).max(1000),
  status: ProcurementProposalStatusSchema,
  createdByUserId: ObjectIdStringSchema.optional(),
  approvedByUserId: ObjectIdStringSchema.optional(),
  approvedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProcurementProposal = z.infer<typeof ProcurementProposalSchema>;

export const ForecastSnapshotSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  computedAt: z.string().datetime(),
  usableStock: z.number().nonnegative(),
  reservedStock: z.number().nonnegative(),
  quarantinedStock: z.number().nonnegative(),
  expiringWithin30Days: z.number().nonnegative(),
  avgDailyConsumption7d: z.number().nonnegative(),
  avgDailyConsumption30d: z.number().nonnegative(),
  weightedDailyDemand: z.number().nonnegative(),
  daysOfCover: z.number().nonnegative(),
  predictedStockoutDate: z.string().datetime().nullable(),
  riskLevel: RiskLevelSchema,
  primaryDrivers: z.array(z.string()).default([]),
  inboundWithinLeadTime: z.number().nonnegative().default(0),
});
export type ForecastSnapshot = z.infer<typeof ForecastSnapshotSchema>;

export const AuditEventSchema = z.object({
  id: ObjectIdStringSchema,
  organisationId: ObjectIdStringSchema,
  actorUserId: ObjectIdStringSchema.optional(),
  actorRole: UserRoleSchema.optional(),
  action: z.string().trim().min(1).max(120),
  resourceType: z.string().trim().min(1).max(80),
  resourceId: z.string().trim().max(120).optional(),
  facilityId: ObjectIdStringSchema.optional(),
  outcome: AuditOutcomeSchema,
  ipAddress: z.string().trim().max(64).optional(),
  metadata: z.record(z.unknown()).default({}),
  createdAt: z.string().datetime(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;
