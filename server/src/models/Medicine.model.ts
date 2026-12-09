import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  DosageFormSchema,
  MedicineCriticalitySchema,
  StorageRequirementSchema,
  type DosageForm,
  type MedicineCriticality,
  type StorageRequirement,
} from '@medrelay/shared';

export interface MedicineDocument extends Document {
  organisationId: Types.ObjectId;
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
  createdAt: Date;
  updatedAt: Date;
}

const MedicineSchema = new Schema<MedicineDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
    genericName: { type: String, required: true, trim: true, maxlength: 160 },
    brandName: { type: String, trim: true, maxlength: 160 },
    strength: { type: String, required: true, trim: true, maxlength: 64 },
    dosageForm: { type: String, required: true, enum: DosageFormSchema.options },
    unit: { type: String, required: true, trim: true, maxlength: 32 },
    therapeuticCategory: { type: String, required: true, trim: true, maxlength: 120 },
    criticality: { type: String, required: true, enum: MedicineCriticalitySchema.options },
    storageRequirement: { type: String, required: true, enum: StorageRequirementSchema.options },
    reorderConfig: {
      safetyStockDays: { type: Number, required: true, min: 1 },
      reorderPointDays: { type: Number, required: true, min: 1 },
      targetStockDays: { type: Number, required: true, min: 1 },
      reviewPeriodDays: { type: Number, default: 7, min: 1 },
      minOrderQuantity: { type: Number, required: true, min: 1 },
      packSize: { type: Number, default: 1, min: 1 },
      leadTimeDays: { type: Number, required: true, min: 1 },
    },
    unitCostUsd: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

MedicineSchema.index({ organisationId: 1, sku: 1 }, { unique: true });
MedicineSchema.index({ organisationId: 1, criticality: 1, isActive: 1 });
MedicineSchema.index({ genericName: 'text', brandName: 'text', therapeuticCategory: 'text' });

export const MedicineModel = mongoose.model<MedicineDocument>('Medicine', MedicineSchema);
