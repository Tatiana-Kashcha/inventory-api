# 02: Shared session across devices and sign-out

**What to build:** A Staff member who signs in on a second device joins their active session instead of starting a new one, and the session keeps its original expiry. Signing out on any device signs out every device of the Account. Expired sessions are cleaned up on every sign-in. See the spec (`.scratch/authentication/spec.md`) and ADR-0003.

**Blocked by:** 01 (First Admin signs in).

**Status:** ready-for-agent

- [ ] Sign-in while the Account has an active session adds a new token to that session; the response `expiresAt` is the session's original expiry, not a new one.
- [ ] Sign-in when the Account's session has expired replaces it with a new session.
- [ ] Both tokens of a shared session work for `GET /auth/me` and expire at the same moment.
- [ ] `POST /auth/logout` returns `204` and ends the session: every token of the Account then gets `401 invalid_token`.
- [ ] `POST /auth/logout` with an expired token returns `401 session_expired` and changes nothing.
- [ ] Every successful sign-in deletes all expired sessions in the database.
- [ ] E2e tests (seam 1) cover the two-device scenarios, sign-out from either device and expiry with a faked `Date`.
- [ ] The README endpoint list includes `POST /auth/logout`.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
