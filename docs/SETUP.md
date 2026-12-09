# MedRelay — Setup Guide

## Prerequisites
- **Node.js**: `>= 22.0.0` (LTS)
- **npm**: `>= 10.0.0`
- **MongoDB**: Local MongoDB (`mongodb://localhost:27017/medrelay`) or MongoDB Atlas URI

## 1. Install Dependencies
```bash
npm install
```

## 2. Environment Configuration
Copy the templates:
- `server/.env.example` → `server/.env`
- `client/.env.example` → `client/.env`

Required in `server/.env`:
- `MONGODB_URI`
- `SESSION_SECRET` (32+ random characters in production)
- `CORS_ORIGIN=http://localhost:5173`
- `FRONTEND_URL=http://localhost:5173`

Optional external services in `server/.env`:
- `GEMINI_API_KEY` (for `@google/genai` decision explanations)
- `SERPAPI_API_KEY` (for `google_maps`, `google_maps_directions`, `google_maps_traffic`, `google_maps_autocomplete`)
- `GOOGLE_MAPS_API_KEY` (for Google Maps Platform Routes API)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` (for Nodemailer emails)

## 3. Seed Data & Demo Accounts
```bash
npm run seed -w @medrelay/server
DEMO_SEED_PASSWORD="Demo!Password123" npm run seed:auth -w @medrelay/server
```

## 4. Run Locally
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8080`
- Health Probe: `http://localhost:8080/health`
