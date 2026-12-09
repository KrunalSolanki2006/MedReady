import type { ZodType } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import {
  integrationTelemetry,
  type IntegrationKey,
} from '../../integrations/integrationTelemetry.js';
import type { SerpApiEngineType } from '../../models/SerpApiCache.model.js';
import { ExternalServiceNotConfiguredError } from '../../utils/errors.js';

const ENGINE_TELEMETRY_KEY: Record<SerpApiEngineType, IntegrationKey> = {
  google_maps: 'serpapi_search',
  google_maps_directions: 'serpapi_directions',
  google_maps_traffic: 'serpapi_traffic',
  google_maps_autocomplete: 'serpapi_autocomplete',
};

// Simple concurrency limiter (max 2 concurrent SerpAPI requests)
let activeRequests = 0;
const waitQueue: Array<() => void> = [];

async function acquireSlot(): Promise<void> {
  if (activeRequests < 2) {
    activeRequests += 1;
    return;
  }
  await new Promise<void>((resolve) => waitQueue.push(resolve));
  activeRequests += 1;
}

function releaseSlot(): void {
  activeRequests = Math.max(0, activeRequests - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export async function callSerpApi<T>(params: {
  engine: SerpApiEngineType;
  query: Record<string, string | number | undefined>;
  schema: ZodType<T>;
  maxRetries?: number;
}): Promise<T> {
  if (!env.SERPAPI_API_KEY) {
    throw new ExternalServiceNotConfiguredError('SerpAPI', ['SERPAPI_API_KEY']);
  }

  const telemetryKey = ENGINE_TELEMETRY_KEY[params.engine];
  const searchParams = new URLSearchParams();
  searchParams.set('engine', params.engine);
  for (const [k, v] of Object.entries(params.query)) {
    if (v !== undefined && v !== '') {
      searchParams.set(k, String(v));
    }
  }
  searchParams.set('api_key', env.SERPAPI_API_KEY);

  const url = `https://serpapi.com/search.json?${searchParams.toString()}`;
  const maxRetries = params.maxRetries ?? 1;

  await acquireSlot();
  try {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), env.SERPAPI_TIMEOUT_MS);

      try {
        const response = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
        });

        if (response.status === 429 || response.status >= 500) {
          throw new Error(`SerpAPI transient HTTP ${response.status}`);
        }

        if (!response.ok) {
          const msg = `SerpAPI HTTP ${response.status}`;
          integrationTelemetry.recordError(telemetryKey, msg);
          throw new Error(msg);
        }

        const rawJson: unknown = await response.json();
        const parsed = params.schema.safeParse(rawJson);
        if (!parsed.success) {
          const msg = `Invalid SerpAPI ${params.engine} response schema`;
          integrationTelemetry.recordError(telemetryKey, msg);
          throw new Error(msg);
        }

        const dataWithError = parsed.data as { error?: string };
        if (dataWithError.error) {
          integrationTelemetry.recordError(telemetryKey, dataWithError.error);
          throw new Error(`SerpAPI returned error: ${dataWithError.error}`);
        }

        integrationTelemetry.recordSuccess(telemetryKey);
        return parsed.data;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const isTransient =
          lastError.name === 'AbortError' ||
          lastError.message.includes('transient') ||
          lastError.message.includes('fetch');

        if (attempt < maxRetries && isTransient) {
          logger.warn('Retrying transient SerpAPI failure', {
            engine: params.engine,
            attempt: attempt + 1,
            error: lastError.message,
          });
          continue;
        }

        integrationTelemetry.recordError(telemetryKey, lastError.message);
        throw lastError;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw lastError ?? new Error('SerpAPI request failed');
  } finally {
    releaseSlot();
  }
}
