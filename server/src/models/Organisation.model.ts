import mongoose, { Schema, type Document } from 'mongoose';

export interface OrganisationDocument extends Document {
  name: string;
  code: string;
  region: string;
  timezone: string;
  contactEmail: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const OrganisationSchema = new Schema<OrganisationDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    region: { type: String, required: true, trim: true, maxlength: 100 },
    timezone: { type: String, required: true, default: 'UTC', maxlength: 64 },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

OrganisationSchema.index({ code: 1 }, { unique: true });

export const OrganisationModel = mongoose.model<OrganisationDocument>(
  'Organisation',
  OrganisationSchema
);
