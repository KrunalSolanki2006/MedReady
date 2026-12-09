import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { InboundShipmentStatusSchema, type InboundShipmentStatus } from '@medrelay/shared';

export interface InboundShipmentDocument extends Document {
  organisationId: Types.ObjectId;
  facilityId: Types.ObjectId;
  medicineId: Types.ObjectId;
  supplierId: Types.ObjectId;
  purchaseOrderRef: string;
  expectedQuantity: number;
  receivedQuantity: number;
  expectedArrivalDate: Date;
  actualArrivalDate?: Date;
  status: InboundShipmentStatus;
  coldChainCompliant: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InboundShipmentSchema = new Schema<InboundShipmentDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    purchaseOrderRef: { type: String, required: true, trim: true, maxlength: 80 },
    expectedQuantity: { type: Number, required: true, min: 1 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    expectedArrivalDate: { type: Date, required: true },
    actualArrivalDate: { type: Date },
    status: {
      type: String,
      required: true,
      enum: InboundShipmentStatusSchema.options,
      default: 'scheduled',
    },
    coldChainCompliant: { type: Boolean, default: true },
  },
  { timestamps: true }
);

InboundShipmentSchema.index({
  organisationId: 1,
  facilityId: 1,
  medicineId: 1,
  expectedArrivalDate: 1,
});
InboundShipmentSchema.index({ organisationId: 1, status: 1, expectedArrivalDate: 1 });

export const InboundShipmentModel = mongoose.model<InboundShipmentDocument>(
  'InboundShipment',
  InboundShipmentSchema
);
