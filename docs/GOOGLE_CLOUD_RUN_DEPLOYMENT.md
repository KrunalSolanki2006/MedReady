# Google Cloud Run Deployment Guide — MedRelay

This guide describes how to containerise and deploy the complete MedRelay monorepo (React Vite frontend + Express API) as a single service on **Google Cloud Run**.

---

## 1. Architecture Overview

- **Container**: Root [`Dockerfile`](../Dockerfile) builds `@medrelay/shared`, `@medrelay/server`, and `@medrelay/client` (`npm run build`), prunes devDependencies, and runs `node server/dist/server.js` as the non-root `node` user.
- **Serving Model**: Express serves the compiled React SPA from `client/dist`, handles client-side routes via SPA fallback (without intercepting `/api/*` or `/health*`), and exposes `/api/v1/*` and `/health` on the same origin (`0.0.0.0:$PORT`).
- **Sessions & Security**:
  - `app.set('trust proxy', 1)` trusts Cloud Run's TLS-terminating load balancer so `secure: true` and `__Host-medrelay.sid` cookies work over HTTPS.
  - Sessions are persisted in MongoDB via `connect-mongo` (no in-memory session store).
  - CSRF tokens (`X-CSRF-Token`) and `Origin` checks validate same-origin Cloud Run requests as well as `CORS_ORIGIN` / `FRONTEND_URL`.
- **Logging**: Structured JSON logs (`severity: INFO | WARNING | ERROR`, `timestamp`, `message`, `service`, `context`) are written to `stdout`/`stderr` for automatic ingestion by Cloud Logging.

---

## 2. Prerequisites

- Google Cloud project with billing enabled
- `gcloud` CLI authenticated (`gcloud auth login && gcloud config set project <PROJECT_ID>`)
- Enabled APIs:
  ```bash
  gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
  ```
- A managed MongoDB cluster (e.g. MongoDB Atlas) reachable from Cloud Run

---

## 3. Store Secrets in Secret Manager

Never bake credentials or `.env` files into the Docker image. Create secrets in Google Cloud Secret Manager:

```bash
printf '%s' 'mongodb+srv://...' | gcloud secrets create MEDRELAY_MONGODB_URI --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create MEDRELAY_SESSION_SECRET --data-file=-
printf '%s' 'YOUR_GEMINI_API_KEY' | gcloud secrets create MEDRELAY_GEMINI_API_KEY --data-file=-
printf '%s' 'YOUR_SERPAPI_KEY' | gcloud secrets create MEDRELAY_SERPAPI_KEY --data-file=-
```

Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor` on those secrets.

---

## 4. Build & Deploy to Cloud Run

From the repository root (`e:\PromtWar` or cloned `MedReady/`):

```bash
gcloud run deploy medrelay \
  --source . \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,LOG_LEVEL=info,ENABLE_CLOUD_LOGGING=true,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets "MONGODB_URI=MEDRELAY_MONGODB_URI:latest,SESSION_SECRET=MEDRELAY_SESSION_SECRET:latest,GEMINI_API_KEY=MEDRELAY_GEMINI_API_KEY:latest,SERPAPI_API_KEY=MEDRELAY_SERPAPI_KEY:latest"
```

After deployment prints the service URL (e.g. `https://medrelay-xxxxx-el.a.run.app`), set `CORS_ORIGIN` and `FRONTEND_URL` to match:

```bash
gcloud run services update medrelay \
  --region asia-south1 \
  --update-env-vars "CORS_ORIGIN=https://<YOUR_CLOUD_RUN_URL>,FRONTEND_URL=https://<YOUR_CLOUD_RUN_URL>"
```

---

## 5. Required Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | Must be `production` on Cloud Run |
| `PORT` | Managed by Cloud Run | Defaults to `8080`; server binds `0.0.0.0:$PORT` |
| `MONGODB_URI` | Yes (Secret) | MongoDB connection string for data & `connect-mongo` sessions |
| `SESSION_SECRET` | Yes (Secret) | 32+ character random secret for signing session cookies |
| `CORS_ORIGIN` | Recommended | Deployed Cloud Run HTTPS URL |
| `FRONTEND_URL` | Recommended | Deployed Cloud Run HTTPS URL (used in emails & Origin checks) |
| `GEMINI_API_KEY` | Optional (Secret) | Server-side Gemini key for AI Decision Center summaries |
| `SERPAPI_API_KEY` | Optional (Secret) | Server-side SerpAPI key for facility/directions/traffic lookup |
| `GOOGLE_MAPS_API_KEY` | Optional (Secret) | Server-side Google Routes API key |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Optional | Nodemailer SMTP settings for invitations & password resets |

---

## 6. Post-Deployment Verification

1. **Health Check**: `curl https://<YOUR_CLOUD_RUN_URL>/health` → HTTP `200` with `status: "ok"` and `database.connected: true`.
2. **Readiness Check**: `curl https://<YOUR_CLOUD_RUN_URL>/health/ready` → HTTP `200` when MongoDB is connected (`503` if disconnected).
3. **Frontend & SPA Routing**: Open `https://<YOUR_CLOUD_RUN_URL>/` and refresh a nested route such as `/inventory` to confirm SPA fallback works.
4. **Authentication & Sessions**: Sign up or sign in, verify the `__Host-medrelay.sid` `HttpOnly; Secure; SameSite=Lax` cookie is set, and confirm `GET /api/v1/auth/me` persists across page reloads.
