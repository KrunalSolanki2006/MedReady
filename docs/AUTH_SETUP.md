# MedRelay — Authentication Setup & Demo Access

## 1. Environment Variables (`server/.env`)

```env
NODE_ENV=development
PORT=8080
MONGODB_URI=mongodb://localhost:27017/medrelay
SESSION_SECRET=<generate-a-strong-32+-char-secret>
FRONTEND_URL=http://localhost:5173
CORS_ORIGIN=http://localhost:5173
SESSION_IDLE_MINUTES=30
SESSION_ABSOLUTE_HOURS=8
INVITATION_EXPIRY_HOURS=48
RESET_TOKEN_EXPIRY_MINUTES=30

# Optional SMTP (Nodemailer)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=no-reply@medrelay.local
```

## 2. Bootstrapping Initial `SUPER_ADMIN` (Production & Local)

No public API endpoint can create a `SUPER_ADMIN`. Use the CLI bootstrap script:

```bash
BOOTSTRAP_ADMIN_EMAIL=admin@your-org.org BOOTSTRAP_ADMIN_PASSWORD="Strong!Password123" npm run bootstrap:admin -w @medrelay/server
```

## 3. Seeding Development Demo Roles (Non-Production Only)

1. Seed facilities, medicines, lots, and consumption history:
   ```bash
   npm run seed -w @medrelay/server
   ```
2. Seed the 6 demo role accounts (`SUPER_ADMIN`, `NETWORK_ADMIN`, `FACILITY_ADMIN`, `INVENTORY_MANAGER`, `SUPPLY_REVIEWER`, `VIEWER`):
   ```bash
   DEMO_SEED_PASSWORD="Demo!Password123" npm run seed:auth -w @medrelay/server
   ```
   *(If `DEMO_SEED_PASSWORD` is omitted, a random password is generated and printed once to stdout. This script refuses to run when `NODE_ENV=production`.)*

### Demo Accounts Created
- `super.admin@medrelay-sim.local` (`SUPER_ADMIN`)
- `network.admin@medrelay-sim.local` (`NETWORK_ADMIN`)
- `facility.admin@medrelay-sim.local` (`FACILITY_ADMIN`)
- `inventory.manager@medrelay-sim.local` (`INVENTORY_MANAGER`)
- `supply.reviewer@medrelay-sim.local` (`SUPPLY_REVIEWER`)
- `viewer@medrelay-sim.local` (`VIEWER`)
