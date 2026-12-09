import { z } from 'zod';
import { RiskLevelSchema, StorageRequirementSchema } from './enums.js';
import { ObjectIdStringSchema } from './models.js';

export const StockoutRiskAssessmentSchema = z.object({
  facilityId: ObjectIdStringSchema,
  facilityName: z.string(),
  medicineId: ObjectIdStringSchema,
  medicineName: z.string(),
  usableStock: z.number().nonnegative(),
  weightedDailyDemand: z.number().nonnegative(),
  daysOfCover: z.number().nonnegative(),
  predictedStockoutDate: z.string().datetime().nullable(),
  riskLevel: RiskLevelSchema,
  reasons: z.array(z.string()),
  inboundWithinLeadTime: z.number().nonnegative(),
});
export type StockoutRiskAssessment = z.infer<typeof StockoutRiskAssessmentSchema>;

export const ExpiryRiskAssessmentSchema = z.object({
  lotId: ObjectIdStringSchema,
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  batchNumber: z.string(),
  currentQuantity: z.number().nonnegative(),
  expiryDate: z.string().datetime(),
  daysToExpiry: z.number().int(),
  projectedConsumableBeforeExpiry: z.number().nonnegative(),
  projectedWasteQuantity: z.number().nonnegative(),
  estimatedValueAtRiskUsd: z.number().nonnegative(),
  riskLevel: RiskLevelSchema,
});
export type ExpiryRiskAssessment = z.infer<typeof ExpiryRiskAssessmentSchema>;

export const RedistributionCandidateSchema = z.object({
  sourceFacilityId: ObjectIdStringSchema,
  sourceFacilityName: z.string(),
  destinationFacilityId: ObjectIdStringSchema,
  destinationFacilityName: z.string(),
  medicineId: ObjectIdStringSchema,
  transferableSurplus: z.number().positive(),
  recommendedQuantity: z.number().positive(),
  donorPostTransferDaysOfCover: z.number().nonnegative(),
  recipientPostTransferDaysOfCover: z.number().nonnegative(),
  estimatedDistanceKm: z.number().nonnegative(),
  estimatedTransitMinutes: z.number().nonnegative(),
  coldChainCompatible: z.boolean(),
  storageRequirement: StorageRequirementSchema,
  feasibilityScore: z.number().min(0).max(100),
  blocksDonorShortage: z.literal(false),
});
export type RedistributionCandidate = z.infer<typeof RedistributionCandidateSchema>;

export const AIDecisionBriefRequestSchema = z.object({
  facilityId: ObjectIdStringSchema.optional(),
  medicineId: ObjectIdStringSchema.optional(),
  question: z.string().trim().min(5).max(500),
});
export type AIDecisionBriefRequest = z.infer<typeof AIDecisionBriefRequestSchema>;

export const AIDecisionBriefResponseSchema = z.object({
  summary: z.string(),
  riskAssessment: z.string(),
  recommendedActions: z.array(
    z.object({
      actionType: z.enum(['redistribute', 'procure', 'quarantine', 'monitor']),
      priority: RiskLevelSchema,
      description: z.string(),
      targetFacilityId: ObjectIdStringSchema.optional(),
      medicineId: ObjectIdStringSchema.optional(),
    })
  ),
  groundedFactsUsed: z.array(z.string()),
  generatedAt: z.string().datetime(),
  model: z.string(),
});
export type AIDecisionBriefResponse = z.infer<typeof AIDecisionBriefResponseSchema>;
