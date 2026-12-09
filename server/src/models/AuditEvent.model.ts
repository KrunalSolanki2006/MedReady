import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  AuditOutcomeSchema,
  UserRoleSchema,
  type AuditOutcome,
  type UserRole,
} from '@medrelay/shared';

export interface AuditEventDocument extends Document {
  organisationId: Types.ObjectId;
  actorUserId?: Types.ObjectId;
  actorRole?: UserRole;
  action: string;
  resourceType: string;
  resourceId?: string;
  facilityId?: Types.ObjectId;
  outcome: AuditOutcome;
  ipAddress?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const AuditEventSchema = new Schema<AuditEventDocument>(
  {
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: { type: String, enum: UserRoleSchema.options },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    resourceType: { type: String, required: true, trim: true, maxlength: 80 },
    resourceId: { type: String, trim: true, maxlength: 120 },
    facilityId: { type: Schema.Types.ObjectId, ref: 'Facility' },
    outcome: { type: String, required: true, enum: AuditOutcomeSchema.options },
    ipAddress: { type: String, trim: true, maxlength: 64 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditEventSchema.index({ organisationId: 1, createdAt: -1 });
AuditEventSchema.index({ organisationId: 1, resourceType: 1, resourceId: 1, createdAt: -1 });
AuditEventSchema.index({ organisationId: 1, actorUserId: 1, createdAt: -1 });

export const AuditEventModel = mongoose.model<AuditEventDocument>('AuditEvent', AuditEventSchema);
