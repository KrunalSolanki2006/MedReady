# MedRelay — Healthcare Supply Intelligence Platform

**Predict. Prevent. Redistribute.**

MedRelay is a multi-facility healthcare supply intelligence platform that predicts medicine stockouts before they occur, quantifies expiry waste risk, identifies donor-safe inter-facility redistribution opportunities, and computes net-shortfall procurement recommendations.

## Problem Being Solved

Healthcare facilities frequently experience medicine stockouts at one site while a nearby facility holds usable surplus—or worse, lets stock expire unused. Traditional single-site inventory tools lack cross-facility reasoning, donor safety-reserve protection, FEFO batch simulation, and transit feasibility checks.

## Solution Architecture

MedRelay is built as an `npm`-workspaces TypeScript monorepo:
- **`/packages/shared`**: Shared Zod schemas, RBAC role-permission matrix, API envelopes, and TypeScript contracts.
- **`/server`**: Node.js 22 LTS + Express + Mongoose backend with pure intelligence engines, `express-session` + `connect-mongo` + `argon2` + CSRF authentication, Google Gemini (`@google/genai`), Google Maps Routes API, and cached SerpAPI geospatial services.
- **`/client`**: React 18 + Vite + Tailwind CSS + TanStack Query + Recharts + React Leaflet (OpenStreetMap) + React Bits-style accessible UI.
- **`/docs`**: Architecture, database, algorithm, security, API, setup, deployment, test, and demo documentation.

## Technology Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts, React Leaflet, Lucide React
- **Backend**: Node.js 22, Express, TypeScript, MongoDB, Mongoose, Zod, `express-session`, `connect-mongo`, `argon2`, `nodemailer`
- **External Integrations**: Google Gemini API (`@google/genai`), Google Maps Platform Routes API, SerpAPI (`google_maps`, `google_maps_directions`, `google_maps_traffic`, `google_maps_autocomplete`), Google Cloud Run & Cloud Logging

## Key Features

1. **Command Center**: Real-time multi-facility KPIs, stockout risk charts, and prioritised action queues.
2. **Facility Network**: Interactive OpenStreetMap topology (React Leaflet) with shortage indicators, schematic transfer links, and traffic incident markers.
3. **Medicine Inventory**: Lot-level tracking, search/filter/sort/pagination, batch receiving/adjustment modals, and FEFO detail views.
4. **Stockout Intelligence**: Day-by-day FEFO simulation with weighted moving-average demand (`0.65 × 7d + 0.35 × 30d`).
5. **Expiry Intelligence**: 7/30/60/90-day horizon bucketing and FEFO unused-stock projection.
6. **Smart Redistribution**: Donor-safe surplus matching with storage compatibility, shelf-life, transit deadline, and shared allocation tracking.
7. **Procurement Intelligence**: Post-redistribution net-shortfall calculation with MOQ and pack-size rounding.
8. **AI Decision Center**: Structured `WHAT / WHY / IMPACT / ACTION / EVIDENCE` recommendations + `@google/genai` grounded explanations with deterministic fallback.
9. **Approval Workspace**: Role-gated transfer & procurement approvals with optimistic concurrency (`version`) and atomic lot reservation.
10. **Audit & System Integrations**: Immutable `AuditEvent` logs, RBAC matrix, and integration/cache diagnostics.

## Setup Instructions

```bash
npm install
```

Configure `server/.env` (from `server/.env.example`) and `client/.env` (from `client/.env.example`), then seed synthetic data and demo accounts:

```bash
npm run seed -w @medrelay/server
DEMO_SEED_PASSWORD="Demo!Password123" npm run seed:auth -w @medrelay/server
npm run dev
```

## Test & Verification Commands

```bash
npm test -w @medrelay/server   # Vitest unit, integration, security & fast-check property tests
npm run typecheck              # Strict TypeScript check across all workspaces
npm run lint                   # ESLint check
npm run build                  # Production build for shared, server, and client
npx playwright test            # (In client/, requires running dev servers & MongoDB)
```

## Documentation Index

- [docs/SETUP.md](./docs/SETUP.md)
- [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md)
- [docs/ALGORITHM_SPECIFICATION.md](./docs/ALGORITHM_SPECIFICATION.md)
- [docs/SECURITY_MODEL.md](./docs/SECURITY_MODEL.md)
- [docs/AUTHENTICATION_ARCHITECTURE.md](./docs/AUTHENTICATION_ARCHITECTURE.md)
- [docs/GOOGLE_SERVICES_SETUP.md](./docs/GOOGLE_SERVICES_SETUP.md)
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)
- [docs/TEST_REPORT.md](./docs/TEST_REPORT.md)
- [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md)
