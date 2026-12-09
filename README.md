# MedRelay — Healthcare Supply Intelligence Platform

**Predict. Prevent. Redistribute.**

---

## 1. Project Overview

MedRelay is an enterprise healthcare supply intelligence platform that helps multi-facility healthcare networks predict medicine stockouts before they occur, quantify batch-level expiry waste risk, evaluate donor-safe inter-facility redistribution, and generate net-shortfall procurement recommendations.

## 2. Chosen Challenge Vertical

**Healthcare Medicine Supply Intelligence**

## 3. Problem Statement

Healthcare facilities frequently experience unexpected medicine shortages, limited cross-facility inventory visibility, expiry-related wastage, and delayed or redundant procurement. A medicine may be critically scarce at one hospital while a nearby facility holds a usable surplus—or lets stock expire unused. Traditional single-site inventory systems cannot reason across facilities, protect donor safety reserves, simulate First-Expiry-First-Out (FEFO) batch depletion, or verify transit feasibility before recommending transfers.

## 4. Proposed Solution

MedRelay connects multi-facility lot-level inventory, daily dispensing records, inbound shipments, and supplier lead times into a deterministic supply-chain intelligence engine backed by role-based human approval workflows:
- Forecasts demand from historical consumption while detecting missing data and spikes.
- Simulates day-by-day FEFO lot depletion to pinpoint exact stockout dates and shortage quantities.
- Computes donor-safe redistribution matches constrained by safety reserves, storage compatibility, batch expiry, and travel time.
- Recalculates procurement needs net of incoming shipments and feasible redistribution.
- Generates auditable `WHAT / WHY / IMPACT / ACTION / EVIDENCE` decisions, optionally enriched with grounded natural-language summaries via `@google/genai`.

## 5. Key Features

1. **Command Center**: Multi-facility KPIs, stockout risk overview, expiry alerts, and prioritised action queues.
2. **Facility Network**: Interactive OpenStreetMap topology (`react-leaflet`) with facility health, transfer corridors, and optional SerpAPI traffic/place lookup.
3. **Medicine Inventory**: Lot-based inventory tracking with search, filtering, sorting, pagination, receiving, and adjustments.
4. **Stockout Intelligence**: Day-by-day FEFO inventory timeline with inbound arrivals, depletion points, risk classification, and confidence indicators.
5. **Expiry Intelligence**: 7 / 30 / 60 / 90-day expiry buckets, unused-quantity projection, and safe recovery eligibility.
6. **Smart Redistribution**: Donor-recipient matching with donor reserve protection, storage/formulation compatibility, transit feasibility, shared greedy allocation tracking, and proposal generation.
7. **Procurement Intelligence**: Target-stock calculation (`Forecast × (Lead Time + Review Period) + Safety Stock`) net of inbound supply and redistribution, rounded to MOQ and pack sizes.
8. **AI Decision Center**: Deterministic evidence-backed operational alerts paired with schema-validated `@google/genai` executive summaries and deterministic fallback.
9. **Approval Workspace**: Role-gated approval/rejection/fulfillment for transfer and procurement proposals with atomic lot reservation and optimistic concurrency.
10. **Audit Logs, User Management & System Integrations**: Immutable `AuditEvent` history, invitation-based onboarding, session management, and live/fallback integration diagnostics.

## 6. Solution Approach and Logic

MedRelay strictly separates deterministic supply-chain optimization from explanatory AI and frontend presentation:
- All calculations run server-side inside pure TypeScript engines (`server/src/engines/`) using live MongoDB records.
- Every transfer recommendation must pass mandatory hard constraints (matching medicine/strength/dosage form/unit, storage compatibility, donor safety reserve protection, batch expiry beyond transit + buffer, recipient stockout deadline feasibility, and non-overlapping lot allocation).
- No stock is ever reserved or moved when a recommendation is generated; inventory state changes only through authorised approval and fulfillment transitions.

## 7. How the System Works

1. **Ingest & Store**: Facilities, medicines, lot-level inventory (`InventoryLot`), daily dispensing (`DailyConsumption`), and `InboundShipment` records are stored in MongoDB with organisation and facility isolation.
2. **Forecast & Simulate**: `forecasting.engine.ts` computes weighted daily demand; `stockoutSimulation.engine.ts` simulates day-by-day FEFO consumption and inbound receipts over a configurable horizon.
3. **Analyse Expiry & Redistribution**: `expiryIntelligence.engine.ts` projects unused expiring stock; `redistribution.engine.ts` ranks feasible donor-recipient pairs and resolves route durations for top candidates (via Google Maps Routes API, cached SerpAPI Directions, or labeled Haversine estimates).
4. **Compute Net Procurement & Decisions**: `procurement.engine.ts` calculates remaining shortfalls after redistribution; `decisionIntelligence.engine.ts` synthesizes prioritised operational alerts.
5. **Authorise & Execute**: Authorised reviewers approve or reject proposals in the Approval Workspace, triggering atomic lot reservations/deductions and immutable `AuditEvent` logs.

