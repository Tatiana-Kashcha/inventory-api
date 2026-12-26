# 3. Database sessions, one shared session per account

- Status: accepted
- Date: 2026-12-26

## Context

Staff members sign in to the API from several devices, some of them shared
(for example, a scanner on the shop floor). Signing out must take effect at
once on every device. The API runs as one process with SQLite
(ADR-0001), so there is no need to verify tokens without the database.

## Decision

- Authentication uses sessions stored in the database, not JWT.
- On sign-in the client gets a random opaque token in the response body.
  The database stores only a hash of the token.
- The client sends the token in the `Authorization: Bearer <token>` header.
  The API does not use cookies.
- An account has at most one active session, shared by all its devices.
  Each device gets its own token; all tokens of the account belong to the
  same session.
- A session lives a fixed time from the first sign-in: `SESSION_TTL_DAYS`,
  7 days by default. Signing in on another device joins the active session
  and does not extend it.
- Sign-out ends the session, so every device of the account is signed out.
  A password change (by the staff member or by an Admin) and
  deactivation of the account end the session too.
- A request with an expired token gets `401` with the code
  `session_expired`; a missing, unknown or signed-out token gets `401` with
  `invalid_token`. No endpoint, sign-out included, accepts an expired token.
- Expired sessions are deleted from the database on every sign-in.

## Considered options

- **JWT.** Rejected: a JWT cannot be revoked before it expires without a
  revocation list in the database, so sign-out would not act at once. Its main benefit, no database lookup, does not matter for one
  process with SQLite.
- **HttpOnly cookie.** Rejected for now: it needs CSRF protection and is
  awkward for non-browser clients. The client type is not chosen yet. A
  cookie can be added later without changing the session table.
- **One session per device.** Rejected: devices of one account would expire
  at different times, and a forgotten device could stay signed in after the
  staff member signed out elsewhere.

## Consequences

- Every authenticated request reads the session from SQLite.
- A staff member signs in again on all devices at most every 7 days, even
  when a device joined the session only recently.
- To sign out a lost device, the staff member signs in on any device and
  signs out.
