import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface DailyConsumptionDocument extends Document {
  organisationId: Types.ObjectId;
  facilityId: Types.ObjectId;
  medicineId: Types.ObjectId;
  date: Date;
  quantityDispensed: number;
  quantityWasted: number;
  patientEncounters: number;
  isOutlier: boolean;
  notes?: string;
  createdAt: Date;
}

const DailyConsumptionSchema = new Schema<DailyConsumptionDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    date: { type: Date, required: true },
    quantityDispensed: { type: Number, required: true, min: 0 },
    quantityWasted: { type: Number, default: 0, min: 0 },
    patientEncounters: { type: Number, default: 0, min: 0 },
    isOutlier: { type: Boolean, default: false },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

DailyConsumptionSchema.index(
  { organisationId: 1, facilityId: 1, medicineId: 1, date: -1 },
  { unique: true }
);

export const DailyConsumptionModel = mongoose.model<DailyConsumptionDocument>(
  'DailyConsumption',
  DailyConsumptionSchema
);