## 8. Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts, React Leaflet (OpenStreetMap), Lucide React, React Bits-style motion components
- **Backend**: Node.js 22 LTS, Express, TypeScript, MongoDB, Mongoose, Zod
- **Authentication & Security**: Custom Express session auth (`express-session` + `connect-mongo`), `argon2` (Argon2id), CSRF synchronizer tokens + Origin verification, Helmet, CORS allowlist, `express-rate-limit`, NoSQL operator sanitization, `nodemailer`
- **External Integrations (Optional / Server-Side Only)**: Google Gemini API (`@google/genai`), Google Maps Platform Routes API, SerpAPI (`google_maps`, `google_maps_directions`, `google_maps_traffic`, `google_maps_autocomplete`)
- **Testing**: Vitest, Supertest, `fast-check`, Playwright, `@axe-core/playwright`

## 9. System Architecture

`npm`-workspaces TypeScript monorepo:
- [`packages/shared/`](./packages/shared): Shared Zod schemas, RBAC role-permission matrix, API response envelopes, and TypeScript contracts.
- [`server/`](./server): Express REST API (`/api/v1`), Mongoose models, pure intelligence engines, workflow services, security middleware, and integration clients.
- [`client/`](./client): React SPA, TanStack Query hooks, accessible UI components, and Playwright E2E suite.
- [`docs/`](./docs): Architecture, database design, algorithm specification, security model, API documentation, setup, deployment, and demo scripts.

## 10. Medicine Stockout Prediction Logic

- **Weighted Moving Average**: `Daily Forecast = (0.65 × 7-day valid-day mean) + (0.35 × 30-day valid-day mean)` (configurable).
- **Data Quality**: Missing days are distinguished from zero consumption; sparse history lowers `confidence` (`high` / `medium` / `low`) and emits explicit warnings; statistical spikes (>2× baseline) are flagged.
- **Day-by-Day FEFO Simulation**: Each forecast day applies confirmed arriving shipments, removes expired lots, consumes available lots in earliest-expiry order, tracks unmet demand, and reports `daysOfCover`, `expectedStockoutDate`, `expectedShortageQuantity`, and `riskLevel` (`critical`, `high`, `moderate`, `low`, `healthy`).

## 11. Medicine Expiry Intelligence

- Buckets lots into **already expired**, **expiring ≤ 7 days**, **≤ 30 days**, **≤ 60 days**, and **≤ 90 days**.
- Simulates FEFO consumption across competing lots to estimate **projected unused quantity** and financial value at risk before expiry.
- Recommends FEFO prioritisation, safe redistribution (only when shelf-life and transit constraints pass), or quarantine/disposal. Already expired or quarantined lots are never recommended for transfer.

## 12. Smart Redistribution Logic

- **Hard Constraints**: Exact medicine/strength/dosage/unit match, facility operational status, storage temperature compatibility, non-expired/non-quarantined lot status, donor safety-stock reserve preservation, post-transit shelf-life margin, and arrival before recipient stockout.
- **Shared Greedy Allocation**: Tracks allocated lot quantities across candidates so the same donor stock can never be recommended twice.
- **Route Resolution**: Limits external routing calls to the top 3–5 ranked pairs and caches responses in MongoDB (`SerpApiCache`). When no routing API key is configured, uses a clearly labeled Haversine estimate.

## 13. Intelligent Procurement

- Computes `Target Stock = Forecast Daily Demand × (Supplier Lead Time + Review Period) + Safety Stock`.
- Compares target stock against projected stock at supplier lead time, accounting for confirmed inbound shipments, existing reservations, and planned incoming transfers.
- Rounds net shortfalls to supplier Minimum Order Quantities (MOQ) and purchase pack sizes, and highlights when redistribution eliminates or reduces procurement needs.

## 14. AI Decision Intelligence

- Synthesizes `WHAT / WHY / IMPACT / ACTION / EVIDENCE` items directly from backend engine outputs.
- When `GEMINI_API_KEY` is configured on the server, `@google/genai` formats a structured JSON executive brief validated with Zod; if unavailable or invalid, MedRelay falls back to a deterministic template. Gemini never invents or alters stock quantities, forecasts, or transfer approvals.

## 15. Assumptions Made

