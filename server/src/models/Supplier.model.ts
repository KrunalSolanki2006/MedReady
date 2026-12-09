import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { StorageRequirementSchema, type StorageRequirement } from '@medrelay/shared';

export interface SupplierDocument extends Document {
  organisationId: Types.ObjectId;
  name: string;
  code: string;
  contactEmail: string;
  contactPhone?: string;
  averageLeadTimeDays: number;
  reliabilityScore: number;
  supportedStorage: StorageRequirement[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierSchema = new Schema<SupplierDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true, maxlength: 40 },
    averageLeadTimeDays: { type: Number, required: true, min: 1, max: 120 },
    reliabilityScore: { type: Number, required: true, min: 0, max: 100, default: 95 },
    supportedStorage: {
      type: [String],
      required: true,
      enum: StorageRequirementSchema.options,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

SupplierSchema.index({ organisationId: 1, code: 1 }, { unique: true });
SupplierSchema.index({ organisationId: 1, isActive: 1 });

export const SupplierModel = mongoose.model<SupplierDocument>('Supplier', SupplierSchema);
