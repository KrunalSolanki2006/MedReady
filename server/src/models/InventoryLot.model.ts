import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  LotStatusSchema,
  StorageRequirementSchema,
  type LotStatus,
  type StorageRequirement,
} from '@medrelay/shared';

export interface InventoryLotDocument extends Document {
  organisationId: Types.ObjectId;
  facilityId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchNumber: string;
  initialQuantity: number;
  currentQuantity: number;
  reservedQuantity: number;
  quarantinedQuantity: number;
  unitOfMeasurement: string;
  manufacturingDate: Date;
  expiryDate: Date;
  storageRequirement: StorageRequirement;
  status: LotStatus;
  supplierId?: Types.ObjectId;
  receivedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryLotSchema = new Schema<InventoryLotDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchNumber: { type: String, required: true, trim: true, maxlength: 80 },
    initialQuantity: { type: Number, required: true, min: 0 },
    currentQuantity: { type: Number, required: true, min: 0 },
    reservedQuantity: { type: Number, default: 0, min: 0 },
    quarantinedQuantity: { type: Number, default: 0, min: 0 },
    unitOfMeasurement: { type: String, required: true, trim: true, maxlength: 32 },
    manufacturingDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    storageRequirement: { type: String, required: true, enum: StorageRequirementSchema.options },
    status: {
      type: String,
      required: true,
      enum: LotStatusSchema.options,
      default: 'available',
    },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    receivedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

// FEFO (First-Expired, First-Out) and multi-facility lot lookup indexes
InventoryLotSchema.index({ organisationId: 1, facilityId: 1, medicineId: 1, expiryDate: 1 });
InventoryLotSchema.index({ organisationId: 1, status: 1, expiryDate: 1 });
InventoryLotSchema.index(
  { organisationId: 1, facilityId: 1, medicineId: 1, batchNumber: 1 },
  { unique: true }
);

export const InventoryLotModel = mongoose.model<InventoryLotDocument>(
  'InventoryLot',
  InventoryLotSchema
);