- The demonstration uses synthetic healthcare facility, supplier, consumption, and inventory data.
- Historical daily consumption records are used for demand forecasting, with missing records treated as incomplete data rather than zero demand.
- Medicine inventory is tracked at the individual batch/lot level (`InventoryLot`).
- Medicine redistribution and procurement always require authorised human approval.
- A calculated stock surplus is not automatically transferable; it must pass safety-reserve, storage, expiry, and transit constraints.
- Donor safety reserves must remain protected after any proposed transfer.
- Expired, quarantined, recalled, and otherwise unsuitable batches cannot be transferred.
- Transportation estimates depend on available routing information (live Google Routes / SerpAPI Directions when configured, or labeled Haversine estimates otherwise).
- Gemini provides explanatory intelligence grounded in backend calculations, not authoritative inventory or optimisation numbers.
- Simulated or fallback data is always explicitly labeled in API responses and the UI.
- No physical medicine transfer or purchase order execution occurs automatically when recommendations are generated.

## 16. Setup and Installation

```bash
git clone https://github.com/KrunalSolanki2006/MedReady.git
cd MedReady
npm install
```

Prerequisites: Node.js `>= 22.0.0`, `npm >= 10.0.0`, and a running MongoDB instance.

## 17. Environment Variables

Copy the example templates (never commit `.env` files or real secrets):

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Key `server/.env` variables:
- `NODE_ENV`, `PORT` (`8080`), `CORS_ORIGIN` (`http://localhost:5173`), `FRONTEND_URL` (`http://localhost:5173`)
- `MONGODB_URI` (e.g. `mongodb://localhost:27017/medrelay`)
- `SESSION_SECRET` (required in production, 32+ chars), `SESSION_IDLE_MINUTES` (`30`), `SESSION_ABSOLUTE_HOURS` (`8`)
- Optional integrations (server-side only): `GEMINI_API_KEY`, `GEMINI_MODEL`, `SERPAPI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `GCP_PROJECT_ID`, `ENABLE_CLOUD_LOGGING`

Key `client/.env` variables:
- `VITE_API_BASE_URL` (leave empty in development to use the Vite proxy to `http://localhost:8080`)

## 18. Running the Application

```bash
npm run dev
```

Starts `@medrelay/shared` watcher, Express API on `http://localhost:8080`, and React Vite UI on `http://localhost:5173`.

## 19. Database Setup and Demo Data

Seed synthetic facilities (including Facility A, Facility B, Facility C and Medicine X / Y / Z scenarios) and demo user accounts:

```bash
npm run seed -w @medrelay/server
DEMO_SEED_PASSWORD="Demo!Password123" npm run seed:auth -w @medrelay/server
```

To bootstrap an initial `SUPER_ADMIN` outside demo seeding:

```bash
npm run bootstrap:admin -w @medrelay/server
```

## 20. Testing Instructions

```bash
npm test -w @medrelay/server   # Vitest unit, integration, security & fast-check property tests
npm run typecheck              # Strict TypeScript check across shared, server, and client
npm run lint                   # ESLint across all workspaces
npm run build                  # Production build for shared, server, and client
```

For end-to-end Playwright + `axe-core` tests (requires running MongoDB, seeded data, and `npm run dev`):

```bash
cd client
npx playwright test
```

## 21. Security Measures

- **Authentication & Sessions**: Argon2id password hashing (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), MongoDB-backed `express-session` (`connect-mongo`), `httpOnly` + `sameSite: 'lax'` cookies (`__Host-` + `secure` in production), session regeneration on login, and idle/absolute expiration.
- **CSRF & Transport**: Synchronizer CSRF token (`X-CSRF-Token`) + `Origin` header check on mutating requests, `helmet`, strict CORS allowlist, and rate limiting.
- **RBAC & Data Isolation**: Server-side role permissions (`SUPER_ADMIN`, `NETWORK_ADMIN`, `FACILITY_ADMIN`, `INVENTORY_MANAGER`, `SUPPLY_REVIEWER`, `VIEWER`), organisation-level isolation, facility-level scoping, and server-side transfer revalidation.
- **Input & Secret Hygiene**: Zod request validation, `$`/`.` NoSQL operator stripping, and strict server-side isolation for all API keys.

## 22. Known Limitations

- Live routing (`GOOGLE_MAPS_API_KEY` / `SERPAPI_API_KEY`) and Gemini AI (`GEMINI_API_KEY`) require valid server-side API keys; without them, MedRelay uses clearly labeled Haversine route estimates and deterministic explanation fallbacks.
- Full Playwright end-to-end tests require a live MongoDB instance and running dev servers (`8080` and `5173`).
- Offline environments without npm registry access cannot run `npm audit` against external advisories.
