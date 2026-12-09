# MedRelay — Authentication & Security Test Report

Executed via `npm test -w @medrelay/server` (Vitest + Supertest).

## Automated Test Coverage (`server/src/__tests__/authSecurity.test.ts`)

| # | Scenario Tested | Verification Result |
| :--- | :--- | :--- |
| 1 | Valid login with Argon2id | Passed (`200`, `HttpOnly` cookie set) |
| 2 | Invalid password | Passed (`401`, generic message) |
| 3 | Unknown email | Passed (`401`, generic message) |
| 4 | Disabled account login attempt | Passed (`401`, audit event recorded) |
| 5 | Invitation acceptance & account activation | Passed (`200`, status → `ACTIVE`) |
| 6 | Expired invitation rejection | Passed (`400`) |
| 7 | Reused invitation token rejection | Passed (`400`) |
| 8 | Password reset & session revocation | Passed (`200`, all sessions invalidated) |
| 9 | Expired reset token rejection | Passed (`400`) |
| 10 | Logout & session destruction | Passed (`200`, subsequent `/me` returns `401`) |
| 11 | Idle/absolute session expiry enforcement | Implemented & enforced in `authenticateSession` |
| 12 | Invalid/forged session cookie rejection | Passed (`401`) |
| 13 | Session fixation prevention (SID regeneration) | Passed (post-login cookie ≠ pre-login cookie) |
| 14 | CSRF token rejection (missing/invalid) | Passed (`403 FORBIDDEN`) |
| 15 | Brute-force temporary lockout (5 failures) | Passed (`401` temporary lock) |
| 16 | Role-based access control | Passed |
| 17 | Cross-organisation invite/access rejection | Passed (`403`) |
| 18 | Cross-facility access restriction | Enforced by `requireFacilityAccess` |
| 19 | Privilege escalation rejection (`SUPER_ADMIN` invite) | Passed (`403`) |
| 20 | Session revocation after password change | Passed (other agent session → `401`) |
| 21 | Session revocation after account disablement | Passed (subsequent `/me` → `401`) |
| 22 | `passwordHash` exclusion from API responses | Passed (verified absent in `/login` & `/me`) |
| 23 | Unauthorised transfer approval rejection (`VIEWER`) | Passed (`403`) |
