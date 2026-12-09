import { z } from 'zod';

export const UserRoleSchema = z.enum([
  'SUPER_ADMIN',
  'NETWORK_ADMIN',
  'FACILITY_ADMIN',
  'INVENTORY_MANAGER',
  'SUPPLY_REVIEWER',
  'VIEWER',
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const UserStatusSchema = z.enum(['INVITED', 'ACTIVE', 'LOCKED', 'DISABLED']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const FacilityTypeSchema = z.enum([
  'tertiary_hospital',
  'district_hospital',
  'community_clinic',
  'central_depot',
  'mobile_unit',
]);
export type FacilityType = z.infer<typeof FacilityTypeSchema>;

export const OperatingStatusSchema = z.enum([
  'operational',
  'limited_capacity',
  'maintenance',
  'offline',
]);
export type OperatingStatus = z.infer<typeof OperatingStatusSchema>;

export const StorageRequirementSchema = z.enum([
  'ambient',
  'cool_8_to_15c',
  'cold_chain_2_to_8c',
  'frozen_minus_20c',
  'ultra_cold_minus_70c',
  'controlled_substance',
]);
export type StorageRequirement = z.infer<typeof StorageRequirementSchema>;

export const DosageFormSchema = z.enum([
  'tablet',
  'capsule',
  'injection_vial',
  'iv_bag',
  'syrup',
  'inhaler',
  'ointment',
  'drops',
  'suppository',
  'kit',
]);
export type DosageForm = z.infer<typeof DosageFormSchema>;

export const MedicineCriticalitySchema = z.enum([
  'life_saving',
  'essential',
  'important',
  'standard',
]);
export type MedicineCriticality = z.infer<typeof MedicineCriticalitySchema>;

export const LotStatusSchema = z.enum([
  'available',
  'reserved',
  'quarantined',
  'expired',
  'depleted',
  'recalled',
]);
export type LotStatus = z.infer<typeof LotStatusSchema>;

export const RiskLevelSchema = z.enum(['critical', 'high', 'moderate', 'low', 'healthy']);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const InboundShipmentStatusSchema = z.enum([
  'scheduled',
  'in_transit',
  'customs_hold',
  'arrived',
  'received',
  'cancelled',
]);
export type InboundShipmentStatus = z.infer<typeof InboundShipmentStatusSchema>;

export const TransferProposalStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'in_transit',
  'fulfilled',
  'cancelled',
]);
export type TransferProposalStatus = z.infer<typeof TransferProposalStatusSchema>;

export const ProcurementProposalStatusSchema = z.enum([
  'recommended',
  'pending_approval',
  'approved',
  'ordered',
  'partially_received',
  'fulfilled',
  'rejected',
]);
export type ProcurementProposalStatus = z.infer<typeof ProcurementProposalStatusSchema>;

export const AuditOutcomeSchema = z.enum(['success', 'denied', 'failure']);
export type AuditOutcome = z.infer<typeof AuditOutcomeSchema>;
