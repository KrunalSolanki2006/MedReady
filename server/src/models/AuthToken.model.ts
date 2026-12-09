import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type AuthTokenType = 'invitation' | 'password_reset';

export interface AuthTokenDocument extends Document {
  userId: Types.ObjectId;
  email: string;
  tokenHash: string;
  type: AuthTokenType;
  expiresAt: Date;
  consumedAt?: Date;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
}

const AuthTokenSchema = new Schema<AuthTokenDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    tokenHash: { type: String, required: true },
    type: { type: String, required: true, enum: ['invitation', 'password_reset'] },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuthTokenSchema.index({ tokenHash: 1, type: 1 }, { unique: true });
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
AuthTokenSchema.index({ userId: 1, type: 1, consumedAt: 1 });

export const AuthTokenModel = mongoose.model<AuthTokenDocument>('AuthToken', AuthTokenSchema);
