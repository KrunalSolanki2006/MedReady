# MedRelay — Google Services & SerpAPI Setup

## 1. Google Gemini API (`@google/genai`)
- Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash` in `server/.env`.
- Used exclusively by `server/src/services/geminiExplanation.service.ts` to produce Zod-validated structured JSON explanations grounded in backend calculations.
- Falls back deterministically if `GEMINI_API_KEY` is missing or times out.

## 2. Google Maps Platform Routes API
- Set `GOOGLE_MAPS_API_KEY` in `server/.env`.
- Used by `server/src/integrations/routesClient.ts` (`computeRouteMatrix`) with batch limits (max 25 elements), field masks, and 30-minute caching.
- Falls back to SerpAPI Directions (if configured) or explicitly labelled `simulated_haversine` travel estimates.

## 3. SerpAPI (`SERPAPI_API_KEY`)
- Server-side only; never exposed to React.
- Powers `google_maps`, `google_maps_directions`, `google_maps_traffic`, and `google_maps_autocomplete` with MongoDB TTL caching (`SerpApiCache`) and credit-optimised selection (top 3–5 eligible pairs only).

## 4. Google Cloud Run & Cloud Logging
- Containerized via `server/Dockerfile` listening on `PORT=8080`.
- `server/src/config/logger.ts` emits GCP-compatible structured JSON logs (`severity: INFO | WARNING | ERROR`).
- Inject all secrets via Google Cloud Secret Manager in production.

> **Note**: Authentication uses MedRelay's custom Express Session + Argon2id + MongoDB system; Firebase Authentication is not used.
