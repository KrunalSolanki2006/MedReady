import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { TransferProposalStatusSchema, type TransferProposalStatus } from '@medrelay/shared';

export interface AllocatedLotItem {
  lotId: Types.ObjectId;
  batchNumber: string;
  quantity: number;
  expiryDate: Date;
}

export interface TransferProposalDocument extends Document {
  organisationId: Types.ObjectId;
  medicineId: Types.ObjectId;
  sourceFacilityId: Types.ObjectId;
  destinationFacilityId: Types.ObjectId;
  proposedQuantity: number;
  allocatedLotIds: Types.ObjectId[];
  allocatedLots: AllocatedLotItem[];
  estimatedDistanceKm: number;
  estimatedTransitMinutes: number;
  travelTimeSource: 'google_routes' | 'simulated_haversine';
  routePolyline?: string;
  donorPostTransferDaysOfCover: number;
  recipientPostTransferDaysOfCover: number;
  feasibilityScore: number;
  passedConstraints: string[];
  rejectedConstraints: string[];
  rationale: string;
  status: TransferProposalStatus;
  version: number;
  idempotencyKey?: string;
  proposedByUserId: Types.ObjectId;
  reviewedByUserId?: Types.ObjectId;
  reviewedAt?: Date;
  reviewNotes?: string;
  fulfilledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TransferProposalSchema = new Schema<TransferProposalDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    sourceFacilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    destinationFacilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    proposedQuantity: { type: Number, required: true, min: 1 },
    allocatedLotIds: [{ type: Schema.Types.ObjectId, ref: 'InventoryLot' }],
    allocatedLots: [
      {
        lotId: { type: Schema.Types.ObjectId, ref: 'InventoryLot', required: true },
        batchNumber: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        expiryDate: { type: Date, required: true },
      },
    ],
    estimatedDistanceKm: { type: Number, required: true, min: 0 },
    estimatedTransitMinutes: { type: Number, required: true, min: 0 },
    travelTimeSource: {
      type: String,
      enum: ['google_routes', 'simulated_haversine'],
      default: 'simulated_haversine',
    },
    routePolyline: { type: String },
    donorPostTransferDaysOfCover: { type: Number, required: true, min: 0 },
    recipientPostTransferDaysOfCover: { type: Number, required: true, min: 0 },
    feasibilityScore: { type: Number, required: true, min: 0, max: 100 },
    passedConstraints: [{ type: String }],
    rejectedConstraints: [{ type: String }],
    rationale: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      required: true,
      enum: TransferProposalStatusSchema.options,
      default: 'pending_approval',
    },
    version: { type: Number, default: 1, min: 1 },
    idempotencyKey: { type: String, trim: true, maxlength: 128 },
    proposedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    reviewNotes: { type: String, trim: true, maxlength: 500 },
    fulfilledAt: { type: Date },
  },
  { timestamps: true }
);

TransferProposalSchema.index({ organisationId: 1, status: 1, createdAt: -1 });
TransferProposalSchema.index({ organisationId: 1, destinationFacilityId: 1, medicineId: 1 });
TransferProposalSchema.index({ organisationId: 1, sourceFacilityId: 1, status: 1 });
TransferProposalSchema.index(
  { organisationId: 1, idempotencyKey: 1 },
  { unique: true, sparse: true }
);

export const TransferProposalModel = mongoose.model<TransferProposalDocument>(
  'TransferProposal',
  TransferProposalSchema
);
