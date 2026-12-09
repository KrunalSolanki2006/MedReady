import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { computeRouteMatrix } from '../integrations/routesClient.js';
import { generateStructuredDecisionExplanation } from '../services/geminiExplanation.service.js';
import { getAddressAutocomplete } from '../services/serpapi/googleMapsAutocompleteService.js';
import { getDrivingDirections } from '../services/serpapi/googleMapsDirectionsService.js';
import {
  getFacilityPlaceDetails,
  searchHealthcareFacilities,
} from '../services/serpapi/googleMapsSearchService.js';
import { getTrafficIncidents } from '../services/serpapi/googleMapsTrafficService.js';
import { clearMemorySerpCache } from '../services/serpapi/serpApiCacheService.js';

const ORIGINAL_FETCH = globalThis.fetch;

describe('Gemini Structured Decision Explanation Engine', () => {
  const sampleDecision = [
    {
      id: 'dec-1',
      category: 'redistribution' as const,
      priority: 'critical' as const,
      priorityScore: 95,
      facilityId: 'facA',
      facilityName: 'Facility A',
      medicineId: 'medX',
      medicineName: 'Medicine X 1g',
      what: 'Facility A is projected to exhaust Medicine X in 4 days.',
      why: 'Recent 7d consumption is 1.25/day with 5 usable units.',
      impact: 'Unmet clinical demand of 10 units.',
      action: 'Transfer 20 units from Facility B.',
      evidence: { daysOfCover: 4, usableStock: 5 },
    },
  ];

  it('validates structured JSON returned by Gemini', async () => {
    const validJson = {
      headline: 'Redistribute 20 units of Medicine X to Facility A',
      situation: 'Facility A has 4 days of cover remaining.',
      rootCauses: ['High recent dispensing velocity'],
      operationalImpact: 'Prevents 10-unit shortage.',
      recommendedActions: ['Approve TransferProposal from Facility B'],
      evidenceSummary: ['Usable stock: 5, Days of cover: 4'],
      uncertainties: ['Traffic conditions'],
      confidenceExplanation: 'High confidence based on 30d history.',
    };

    const mockClient = {
      models: {
        generateContent: vi.fn().mockResolvedValue({ text: JSON.stringify(validJson) }),
      },
    };

    const result = await generateStructuredDecisionExplanation({
      decisions: sampleDecision,
      question: 'What should we do?',
      geminiClientOverride: mockClient as never,
    });

    expect(result.source).toBe('gemini_ai');
    expect(result.explanation.headline).toBe(validJson.headline);
    expect(result.linkedDecisionIds).toEqual(['dec-1']);
  });

  it('falls back deterministically when Gemini returns invalid JSON', async () => {
    const mockClient = {
      models: {
        generateContent: vi.fn().mockResolvedValue({ text: '{ invalid json' }),
      },
    };

    const result = await generateStructuredDecisionExplanation({
      decisions: sampleDecision,
      geminiClientOverride: mockClient as never,
    });

    expect(result.source).toBe('deterministic_fallback');
    expect(result.fallbackReason).toBeDefined();
    expect(result.explanation.headline).toContain('Facility A');
  });

  it('falls back deterministically when Gemini times out or throws', async () => {
    const mockClient = {
      models: {
        generateContent: vi.fn().mockRejectedValue(new Error('Gemini request timed out')),
      },
    };

    const result = await generateStructuredDecisionExplanation({
      decisions: sampleDecision,
      geminiClientOverride: mockClient as never,
    });

    expect(result.source).toBe('deterministic_fallback');
    expect(result.fallbackReason).toContain('timed out');
  });
});

