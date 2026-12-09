# MedRelay — Session Security & CSRF Protection

## Session Store & Cookie Configuration

- **Store**: MongoDB `sessions` collection via `connect-mongo` (with TTL cleanup). Express's default `MemoryStore` is never used.
- **Cookie Flags**:
  - `httpOnly: true` (inaccessible to `document.cookie` / XSS)
  - `secure: true` in `production`
  - `sameSite: 'lax'`
  - `path: '/'`, no `Domain` attribute
  - Cookie name: `__Host-medrelay.sid` in production, `medrelay.sid` in development
- **Expiration**:
  - Idle timeout: `SESSION_IDLE_MINUTES` (default `30` minutes, rolling)
  - Absolute timeout: `SESSION_ABSOLUTE_HOURS` (default `8` hours)

## Session Lifecycle & Revocation

- **Login**: Regenerates session ID (`req.session.regenerate`) to prevent session fixation.
- **Logout**: Destroys server-side session in MongoDB and clears cookie.
- **Password Change**: Revokes all other sessions for the user (`revokeUserSessions(userId, currentSessionId)`).
- **Password Reset**: Revokes all active sessions for the user.
- **Admin Role Change / Disablement**: Immediately revokes all active sessions for the affected user.

## CSRF Protection

- All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) under `/api/v1` require a valid `X-CSRF-Token` header verified via `crypto.timingSafeEqual` against `req.session.csrfToken`, plus `Origin` header validation against `CORS_ORIGIN`.
- Credentials and tokens are never stored in `localStorage` or `sessionStorage`.
