export type IntegrationKey =
  | 'gemini_ai'
  | 'google_routes'
  | 'serpapi_search'
  | 'serpapi_directions'
  | 'serpapi_traffic'
  | 'serpapi_autocomplete';

export interface IntegrationTelemetryEntry {
  key: IntegrationKey;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  requestCount: number;
  cacheHits: number;
  cacheMisses: number;
}

const telemetryMap = new Map<IntegrationKey, IntegrationTelemetryEntry>();

function getOrCreate(key: IntegrationKey): IntegrationTelemetryEntry {
  let entry = telemetryMap.get(key);
  if (!entry) {
    entry = {
      key,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastError: null,
      requestCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
    telemetryMap.set(key, entry);
  }
  return entry;
}

export const integrationTelemetry = {
  recordSuccess(key: IntegrationKey) {
    const e = getOrCreate(key);
    e.lastSuccessAt = new Date().toISOString();
    e.lastError = null;
    e.requestCount += 1;
  },
  recordError(key: IntegrationKey, message: string) {
    const e = getOrCreate(key);
    e.lastErrorAt = new Date().toISOString();
    e.lastError = message;
    e.requestCount += 1;
  },
  recordCacheHit(key: IntegrationKey) {
    const e = getOrCreate(key);
    e.cacheHits += 1;
  },
  recordCacheMiss(key: IntegrationKey) {
    const e = getOrCreate(key);
    e.cacheMisses += 1;
  },
  snapshot(): Record<IntegrationKey, IntegrationTelemetryEntry> {
    const keys: IntegrationKey[] = [
      'gemini_ai',
      'google_routes',
      'serpapi_search',
      'serpapi_directions',
      'serpapi_traffic',
      'serpapi_autocomplete',
    ];
    const result = {} as Record<IntegrationKey, IntegrationTelemetryEntry>;
    for (const k of keys) {
      result[k] = { ...getOrCreate(k) };
    }
    return result;
  },
};
