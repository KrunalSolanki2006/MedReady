import {
  buildSerpCacheKey,
  getCachedSerpResponse,
  setCachedSerpResponse,
} from './serpApiCacheService.js';
import { callSerpApi } from './serpApiClient.js';
import {
  SerpGoogleMapsSearchResponseSchema,
  type NormalisedFacilityDiscovery,
} from './serpApiSchemas.js';

const SEARCH_CACHE_TTL_MINUTES = 1440; // 24 hours

export async function searchHealthcareFacilities(params: {
  query: string;
  latitude?: number;
  longitude?: number;
  zoom?: number;
}): Promise<NormalisedFacilityDiscovery[]> {
  const ll =
    params.latitude !== undefined && params.longitude !== undefined
      ? `@${params.latitude},${params.longitude},${params.zoom ?? 12}z`
      : undefined;

  const queryParams = {
    type: 'search',
    q: params.query.trim(),
    ll,
    gl: 'in',
    hl: 'en',
  };

  const cacheKey = buildSerpCacheKey('google_maps', queryParams);
  const cached = await getCachedSerpResponse<NormalisedFacilityDiscovery[]>(
    'google_maps',
    cacheKey
  );
  if (cached) return cached;

  const raw = await callSerpApi({
    engine: 'google_maps',
    query: queryParams,
    schema: SerpGoogleMapsSearchResponseSchema,
  });

  const normalised: NormalisedFacilityDiscovery[] = (raw.local_results ?? [])
    .filter((item) => Boolean(item.gps_coordinates))
    .map((item) => ({
      name: item.title,
      address: item.address ?? '',
      latitude: item.gps_coordinates!.latitude,
      longitude: item.gps_coordinates!.longitude,
      placeId: item.place_id,
      dataId: item.data_id,
      source: 'SERPAPI_GOOGLE_MAPS',
    }));

  await setCachedSerpResponse('google_maps', cacheKey, normalised, SEARCH_CACHE_TTL_MINUTES);
  return normalised;
}

export async function getFacilityPlaceDetails(
  placeId: string
): Promise<NormalisedFacilityDiscovery | null> {
  const queryParams = {
    place_id: placeId.trim(),
    gl: 'in',
    hl: 'en',
  };

  const cacheKey = buildSerpCacheKey('google_maps', queryParams);
  const cached = await getCachedSerpResponse<NormalisedFacilityDiscovery>(
    'google_maps',
    cacheKey
  );
  if (cached) return cached;

  const raw = await callSerpApi({
    engine: 'google_maps',
    query: queryParams,
    schema: SerpGoogleMapsSearchResponseSchema,
  });

  const place = raw.place_results;
  if (!place || !place.gps_coordinates) return null;

  const normalised: NormalisedFacilityDiscovery = {
    name: place.title,
    address: place.address ?? '',
    latitude: place.gps_coordinates.latitude,
    longitude: place.gps_coordinates.longitude,
    placeId: place.place_id ?? placeId,
    dataId: place.data_id,
    source: 'SERPAPI_GOOGLE_MAPS',
  };

  await setCachedSerpResponse('google_maps', cacheKey, normalised, SEARCH_CACHE_TTL_MINUTES);
  return normalised;
}