describe('Google Maps Route Matrix & SerpAPI Integrations (Mocked HTTP)', () => {
  beforeEach(() => {
    clearMemorySerpCache();
    env.SERPAPI_API_KEY = 'test-serpapi-key';
    env.GOOGLE_MAPS_API_KEY = 'test-google-maps-key';
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  it('computes and caches Google Route Matrix results', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          originIndex: 0,
          destinationIndex: 0,
          distanceMeters: 15200,
          duration: '1440s',
          condition: 'ROUTE_EXISTS',
        },
      ],
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await computeRouteMatrix(
      [{ latitude: 37.77, longitude: -122.41 }],
      [{ latitude: 37.8, longitude: -122.27 }]
    );
    expect(first[0]?.distanceMeters).toBe(15200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call should hit in-memory cache
    const second = await computeRouteMatrix(
      [{ latitude: 37.77, longitude: -122.41 }],
      [{ latitude: 37.8, longitude: -122.27 }]
    );
    expect(second[0]?.durationSeconds).toBe(1440);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('searches healthcare facilities and fetches place details via SerpAPI google_maps', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          local_results: [
            {
              title: 'Civil Hospital Ahmedabad',
              address: 'Asarwa, Ahmedabad',
              place_id: 'place-123',
              gps_coordinates: { latitude: 23.0525, longitude: 72.6028 },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          place_results: {
            title: 'Civil Hospital Ahmedabad',
            address: 'Asarwa, Ahmedabad',
            place_id: 'place-123',
            data_id: 'data-999',
            gps_coordinates: { latitude: 23.0525, longitude: 72.6028 },
          },
        }),
      }) as unknown as typeof fetch;

    const list = await searchHealthcareFacilities({ query: 'hospitals in Ahmedabad' });
    expect(list).toHaveLength(1);
    expect(list[0]?.placeId).toBe('place-123');

    const detail = await getFacilityPlaceDetails('place-123');
    expect(detail?.dataId).toBe('data-999');
  });

  it('selects explicit driving route from SerpAPI directions and caches hit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        directions: [
          { travel_mode: 'Transit', distance: 20000, duration: 3600 },
          {
            travel_mode: 'Driving',
            distance: 18500,
            duration: 1500,
            formatted_distance: '18.5 km',
            formatted_duration: '25 mins',
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await getDrivingDirections({
      originFacilityId: 'facB',
      destinationFacilityId: 'facA',
      origin: { latitude: 37.8044, longitude: -122.2712 },
      destination: { latitude: 37.7749, longitude: -122.4194 },
    });

    expect(first.travelMode).toBe('DRIVING');
    expect(first.distanceMeters).toBe(18500);
    expect(first.durationMinutes).toBe(25);
    expect(first.source).toBe('SERPAPI_GOOGLE_MAPS_DIRECTIONS');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Cache hit on second call
    await getDrivingDirections({
      originFacilityId: 'facB',
      destinationFacilityId: 'facA',
      origin: { latitude: 37.8044, longitude: -122.2712 },
      destination: { latitude: 37.7749, longitude: -122.4194 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws when no driving route is present in SerpAPI directions', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ directions: [] }),
    }) as unknown as typeof fetch;

    await expect(
      getDrivingDirections({
        originFacilityId: 'facB',
        destinationFacilityId: 'facA',
        origin: { latitude: 10, longitude: 10 },
        destination: { latitude: 11, longitude: 11 },
      })
    ).rejects.toThrow(/No valid driving route/);
  });

  it('parses SerpAPI traffic incidents and autocomplete (<3 chars skipped)', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          traffic_incidents: [
            {
              incident_id: 'inc-1',
              type: 'construction',
              title: 'Lane closure on Hwy 101',
              description: 'Expect delays',
              gps_coordinates: { latitude: 37.78, longitude: -122.4 },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          suggestions: [{ value: '100 Civic Medical Pkwy', subtext: 'San Francisco, CA' }],
        }),
      }) as unknown as typeof fetch;

    const incidents = await getTrafficIncidents({
      topLat: 37.9,
      topLng: -122.5,
      bottomLat: 37.7,
      bottomLng: -122.2,
    });
    expect(incidents).toHaveLength(1);
    expect(incidents[0]?.type).toBe('construction');

    const tooShort = await getAddressAutocomplete({ query: 'ab' });
    expect(tooShort).toEqual([]);

    const suggestions = await getAddressAutocomplete({ query: '100 Civic' });
    expect(suggestions).toHaveLength(1);
  });

  it('handles SerpAPI invalid response, invalid API key (401), rate limit (429), and timeout', async () => {
    // 1. Invalid response schema
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ local_results: 'not-an-array' }),
    }) as unknown as typeof fetch;
    await expect(searchHealthcareFacilities({ query: 'invalid schema' })).rejects.toThrow(
      /Invalid SerpAPI/
    );

    // 2. Invalid API key (HTTP 401)
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    }) as unknown as typeof fetch;
    await expect(searchHealthcareFacilities({ query: 'auth fail' })).rejects.toThrow(/HTTP 401/);

    // 3. Rate limit (HTTP 429)
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
    }) as unknown as typeof fetch;
    await expect(searchHealthcareFacilities({ query: 'rate limit' })).rejects.toThrow(/429/);

    // 4. Timeout (AbortError)
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    globalThis.fetch = vi.fn().mockRejectedValue(abortErr) as unknown as typeof fetch;
    await expect(searchHealthcareFacilities({ query: 'timeout test' })).rejects.toThrow(/aborted/);
  });
});
