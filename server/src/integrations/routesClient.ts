import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ExternalServiceNotConfiguredError } from '../utils/errors.js';
import { integrationTelemetry } from './integrationTelemetry.js';

export interface RouteMatrixWaypoint {
  latitude: number;
  longitude: number;
}

export interface ComputedRouteSummary {
  distanceMeters: number;
  durationSeconds: number;
  encodedPolyline?: string;
}

export interface RouteMatrixEntry {
  originIndex: number;
  destinationIndex: number;
  distanceMeters: number;
  durationSeconds: number;
  condition: string;
}

const routeMatrixCache = new Map<string, { value: RouteMatrixEntry; expiresAt: number }>();
const ROUTE_CACHE_TTL_MS = 30 * 60_000;

function makeMatrixKey(origin: RouteMatrixWaypoint, destination: RouteMatrixWaypoint): string {
  return `${origin.latitude.toFixed(4)},${origin.longitude.toFixed(4)}->${destination.latitude.toFixed(4)},${destination.longitude.toFixed(4)}`;
}

export async function computeDrivingRoute(
  origin: RouteMatrixWaypoint,
  destination: RouteMatrixWaypoint
): Promise<ComputedRouteSummary> {
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new ExternalServiceNotConfiguredError('Google Maps Platform Routes API', [
      'GOOGLE_MAPS_API_KEY',
    ]);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), env.ROUTES_API_TIMEOUT_MS);

  try {
    const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: origin } },
        destination: { location: { latLng: destination } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    });

    if (!response.ok) {
      throw new Error(`Google Routes API request failed with status ${response.status}`);
    }

    const data = (await response.json()) as {
      routes?: Array<{
        distanceMeters?: number;
        duration?: string;
        polyline?: { encodedPolyline?: string };
      }>;
    };

    const primary = data.routes?.[0];
    if (!primary) {
      throw new Error('Google Routes API returned no feasible driving route');
    }

    const durationSeconds = primary.duration
      ? Number.parseInt(primary.duration.replace('s', ''), 10) || 0
      : 0;

    integrationTelemetry.recordSuccess('google_routes');
    return {
      distanceMeters: primary.distanceMeters ?? 0,
      durationSeconds,
      encodedPolyline: primary.polyline?.encodedPolyline,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    integrationTelemetry.recordError('google_routes', message);
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Server-side Google Maps Routes API Compute Route Matrix with batch capping,
 * field masks, caching, and timeout protection.
 */
export async function computeRouteMatrix(
  origins: RouteMatrixWaypoint[],
  destinations: RouteMatrixWaypoint[]
): Promise<RouteMatrixEntry[]> {
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new ExternalServiceNotConfiguredError('Google Maps Platform Routes API', [
      'GOOGLE_MAPS_API_KEY',
    ]);
  }

  // Cap batch size to control quota (max 5x5 = 25 elements)
  const cappedOrigins = origins.slice(0, 5);
  const cappedDestinations = destinations.slice(0, 5);

  const results: RouteMatrixEntry[] = [];
  const now = Date.now();
  let allCached = true;

  for (let oi = 0; oi < cappedOrigins.length; oi++) {
    for (let di = 0; di < cappedDestinations.length; di++) {
      const key = makeMatrixKey(cappedOrigins[oi]!, cappedDestinations[di]!);
      const cached = routeMatrixCache.get(key);
      if (cached && cached.expiresAt > now) {
        integrationTelemetry.recordCacheHit('google_routes');
        results.push({ ...cached.value, originIndex: oi, destinationIndex: di });
      } else {
        allCached = false;
      }
    }
  }

  if (allCached && results.length > 0) {
    return results;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), env.ROUTES_API_TIMEOUT_MS);

  try {
    const response = await fetch(
      'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix',
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,condition',
        },
        body: JSON.stringify({
          origins: cappedOrigins.map((o) => ({ waypoint: { location: { latLng: o } } })),
          destinations: cappedDestinations.map((d) => ({ waypoint: { location: { latLng: d } } })),
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Google Route Matrix failed with status ${response.status}`);
    }

    const matrixRows = (await response.json()) as Array<{
      originIndex?: number;
      destinationIndex?: number;
      distanceMeters?: number;
      duration?: string;
      condition?: string;
    }>;

    const freshEntries: RouteMatrixEntry[] = [];
    for (const row of matrixRows) {
      const oi = row.originIndex ?? 0;
      const di = row.destinationIndex ?? 0;
      const durationSeconds = row.duration
        ? Number.parseInt(row.duration.replace('s', ''), 10) || 0
        : 0;
      const entry: RouteMatrixEntry = {
        originIndex: oi,
        destinationIndex: di,
        distanceMeters: row.distanceMeters ?? 0,
        durationSeconds,
        condition: row.condition ?? 'ROUTE_EXISTS',
      };
      freshEntries.push(entry);

      const orig = cappedOrigins[oi];
      const dest = cappedDestinations[di];
      if (orig && dest && entry.condition === 'ROUTE_EXISTS') {
        routeMatrixCache.set(makeMatrixKey(orig, dest), {
          value: entry,
          expiresAt: now + ROUTE_CACHE_TTL_MS,
        });
      }
    }

    integrationTelemetry.recordSuccess('google_routes');
    return freshEntries;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    integrationTelemetry.recordError('google_routes', message);
    logger.warn('Google Route Matrix call failed', { error: message });
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
