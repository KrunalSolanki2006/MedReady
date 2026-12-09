# MedRelay — Acceptance Criteria

## Stage 1: Architecture & Foundation (Current Stage)

- [x] `npm` workspaces monorepo initialized (`/client`, `/server`, `/packages/shared`, `/docs`).
- [x] Strict TypeScript configured across all workspaces (`strict: true`, `noImplicitAny: true`, `noUncheckedIndexedAccess: true`).
- [x] ESLint 9 + Prettier configured at root and passing without errors.
- [x] Shared Zod schemas and TypeScript contracts created for all 12 domain models, 6 user roles, RBAC permissions, and API envelopes.
- [x] All 12 Mongoose models implemented with compound indexes for FEFO, time-series demand, and multi-tenant isolation.
- [x] Express server shell configured with `helmet`, `cors`, `requestId`, Zod `validateRequest`, centralised `errorHandler`, and `/health` + `/health/ready` probes.
- [x] Google Cloud Run `server/Dockerfile`, `.env.example` templates, Cloud Logging structured JSON logger, and honest external service adapters (`firebase-admin`, `@google/genai`, Google Routes API).
- [x] React + Vite + Tailwind CSS + TanStack Query + React Router + Recharts + Lucide React + React Bits-style components configured with all 10 core module routes.
- [x] All 6 required engineering documents authored in `/docs`.

## Stage 2: Core Data & Inventory Ingestion
- CRUD endpoints and UI for Organisations, Facilities, Medicines, Suppliers, Inventory Lots, and Daily Consumption.
- Firebase Authentication login flow and RBAC enforcement in UI and API.

## Stage 3: Multi-Facility Intelligence Engine
- Stockout prediction service generating `ForecastSnapshot` records with explainable `primaryDrivers`.
- Expiry intelligence service identifying lots with projected waste before expiry.
- Smart redistribution engine enforcing donor safety-stock floor, cold-chain compatibility, and Google Maps Routes API transit feasibility.
- Procurement intelligence service computing net shortfall after feasible transfers.

## Stage 4: AI Decision Center, Approvals & Hardening
- Gemini (`@google/genai`) grounded decision brief endpoint citing real `ForecastSnapshot` and `TransferProposal` facts.
- End-to-end transfer approval workflow with atomic lot reservation and `AuditEvent` recording.
- Automated unit and integration test suites for all intelligence algorithms.
