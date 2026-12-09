import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  FacilityTypeSchema,
  OperatingStatusSchema,
  StorageRequirementSchema,
  type FacilityType,
  type OperatingStatus,
  type StorageRequirement,
} from '@medrelay/shared';

export interface FacilityDocument extends Document {
  organisationId: Types.ObjectId;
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
  coordinates: {
    latitude: number;
    longitude: number;
  };
  storageCapacity: {
    totalPallets: number;
    ambientUnits: number;
    coldChainUnits: number;
    controlledUnits: number;
    utilizationPercent: number;
  };
  supportedStorage: StorageRequirement[];
  leadTimeDaysDefault: number;
  createdAt: Date;
  updatedAt: Date;
}

const FacilitySchema = new Schema<FacilityDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    facilityType: { type: String, required: true, enum: FacilityTypeSchema.options },
    operatingStatus: {
      type: String,
      required: true,
      enum: OperatingStatusSchema.options,
      default: 'operational',
    },
    address: {
      line1: { type: String, required: true, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      postalCode: { type: String, required: true, trim: true },
      country: { type: String, required: true, trim: true },
    },
    coordinates: {
      latitude: { type: Number, required: true, min: -90, max: 90 },
      longitude: { type: Number, required: true, min: -180, max: 180 },
    },
    storageCapacity: {
      totalPallets: { type: Number, required: true, min: 0 },
      ambientUnits: { type: Number, default: 0, min: 0 },
      coldChainUnits: { type: Number, default: 0, min: 0 },
      controlledUnits: { type: Number, default: 0, min: 0 },
      utilizationPercent: { type: Number, default: 0, min: 0, max: 100 },
    },
    supportedStorage: {
      type: [String],
      required: true,
      enum: StorageRequirementSchema.options,
    },
    leadTimeDaysDefault: { type: Number, default: 3, min: 0, max: 90 },
  },
  { timestamps: true }
);

FacilitySchema.index({ organisationId: 1, code: 1 }, { unique: true });
FacilitySchema.index({ organisationId: 1, operatingStatus: 1, facilityType: 1 });

export const FacilityModel = mongoose.model<FacilityDocument>('Facility', FacilitySchema);
