# 01: First Admin signs in

**What to build:** A shop owner creates the first Admin with `npm run admin:create` on the server and signs in through the API. The Admin gets a token, reads their Account data with `GET /auth/me`, and the token stops working when the session expires. Every endpoint except `GET /health` and `POST /auth/login` requires a valid token. See the spec (`.scratch/authentication/spec.md`), ADR-0003 and ADR-0004.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The first Prisma migration adds three tables. Admins and Storekeepers share the Account table; the role is a field, not a separate table.
  - **Account**: id, login (unique, stored lowercase), display name, password hash, role (`storekeeper` or `admin`), active flag (default active), created at, updated at.
  - **Session**: id, Account (at most one session per Account), expires at, created at.
  - **Session token**: id, session, token hash (unique), created at. Deleting a session deletes its tokens.
- [ ] The password policy returns the spec's rule codes for every broken rule (length 8–128, printable ASCII without space, uppercase, lowercase, digit, special character).
- [ ] Passwords are hashed with scrypt from `node:crypto` (random salt, timing-safe comparison); no new dependency is added.
- [ ] The Admin bootstrap function creates an Account with the `admin` role; it refuses a taken login and an invalid login format, and refuses a password that breaks the policy with the list of broken rules.
- [ ] `npm run admin:create -- --login <login> --name "<display name>"` asks for the password twice without echo, calls the bootstrap function, prints the result and exits non-zero on any error (mismatch, broken rules, taken login). Checked by hand.
- [ ] `POST /auth/login` with a valid login (any letter case) and password returns `200` with `token`, `expiresAt` and the Account data; the password hash never appears.
- [ ] A wrong login, a wrong password or an unknown login return `401 invalid_credentials`; a sign-in with an unknown login still computes a password hash.
- [ ] Sign-in creates a session whose expiry is `SESSION_TTL_DAYS` days (default 7) after sign-in; the database stores only a hash of the token.
- [ ] `GET /auth/me` returns `expiresAt` and the Account data for a valid token.
- [ ] A global guard protects every route by default; `GET /health` and `POST /auth/login` are marked public.
- [ ] A missing, malformed or unknown token returns `401 invalid_token`; a token at or past its expiry returns `401 session_expired`.
- [ ] Error responses have the shape `{ statusCode, code, message }`; a password failure adds `violations` with code `password_invalid`; an invalid body returns `400 validation_failed`.
- [ ] E2e tests (seam 1) cover sign-in, `/auth/me`, the default guard and both `401` codes; session expiry is tested by faking only `Date`.
- [ ] Tests of the bootstrap function (seam 2) run against the e2e database; the same function creates the first Admin in the HTTP e2e tests.
- [ ] E2e files run one after another (no file parallelism).
- [ ] `.env.example` and the README configuration table list `SESSION_TTL_DAYS`; the README explains how to create the first Admin and states that HTTPS must be provided by a reverse proxy.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
