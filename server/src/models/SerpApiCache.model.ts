import mongoose, { Schema, type Document } from 'mongoose';

export type SerpApiEngineType =
  | 'google_maps'
  | 'google_maps_directions'
  | 'google_maps_traffic'
  | 'google_maps_autocomplete';

export interface SerpApiCacheDocument extends Document {
  cacheKey: string;
  engine: SerpApiEngineType;
  payload: unknown;
  expiresAt: Date;
  createdAt: Date;
}

const SerpApiCacheSchema = new Schema<SerpApiCacheDocument>(
  {
    cacheKey: { type: String, required: true },
    engine: {
      type: String,
      required: true,
      enum: [
        'google_maps',
        'google_maps_directions',
        'google_maps_traffic',
        'google_maps_autocomplete',
      ],
    },
    payload: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SerpApiCacheSchema.index({ cacheKey: 1 }, { unique: true });
SerpApiCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SerpApiCacheModel = mongoose.model<SerpApiCacheDocument>(
  'SerpApiCache',
  SerpApiCacheSchema
);
