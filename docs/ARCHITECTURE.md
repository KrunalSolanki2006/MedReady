# MedRelay — System Architecture

## 1. Overview

**MedRelay** ("Predict. Prevent. Redistribute.") is a multi-facility healthcare supply intelligence platform. Unlike single-site inventory ledgers, MedRelay reasons across an entire organisation's network of hospitals, clinics, and central depots to predict medicine stockouts, quantify expiry waste risk, compute safe inter-facility redistributions, and recommend net-shortfall procurement.

## 2. Monorepo Structure

MedRelay uses an `npm` workspaces monorepo with strict TypeScript boundaries:

```text
/
├── packages/shared/   # Shared Zod schemas, RBAC permission matrix, API envelopes, TS types
├── server/            # Express + TypeScript API, Mongoose models, domain intelligence services
├── client/            # React + Vite + Tailwind CSS + TanStack Query + Recharts UI
└── docs/              # Architecture, DB, Algorithm, Security, API, and Acceptance specs
```

### Separation of Concerns
- **`packages/shared`**: Single source of truth for request/response contracts, enum values, and role-permission mappings. Both `client` and `server` import directly from `@medrelay/shared`.
- **`server/src/models`**: Mongoose schemas and compound indexes. No business logic inside models.
- **`server/src/services`** *(Stages 2–4)*: Pure domain calculation engines (stockout forecasting, expiry projection, redistribution optimization, procurement net-shortfall) and orchestration services.
- **`server/src/routes` & controllers**: Thin HTTP adapters—validate with Zod, enforce RBAC/facility scope, call services, return `ApiResponse<T>`.
- **`client/src`**: Presentation, routing, and TanStack Query server-state caching. Zero business calculations inside React components.

## 3. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS | Restrained healthcare operations UI |
| Client State | TanStack Query, React Router | Server-state caching & 10-module navigation |
| Visualization | Recharts, Lucide React, React Bits patterns | Operational charts & subtle motion |
| Backend | Node.js 22 LTS, Express, TypeScript | Modular REST API |
| Validation | Zod | Runtime request/env validation & TS inference |
| Database | MongoDB + Mongoose | Lot-based inventory & time-series consumption |
| Auth | Firebase Authentication + Admin SDK | Identity verification + custom RBAC claims |
| AI | Google Gemini (`@google/genai`) | Grounded operational decision briefs |
| Routing | Google Maps Platform Routes API | Drive time & distance matrix for transfers |
| Cloud | Google Cloud Run, Secret Manager, Cloud Logging | Containerized serverless deployment & observability |

## 4. Google Cloud & External Service Boundaries

- **Cloud Run**: `server/Dockerfile` builds a minimal Node 22 slim image listening on `PORT=8080` with `/health` and `/health/ready` probes.
- **Secret Manager**: All secrets (`MONGODB_URI`, `FIREBASE_*`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`) are injected as environment variables at runtime; none are committed.
- **Cloud Logging**: `server/src/config/logger.ts` emits structured JSON logs with GCP-compatible `severity` fields (`DEBUG`, `INFO`, `WARNING`, `ERROR`).
- **Fail-Honest Behaviour**: If an external credential (e.g., `GEMINI_API_KEY` or `GOOGLE_MAPS_API_KEY`) is not configured, the integration layer throws `ExternalServiceNotConfiguredError` (`503`), never returning fabricated data.
