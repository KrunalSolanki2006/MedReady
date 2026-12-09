import {
  buildSerpCacheKey,
  getCachedSerpResponse,
  setCachedSerpResponse,
} from './serpApiCacheService.js';
import { callSerpApi } from './serpApiClient.js';
import {
  SerpGoogleMapsAutocompleteResponseSchema,
  type NormalisedAutocompleteSuggestion,
} from './serpApiSchemas.js';

const AUTOCOMPLETE_CACHE_TTL_MINUTES = 1440;

export async function getAddressAutocomplete(params: {
  query: string;
  latitude?: number;
  longitude?: number;
  zoom?: number;
}): Promise<NormalisedAutocompleteSuggestion[]> {
  const trimmed = params.query.trim();
  if (trimmed.length < 3) {
    return [];
  }

  const ll =
    params.latitude !== undefined && params.longitude !== undefined
      ? `@${params.latitude},${params.longitude},${params.zoom ?? 12}z`
      : undefined;

  const queryParams = {
    q: trimmed,
    ll,
    gl: 'in',
    hl: 'en',
  };

  const cacheKey = buildSerpCacheKey('google_maps_autocomplete', queryParams);
  const cached = await getCachedSerpResponse<NormalisedAutocompleteSuggestion[]>(
    'google_maps_autocomplete',
    cacheKey
  );
  if (cached) return cached;

  const raw = await callSerpApi({
    engine: 'google_maps_autocomplete',
    query: queryParams,
    schema: SerpGoogleMapsAutocompleteResponseSchema,
  });

  const suggestions: NormalisedAutocompleteSuggestion[] = (raw.suggestions ?? []).map((s) => ({
    label: s.value,
    subtext: s.subtext,
    latitude: s.latitude,
    longitude: s.longitude,
    dataId: s.data_id,
  }));

  await setCachedSerpResponse(
    'google_maps_autocomplete',
    cacheKey,
    suggestions,
    AUTOCOMPLETE_CACHE_TTL_MINUTES
  );
  return suggestions;
}
