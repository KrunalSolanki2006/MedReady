import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { RiskLevelSchema, type RiskLevel } from '@medrelay/shared';

export interface ForecastSnapshotDocument extends Document {
  organisationId: Types.ObjectId;
  facilityId: Types.ObjectId;
  medicineId: Types.ObjectId;
  computedAt: Date;
  usableStock: number;
  reservedStock: number;
  quarantinedStock: number;
  expiringWithin30Days: number;
  avgDailyConsumption7d: number;
  avgDailyConsumption30d: number;
  weightedDailyDemand: number;
  daysOfCover: number;
  predictedStockoutDate: Date | null;
  expectedShortageQuantity: number;
  riskLevel: RiskLevel;
  confidence: 'high' | 'medium' | 'low';
  forecastMethod: string;
  explanation: string;
  primaryDrivers: string[];
  inboundWithinLeadTime: number;
}

const ForecastSnapshotSchema = new Schema<ForecastSnapshotDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    computedAt: { type: Date, required: true, default: Date.now },
    usableStock: { type: Number, required: true, min: 0 },
    reservedStock: { type: Number, required: true, min: 0 },
    quarantinedStock: { type: Number, required: true, min: 0 },
    expiringWithin30Days: { type: Number, required: true, min: 0 },
    avgDailyConsumption7d: { type: Number, required: true, min: 0 },
    avgDailyConsumption30d: { type: Number, required: true, min: 0 },
    weightedDailyDemand: { type: Number, required: true, min: 0 },
    daysOfCover: { type: Number, required: true, min: 0 },
    predictedStockoutDate: { type: Date, default: null },
    expectedShortageQuantity: { type: Number, default: 0, min: 0 },
    riskLevel: { type: String, required: true, enum: RiskLevelSchema.options },
    confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    forecastMethod: { type: String, default: 'weighted_moving_average' },
    explanation: { type: String, default: '' },
    primaryDrivers: [{ type: String }],
    inboundWithinLeadTime: { type: Number, default: 0, min: 0 },
  },
  { timestamps: false }
);

ForecastSnapshotSchema.index({
  organisationId: 1,
  facilityId: 1,
  medicineId: 1,
  computedAt: -1,
});
ForecastSnapshotSchema.index({ organisationId: 1, riskLevel: 1, computedAt: -1 });

export const ForecastSnapshotModel = mongoose.model<ForecastSnapshotDocument>(
  'ForecastSnapshot',
  ForecastSnapshotSchema
);
