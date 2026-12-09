# MedRelay — Security Model

## 1. Authentication Architecture

- **Identity Provider**: Firebase Authentication (`firebase-admin` on the server, `firebase` Web SDK on the client).
- **Stateless Bearer Verification**: Every protected `/api/v1/*` request requires `Authorization: Bearer <firebase_id_token>`.
- **Principal Hydration**: `authenticateRequest` verifies the ID token via Firebase Admin SDK, then resolves the active `User` document in MongoDB to obtain authoritative `role`, `organisationId`, and `facilityIds`.
- **No Auth Bypass**: If Firebase credentials are not configured in the environment, `getFirebaseAuth()` throws `ExternalServiceNotConfiguredError` (`503`) rather than silently bypassing authentication.

## 2. Role-Based Access Control (RBAC)

Six roles are defined in `packages/shared/src/rbac.ts`:

| Role | Scope | Key Capabilities |
| :--- | :--- | :--- |
| `super_admin` | Platform / All Organisations | Full system & organisation management |
| `network_admin` | Assigned Organisation | All facilities, formulary, approvals, forecasts, users |
| `facility_admin` | Assigned Facilities | Facility inventory, local approvals, facility users |
| `inventory_manager` | Assigned Facilities | Lot updates, consumption logging, transfer/procurement proposals |
| `supply_chain_reviewer` | Assigned Facilities / Org | Run forecasts, review & approve transfers and procurement, AI briefs |
| `read_only_viewer` | Assigned Facilities | Read-only visibility into stock, forecasts, and proposals |

### Multi-Tenant & Facility Scoping
- **Organisation Isolation**: Every database query filters by `req.principal.organisationId`.
- **Facility Isolation**: `requireFacilityScope()` restricts facility-bound roles (`facility_admin`, `inventory_manager`, `supply_chain_reviewer`, `read_only_viewer`) to `principal.facilityIds`.

## 3. Secrets & Transport Security

- **Zero Hardcoded Secrets**: All credentials are loaded via `dotenv` / Cloud Run environment injection and validated by Zod in `server/src/config/env.ts`.
- **HTTP Hardening**: `helmet()` security headers, strict `CORS_ORIGIN` allow-list, and `1mb` JSON payload cap.
- **Input Validation**: Every request body, query string, and route parameter is validated by Zod (`validateRequest`) before reaching any controller or service.
- **Audit Logging**: Sensitive mutations, approvals, and access denials are recorded in the append-only `AuditEvent` collection and emitted as structured JSON logs to Cloud Logging.
