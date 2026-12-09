import { z } from 'zod';

export const SerpPlaceResultSchema = z.object({
  title: z.string(),
  address: z.string().optional(),
  place_id: z.string().optional(),
  data_id: z.string().optional(),
  gps_coordinates: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
  type: z.string().optional(),
  phone: z.string().optional(),
  rating: z.number().optional(),
});

export const SerpGoogleMapsSearchResponseSchema = z.object({
  local_results: z.array(SerpPlaceResultSchema).optional(),
  place_results: SerpPlaceResultSchema.optional(),
  error: z.string().optional(),
});

export const SerpDirectionEntrySchema = z.object({
  travel_mode: z.string().optional(),
  distance: z.number().optional(),
  duration: z.number().optional(),
  formatted_distance: z.string().optional(),
  formatted_duration: z.string().optional(),
  trips: z.array(z.unknown()).optional(),
});

export const SerpGoogleMapsDirectionsResponseSchema = z.object({
  directions: z.array(SerpDirectionEntrySchema).optional(),
  error: z.string().optional(),
});

export const SerpTrafficIncidentSchema = z.object({
  incident_id: z.string().optional(),
  type: z.string().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  gps_coordinates: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
  last_updated: z.string().optional(),
});

export const SerpGoogleMapsTrafficResponseSchema = z.object({
  traffic_incidents: z.array(SerpTrafficIncidentSchema).optional(),
  error: z.string().optional(),
});

export const SerpAutocompleteSuggestionSchema = z.object({
  value: z.string(),
  subtext: z.string().optional(),
  type: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  data_id: z.string().optional(),
});

export const SerpGoogleMapsAutocompleteResponseSchema = z.object({
  suggestions: z.array(SerpAutocompleteSuggestionSchema).optional(),
  error: z.string().optional(),
});

export interface NormalisedFacilityDiscovery {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  placeId?: string;
  dataId?: string;
  source: 'SERPAPI_GOOGLE_MAPS';
}

export interface NormalisedSerpDirection {
  originFacilityId: string;
  destinationFacilityId: string;
  distanceMeters: number;
  durationSeconds: number;
  durationMinutes: number;
  formattedDistance?: string;
  formattedDuration?: string;
  travelMode: 'DRIVING';
  source: 'SERPAPI_GOOGLE_MAPS_DIRECTIONS';
  fetchedAt: string;
  status: 'SUCCESS';
}

export interface NormalisedTrafficIncident {
  incidentId: string;
  type: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  lastUpdated?: string;
}

export interface NormalisedAutocompleteSuggestion {
  label: string;
  subtext?: string;
  latitude?: number;
  longitude?: number;
  dataId?: string;
}
