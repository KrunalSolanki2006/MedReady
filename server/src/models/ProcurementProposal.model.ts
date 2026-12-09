import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  ProcurementProposalStatusSchema,
  RiskLevelSchema,
  type ProcurementProposalStatus,
  type RiskLevel,
} from '@medrelay/shared';

export interface ProcurementProposalDocument extends Document {
  organisationId: Types.ObjectId;
  facilityId: Types.ObjectId;
  medicineId: Types.ObjectId;
  supplierId?: Types.ObjectId;
  recommendedQuantity: number;
  netShortfallAfterTransfers: number;
  currentUsableStock: number;
  projectedStockAtLeadTime: number;
  supplierLeadTimeDays: number;
  targetStock: number;
  estimatedShortageAvoided: number;
  estimatedCostUsd: number;
  urgency: RiskLevel;
  orderByDate: Date;
  expectedDeliveryDate: Date;
  rationale: string;
  status: ProcurementProposalStatus;
  createdByUserId?: Types.ObjectId;
  approvedByUserId?: Types.ObjectId;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ProcurementProposalSchema = new Schema<ProcurementProposalDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    recommendedQuantity: { type: Number, required: true, min: 1 },
    netShortfallAfterTransfers: { type: Number, required: true, min: 0 },
    currentUsableStock: { type: Number, default: 0, min: 0 },
    projectedStockAtLeadTime: { type: Number, default: 0, min: 0 },
    supplierLeadTimeDays: { type: Number, default: 1, min: 1 },
    targetStock: { type: Number, default: 0, min: 0 },
    estimatedShortageAvoided: { type: Number, default: 0, min: 0 },
    estimatedCostUsd: { type: Number, required: true, min: 0 },
    urgency: { type: String, required: true, enum: RiskLevelSchema.options },
    orderByDate: { type: Date, required: true },
    expectedDeliveryDate: { type: Date, required: true },
    rationale: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      required: true,
      enum: ProcurementProposalStatusSchema.options,
      default: 'recommended',
    },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
  },
  { timestamps: true }
);

ProcurementProposalSchema.index({ organisationId: 1, status: 1, urgency: 1 });
ProcurementProposalSchema.index({ organisationId: 1, facilityId: 1, medicineId: 1 });

export const ProcurementProposalModel = mongoose.model<ProcurementProposalDocument>(
  'ProcurementProposal',
  ProcurementProposalSchema
);
