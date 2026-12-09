# MedRelay — Deployment Guide (Google Cloud Run)

## Backend Container (`server/Dockerfile`)

1. Build & push the Cloud Run container from the monorepo root:
   ```bash
   gcloud builds submit --tag gcr.io/<GCP_PROJECT_ID>/medrelay-server -f server/Dockerfile .
   ```
2. Deploy to Cloud Run with Secret Manager references:
   ```bash
   gcloud run deploy medrelay-server \
     --image gcr.io/<GCP_PROJECT_ID>/medrelay-server \
     --platform managed \
     --region us-central1 \
     --port 8080 \
     --set-env-vars "NODE_ENV=production,ENABLE_CLOUD_LOGGING=true,CORS_ORIGIN=https://<FRONTEND_DOMAIN>,FRONTEND_URL=https://<FRONTEND_DOMAIN>" \
     --set-secrets "MONGODB_URI=medrelay-mongodb-uri:latest,SESSION_SECRET=medrelay-session-secret:latest,GEMINI_API_KEY=medrelay-gemini-key:latest,SERPAPI_API_KEY=medrelay-serpapi-key:latest"
   ```
3. Bootstrap the initial `SUPER_ADMIN` via Cloud Run Job or secure shell using `npm run bootstrap:admin -w @medrelay/server`.

## Frontend (`client/`)

Build static assets with `npm run build -w @medrelay/client` (`client/dist/`) and host on Cloud Storage + Cloud CDN, Firebase Hosting, or Netlify, pointing `VITE_API_BASE_URL` to the Cloud Run backend URL (with matching `CORS_ORIGIN` and HTTPS).
