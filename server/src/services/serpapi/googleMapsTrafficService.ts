import {
  buildSerpCacheKey,
  getCachedSerpResponse,
  setCachedSerpResponse,
} from './serpApiCacheService.js';
import { callSerpApi } from './serpApiClient.js';
import {
  SerpGoogleMapsTrafficResponseSchema,
  type NormalisedTrafficIncident,
} from './serpApiSchemas.js';

const TRAFFIC_CACHE_TTL_MINUTES = 15;

export async function getTrafficIncidents(params: {
  topLat: number;
  topLng: number;
  bottomLat: number;
  bottomLng: number;
  zoom?: number;
}): Promise<NormalisedTrafficIncident[]> {
  const bbox = `${params.topLat.toFixed(4)},${params.topLng.toFixed(4)},${params.bottomLat.toFixed(4)},${params.bottomLng.toFixed(4)}`;
  const queryParams = {
    bbox,
    zoom: params.zoom ?? 14,
    gl: 'in',
    hl: 'en',
  };

  const cacheKey = buildSerpCacheKey('google_maps_traffic', queryParams);
  const cached = await getCachedSerpResponse<NormalisedTrafficIncident[]>(
    'google_maps_traffic',
    cacheKey
  );
  if (cached) return cached;

  const raw = await callSerpApi({
    engine: 'google_maps_traffic',
    query: queryParams,
    schema: SerpGoogleMapsTrafficResponseSchema,
  });

  const incidents: NormalisedTrafficIncident[] = (raw.traffic_incidents ?? [])
    .filter((inc) => Boolean(inc.gps_coordinates))
    .map((inc, idx) => ({
      incidentId: inc.incident_id ?? `inc-${idx}`,
      type: inc.type ?? 'incident',
      title: inc.title ?? 'Reported road incident',
      description: inc.description ?? '',
      latitude: inc.gps_coordinates!.latitude,
      longitude: inc.gps_coordinates!.longitude,
      lastUpdated: inc.last_updated,
    }));

  await setCachedSerpResponse(
    'google_maps_traffic',
    cacheKey,
    incidents,
    TRAFFIC_CACHE_TTL_MINUTES
  );
  return incidents;
}
