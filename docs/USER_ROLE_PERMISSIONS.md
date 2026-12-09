# MedRelay — User Roles & Permissions

All role definitions and permission mappings are centralised in `packages/shared/src/rbac.ts` and enforced on the backend by `requireRole`, `requirePermission`, `requireOrganisationAccess`, and `requireFacilityAccess` (`server/src/middleware/auth.ts`).

| Role | Scope | Key Capabilities |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | Platform-wide | Full organisation administration, manage `NETWORK_ADMIN`, facilities, users, and all operational modules. Bootstrapped via CLI only. |
| `NETWORK_ADMIN` | Assigned Organisation | Manage facilities, formulary, users (except `SUPER_ADMIN`), network-wide inventory, forecasts, transfers, and procurement. |
| `FACILITY_ADMIN` | Assigned Facilities | Manage authorised facilities, facility staff, inventory, local approvals, and audit logs. |
| `INVENTORY_MANAGER` | Assigned Facilities | Manage medicine inventory, record stock adjustments & consumption, propose transfers and procurement. |
| `SUPPLY_REVIEWER` | Assigned Facilities | Run forecasts, review & approve/reject permitted transfers and procurement proposals, generate AI briefs. |
| `VIEWER` | Assigned Facilities | Read-only access to explicitly permitted inventory, forecasts, transfers, and procurement views. |

## Privilege Escalation & Tenant Isolation Rules
- Frontend role claims are never trusted; permissions are resolved from MongoDB on every request.
- `POST /api/v1/auth/invitations` strictly forbids inviting `SUPER_ADMIN`.
- Non-`SUPER_ADMIN` users are blocked from accessing or inviting users in another `organisationId`.
- Facility-scoped users are restricted to their assigned `facilityIds`.
