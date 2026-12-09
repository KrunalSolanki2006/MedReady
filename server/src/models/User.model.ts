import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  UserRoleSchema,
  UserStatusSchema,
  type UserRole,
  type UserStatus,
} from '@medrelay/shared';

export interface UserDocument extends Document {
  fullName: string;
  email: string;
  passwordHash?: string;
  passwordHistory: string[];
  role: UserRole;
  organisationId: Types.ObjectId;
  facilityIds: Types.ObjectId[];
  status: UserStatus;
  emailVerifiedAt?: Date;
  lastLoginAt?: Date;
  passwordChangedAt?: Date;
  failedLoginAttempts: number;
  lockUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDocument>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, select: false },
    passwordHistory: { type: [String], default: [], select: false },
    role: { type: String, required: true, enum: UserRoleSchema.options },
    organisationId: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true },
    facilityIds: [{ type: Schema.Types.ObjectId, ref: 'Facility' }],
    status: {
      type: String,
      required: true,
      enum: UserStatusSchema.options,
      default: 'INVITED',
    },
    emailVerifiedAt: { type: Date },
    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockUntil: { type: Date },
  },
  { timestamps: true }
);

UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ organisationId: 1, role: 1, status: 1 });
UserSchema.index({ organisationId: 1, facilityIds: 1 });

export const UserModel = mongoose.model<UserDocument>('User', UserSchema);
