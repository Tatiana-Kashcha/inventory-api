# 04: Admin creates and lists Accounts

**What to build:** An Admin creates Accounts for new Staff members with a login, a display name, a password and a role, and sees the list of all Accounts. A Storekeeper created this way can sign in. Account management is open only to Admins. See the spec (`.scratch/authentication/spec.md`) and ADR-0004.

**Blocked by:** 01 (First Admin signs in).

**Status:** done

- [x] A route marker restricts a route to the Admin role; a Storekeeper calling such a route gets `403 forbidden`.
- [x] `POST /staff` with `login`, `displayName`, `password` and `role` returns `201` and the Account data; `role` is required and must be `storekeeper` or `admin`.
- [x] The login is stored lowercase; a taken login (any letter case) returns `409 login_taken`; a login that breaks the format returns `400 invalid_login`.
- [x] A password that breaks the policy returns `400 password_invalid` with the list of broken rules.
- [x] A display name outside 1–100 characters or a missing field returns `400 validation_failed`.
- [x] `GET /staff` returns all Accounts ordered by login, with `id`, `login`, `displayName`, `role`, `active`, `createdAt`, `updatedAt`; no password hash.
- [x] A Storekeeper created through `POST /staff` can sign in and gets `403 forbidden` on `/staff`.
- [x] E2e tests (seam 1) cover creation, listing, every error above and the Storekeeper's `403`.
- [x] The README endpoint list includes the `/staff` endpoints of this ticket.
- [x] `npm run lint`, `npm test` and `npm run test:e2e` pass.
