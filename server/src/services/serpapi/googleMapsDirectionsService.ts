import {
  buildSerpCacheKey,
  getCachedSerpResponse,
  setCachedSerpResponse,
} from './serpApiCacheService.js';
import { callSerpApi } from './serpApiClient.js';
import {
  SerpGoogleMapsDirectionsResponseSchema,
  type NormalisedSerpDirection,
} from './serpApiSchemas.js';

const DIRECTIONS_CACHE_TTL_MINUTES = 1440; // 24 hours

export async function getDrivingDirections(params: {
  originFacilityId: string;
  destinationFacilityId: string;
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
}): Promise<NormalisedSerpDirection> {
  const startCoords = `${params.origin.latitude.toFixed(5)},${params.origin.longitude.toFixed(5)}`;
  const endCoords = `${params.destination.latitude.toFixed(5)},${params.destination.longitude.toFixed(5)}`;

  const queryParams = {
    start_coords: startCoords,
    end_coords: endCoords,
    travel_mode: 0, // 0 = driving
    distance_unit: 0, // 0 = km
    gl: 'in',
    hl: 'en',
  };

  const cacheKey = buildSerpCacheKey('google_maps_directions', queryParams);
  const cached = await getCachedSerpResponse<NormalisedSerpDirection>(
    'google_maps_directions',
    cacheKey
  );
  if (cached) {
    return {
      ...cached,
      originFacilityId: params.originFacilityId,
      destinationFacilityId: params.destinationFacilityId,
    };
  }

  const raw = await callSerpApi({
    engine: 'google_maps_directions',
    query: queryParams,
    schema: SerpGoogleMapsDirectionsResponseSchema,
  });

  const directions = raw.directions ?? [];
  // Do NOT assume directions[0] is driving; select explicit driving entry when present
  const drivingEntry =
    directions.find(
      (d) =>
        d.travel_mode?.toLowerCase() === 'driving' ||
        d.travel_mode?.toLowerCase() === 'drive'
    ) ??
    directions.find((d) => typeof d.distance === 'number' && typeof d.duration === 'number');

  if (!drivingEntry || typeof drivingEntry.duration !== 'number') {
    throw new Error('No valid driving route found in SerpAPI directions response');
  }

  const normalised: NormalisedSerpDirection = {
    originFacilityId: params.originFacilityId,
    destinationFacilityId: params.destinationFacilityId,
    distanceMeters: drivingEntry.distance ?? 0,
    durationSeconds: drivingEntry.duration,
    durationMinutes: Math.max(1, Math.round(drivingEntry.duration / 60)),
    formattedDistance: drivingEntry.formatted_distance,
    formattedDuration: drivingEntry.formatted_duration,
    travelMode: 'DRIVING',
    source: 'SERPAPI_GOOGLE_MAPS_DIRECTIONS',
    fetchedAt: new Date().toISOString(),
    status: 'SUCCESS',
  };

  await setCachedSerpResponse(
    'google_maps_directions',
    cacheKey,
    normalised,
    DIRECTIONS_CACHE_TTL_MINUTES
  );
  return normalised;
}
