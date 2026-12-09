# MedRelay — API Design

## 1. Conventions

- **Base Path**: `/api/v1` (plus `/health` and `/health/ready` at root for Cloud Run probes)
- **Validation**: All payloads validated with Zod schemas from `@medrelay/shared`
- **Request Tracing**: Every response includes `X-Request-Id` header and `meta.requestId`

## 2. Standard Response Envelopes

### Success (`2xx`)
```json
{
  "success": true,
  "data": {},
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 25,
      "totalItems": 120,
      "totalPages": 5
    },
    "requestId": "uuid",
    "timestamp": "2026-12-09T10:00:00.000Z"
  }
}
```

### Error (`4xx` / `5xx`)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": [{ "field": "proposedQuantity", "message": "Must be positive" }],
    "requestId": "uuid",
    "timestamp": "2026-12-09T10:00:00.000Z"
  }
}
```

## 3. Planned Module Endpoints (Stages 2–4)

| Module | Endpoint Prefix | Core Operations |
| :--- | :--- | :--- |
| Health | `GET /health`, `GET /health/ready` | Liveness, DB readiness, integration status |
| Status | `GET /api/v1/status` | Registered module capability manifest |
| Facilities | `/api/v1/facilities` | List, create, update facility & storage capacity |
| Medicines | `/api/v1/medicines` | Formulary CRUD & reorder thresholds |
| Inventory Lots | `/api/v1/inventory-lots` | Lot intake, reserve, quarantine, FEFO query |
| Consumption | `/api/v1/consumption` | Daily dispensing log & outlier flagging |
| Stockout Intelligence | `/api/v1/intelligence/stockouts` | Compute & query `ForecastSnapshot` |
| Expiry Intelligence | `/api/v1/intelligence/expiry` | Compute expiry-before-consumption risk |
| Smart Redistribution | `/api/v1/redistribution` | Find donor-safe matches & route feasibility |
| Transfer Approvals | `/api/v1/transfers` | Propose, approve, reject, dispatch, complete |
| Procurement | `/api/v1/procurement` | Net-shortfall proposals & PO approval |
| AI Decision Center | `/api/v1/ai-decisions` | Grounded Gemini operational decision briefs |
| Audit & Settings | `/api/v1/audit-events`, `/api/v1/users` | Immutable audit feed & RBAC user management |
