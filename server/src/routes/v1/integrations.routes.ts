import { Router } from 'express';
import { z } from 'zod';
import { getIntegrationStatus } from '../../config/env.js';
import { integrationTelemetry } from '../../integrations/integrationTelemetry.js';
import { authenticateRequest, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { getAddressAutocomplete } from '../../services/serpapi/googleMapsAutocompleteService.js';
import {
  getFacilityPlaceDetails,
  searchHealthcareFacilities,
} from '../../services/serpapi/googleMapsSearchService.js';
import { getTrafficIncidents } from '../../services/serpapi/googleMapsTrafficService.js';
import { sendSuccess } from '../../utils/apiResponse.js';

export const integrationsRouter = Router();
integrationsRouter.use(authenticateRequest);

integrationsRouter.get('/status', (_req, res) => {
  const status = getIntegrationStatus();
  const telemetry = integrationTelemetry.snapshot();

  sendSuccess(res, {
    integrations: [
      {
        key: 'session_auth',
        name: 'Custom Express Session & Argon2id Auth (MongoDB)',
        connected: status.sessionAuthConfigured && status.mongodbConfigured,
        mode: status.mongodbConfigured ? 'live_service' : 'local_development_fallback',
        telemetry: {
          lastSuccessAt: null,
          lastErrorAt: null,
          lastError: null,
          requestCount: 0,
          cacheHits: 0,
          cacheMisses: 0,
        },
      },
      {
        key: 'smtp_mailer',
        name: 'Nodemailer SMTP (Invitations & Password Reset)',
        connected: status.smtpConfigured,
        mode: status.smtpConfigured ? 'live_service' : 'local_development_fallback',
        telemetry: {
          lastSuccessAt: null,
          lastErrorAt: null,
          lastError: null,
          requestCount: 0,
          cacheHits: 0,
          cacheMisses: 0,
        },
      },
      {
        key: 'gemini_ai',
        name: 'Google Gemini API (@google/genai)',
        connected: status.geminiConfigured,
        mode: status.geminiConfigured ? 'live_google_service' : 'local_development_fallback',
        telemetry: telemetry.gemini_ai,
      },
      {
        key: 'google_routes',
        name: 'Google Maps Platform Routes API',
        connected: status.googleMapsRoutesConfigured,
        mode: status.googleMapsRoutesConfigured ? 'live_google_service' : 'simulated_demonstration',
        telemetry: telemetry.google_routes,
      },
      {
        key: 'serpapi_maps',
        name: 'SerpAPI Google Maps (Search / Directions / Traffic / Autocomplete)',
        connected: status.serpApiConfigured,
        mode: status.serpApiConfigured ? 'live_external_service' : 'disconnected',
        engines: {
          google_maps: telemetry.serpapi_search,
          google_maps_directions: telemetry.serpapi_directions,
          google_maps_traffic: telemetry.serpapi_traffic,
          google_maps_autocomplete: telemetry.serpapi_autocomplete,
        },
      },
      {
        key: 'google_cloud',
        name: 'Google Cloud Run & Cloud Logging',
        connected: status.cloudLoggingEnabled,
        mode: status.cloudLoggingEnabled ? 'live_google_service' : 'local_development_fallback',
        telemetry: {
          lastSuccessAt: null,
          lastErrorAt: null,
          lastError: null,
          requestCount: 0,
          cacheHits: 0,
          cacheMisses: 0,
        },
      },
    ],
  });
});

integrationsRouter.get(
  '/maps/search',
  requirePermission('facility:read'),
  validateRequest({
    query: z.object({
      q: z.string().trim().min(2).max(160),
      lat: z.coerce.number().optional(),
      lng: z.coerce.number().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as { q: string; lat?: number; lng?: number };
      const results = await searchHealthcareFacilities({
        query: q.q,
        latitude: q.lat,
        longitude: q.lng,
      });
      sendSuccess(res, results);
    } catch (err) {
      next(err);
    }
  }
);

integrationsRouter.get(
  '/maps/place/:placeId',
  requirePermission('facility:read'),
  async (req, res, next) => {
    try {
      const place = await getFacilityPlaceDetails(String(req.params.placeId));
      sendSuccess(res, place);
    } catch (err) {
      next(err);
    }
  }
);

integrationsRouter.get(
  '/maps/autocomplete',
  requirePermission('facility:read'),
  validateRequest({
    query: z.object({
      q: z.string().trim().min(3).max(160),
      lat: z.coerce.number().optional(),
      lng: z.coerce.number().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as { q: string; lat?: number; lng?: number };
      const suggestions = await getAddressAutocomplete({
        query: q.q,
        latitude: q.lat,
        longitude: q.lng,
      });
      sendSuccess(res, suggestions);
    } catch (err) {
      next(err);
    }
  }
);

integrationsRouter.get(
  '/maps/traffic',
  requirePermission('facility:read'),
  validateRequest({
    query: z.object({
      topLat: z.coerce.number(),
      topLng: z.coerce.number(),
      bottomLat: z.coerce.number(),
      bottomLng: z.coerce.number(),
    }),
  }),
  async (req, res) => {
    try {
      const q = req.query as unknown as {
        topLat: number;
        topLng: number;
        bottomLat: number;
        bottomLng: number;
      };
      const incidents = await getTrafficIncidents(q);
      sendSuccess(res, { incidents, available: true });
    } catch (err) {
      // Traffic is optional and must never block the network map
      sendSuccess(res, {
        incidents: [],
        available: false,
        warning: err instanceof Error ? err.message : 'Traffic incidents unavailable',
      });
    }
  }
);
