# MedRelay — Complete API Documentation

All `/api/v1/*` endpoints return the standard `ApiResponse<T>` envelope (`{ success, data, meta }` or `{ success: false, error: { code, message, details, requestId, timestamp } }`). Mutating requests require a valid session cookie and `X-CSRF-Token` header.

## Authentication & Sessions (`/api/v1/auth`)
- `GET /csrf` — Issue/retrieve session-bound CSRF token.
- `POST /login` — Authenticate with `{ email, password }` (Argon2id + rate limit + SID regeneration).
- `POST /logout` — Destroy server-side session and clear cookie.
- `GET /me` — Return current authenticated user profile & permissions.
- `POST /invitations` — Admin (`user:manage`) invites user (never `SUPER_ADMIN`).
- `POST /accept-invitation` — Consume single-use invitation token and set password.
- `POST /forgot-password` — Request password reset email (generic response).
- `POST /reset-password` — Consume reset token, update password, revoke all sessions.
- `POST /change-password` — Update password and revoke other sessions.
- `GET /sessions`, `DELETE /sessions/:sessionId`, `POST /sessions/revoke-others` — Session management.

## Supply Intelligence & Operations (`/api/v1/*`)
- `GET /health`, `GET /health/ready` — Service & DB readiness probes.
- `GET /api/v1/dashboard/summary` — Network KPIs & top decisions.
- `GET /api/v1/facilities`, `POST /api/v1/facilities`, `GET /api/v1/facilities/:id` — Facility CRUD.
- `GET /api/v1/medicines`, `POST /api/v1/medicines`, `GET /api/v1/medicines/:id` — Formulary CRUD.
- `GET /api/v1/inventory`, `POST /api/v1/inventory`, `PATCH /api/v1/inventory/:id` — Lot-level inventory.
- `GET /api/v1/consumption`, `POST /api/v1/consumption` — Daily consumption logging.
- `GET /api/v1/forecasts`, `POST /api/v1/forecasts/run` — Lot-aware FEFO stockout simulation.
- `GET /api/v1/expiry` — Batch expiry buckets & projected waste.
- `GET /api/v1/redistribution/candidates`, `POST /api/v1/redistribution/propose` — Donor-safe redistribution.
- `GET /api/v1/transfers`, `POST /api/v1/transfers` (supports `Idempotency-Key`), `POST /api/v1/transfers/:id/{submit|approve|reject|fulfill|cancel}` — Transfer workflow.
- `GET /api/v1/procurement`, `POST /api/v1/procurement/generate`, `GET /api/v1/procurement/proposals`, `PATCH /api/v1/procurement/proposals/:id/status` — Procurement planning.
- `GET /api/v1/decisions`, `POST /api/v1/decisions/ai-brief` — Decision intelligence & Gemini explanation.
- `GET /api/v1/integrations/status`, `/maps/search`, `/maps/place/:placeId`, `/maps/autocomplete`, `/maps/traffic` — Integrations & SerpAPI diagnostics.
- `GET /api/v1/audit` — Immutable audit log.
- `GET /api/v1/users`, `PATCH /api/v1/users/:id` — Admin user management.
