# MedRelay — Authentication Architecture

## Overview

MedRelay uses a **first-party, server-side session authentication architecture** built on Node.js, Express, TypeScript, MongoDB, Mongoose, `express-session`, `connect-mongo`, `argon2`, and `nodemailer`. No third-party identity providers (such as Firebase Authentication or OAuth) are used.

## Authentication Flow

1. **CSRF Bootstrap**: On startup, the React client calls `GET /api/v1/auth/csrf` (`credentials: 'include'`) to receive a session-bound synchronizer token (`X-CSRF-Token`).
2. **Credential Verification**: On `POST /api/v1/auth/login`, Express validates `email` and `password` with Zod, retrieves the user from MongoDB (`+passwordHash`), and verifies the password using **Argon2id** (`memoryCost: 19456 KiB`, `timeCost: 2`, `parallelism: 1`).
3. **Session Fixation Prevention**: Upon successful verification, Express calls `req.session.regenerate(...)` to issue a new session ID and stores `userId`, `organisationId`, `role`, `createdAtMs`, `lastActivityAtMs`, and `absoluteExpiresAtMs` in MongoDB via `connect-mongo`.
4. **Cookie Delivery**: Browser receives an `HttpOnly`, `SameSite=Lax` cookie (`__Host-medrelay.sid` in production over HTTPS, `medrelay.sid` in local development).
5. **Per-Request Revalidation**: Every protected API route runs `authenticateSession`, which verifies the session, enforces idle (`30m`) and absolute (`8h`) timeouts, loads the current user from MongoDB, verifies `status === 'ACTIVE'`, and attaches `req.principal`.

## MongoDB User & Token Models

- **`User`** (`server/src/models/User.model.ts`): Stores `_id`, `fullName`, `email` (lowercased, unique), `passwordHash` (`select: false`), `passwordHistory` (`select: false`), `role`, `organisationId`, `facilityIds`, `status` (`INVITED`, `ACTIVE`, `LOCKED`, `DISABLED`), `emailVerifiedAt`, `lastLoginAt`, `passwordChangedAt`, `failedLoginAttempts`, and `lockUntil`.
- **`AuthToken`** (`server/src/models/AuthToken.model.ts`): Stores SHA-256 `tokenHash`, `type` (`invitation` | `password_reset`), `expiresAt` (MongoDB TTL index), and `consumedAt` for single-use enforcement.
