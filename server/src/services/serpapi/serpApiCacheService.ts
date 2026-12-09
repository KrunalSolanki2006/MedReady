import crypto from 'node:crypto';
import { isDatabaseConnected } from '../../config/database.js';
import {
  integrationTelemetry,
  type IntegrationKey,
} from '../../integrations/integrationTelemetry.js';
import { SerpApiCacheModel, type SerpApiEngineType } from '../../models/SerpApiCache.model.js';

const ENGINE_TELEMETRY_KEY: Record<SerpApiEngineType, IntegrationKey> = {
  google_maps: 'serpapi_search',
  google_maps_directions: 'serpapi_directions',
  google_maps_traffic: 'serpapi_traffic',
  google_maps_autocomplete: 'serpapi_autocomplete',
};

// In-memory fallback cache when MongoDB is unavailable (e.g. unit tests)
const memoryCache = new Map<string, { payload: unknown; expiresAt: number }>();

export function buildSerpCacheKey(
  engine: SerpApiEngineType,
  params: Record<string, string | number | undefined>
): string {
  const sortedEntries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  const raw = `${engine}:${JSON.stringify(sortedEntries)}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function getCachedSerpResponse<T>(
  engine: SerpApiEngineType,
  cacheKey: string
): Promise<T | null> {
  const telemetryKey = ENGINE_TELEMETRY_KEY[engine];
  const now = Date.now();

  const mem = memoryCache.get(cacheKey);
  if (mem && mem.expiresAt > now) {
    integrationTelemetry.recordCacheHit(telemetryKey);
    return mem.payload as T;
  }

  if (isDatabaseConnected()) {
    const doc = await SerpApiCacheModel.findOne({
      cacheKey,
      engine,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (doc) {
      integrationTelemetry.recordCacheHit(telemetryKey);
      memoryCache.set(cacheKey, {
        payload: doc.payload,
        expiresAt: new Date(doc.expiresAt).getTime(),
      });
      return doc.payload as T;
    }
  }

  integrationTelemetry.recordCacheMiss(telemetryKey);
  return null;
}

export async function setCachedSerpResponse<T>(
  engine: SerpApiEngineType,
  cacheKey: string,
  payload: T,
  ttlMinutes: number
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  memoryCache.set(cacheKey, { payload, expiresAt: expiresAt.getTime() });

  if (isDatabaseConnected()) {
    await SerpApiCacheModel.findOneAndUpdate(
      { cacheKey },
      {
        $set: {
          engine,
          payload,
          expiresAt,
        },
      },
      { upsert: true }
    );
  }
}

export function clearMemorySerpCache(): void {
  memoryCache.clear();
}
