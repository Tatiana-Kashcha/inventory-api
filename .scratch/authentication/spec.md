# Spec: Staff authentication

Status: ready-for-agent

## Problem Statement

The inventory API has no authentication. Anyone who can reach it could read
and later change the shop's inventory. The deployment place is not chosen
yet, so the API may become reachable from the internet. The shop needs only
its own Staff members to use the API, an Admin who manages their Accounts,
and a way to create the first Admin when no Account exists yet.

## Solution

Every endpoint requires a signed-in Staff member, except `GET /health` and
`POST /auth/login`. A Staff member signs in with a login and a password and
gets a token. The token works on all their devices as one shared session that
lasts a fixed 7 days from the first sign-in. Signing out on any device signs
out every device.

There are two roles: Storekeeper and Admin. An Admin has every right of a
Storekeeper and also manages Accounts through the API: creates them, lists
them, changes the role and display name, sets a new password, deactivates
and activates them. There is no self-registration (ADR-0004). The first
Admin is created by a CLI script on the server. A Staff member can change
their own password.

Session design is recorded in ADR-0003, no self-registration in ADR-0004.
Terms follow `GLOSSARY.md`.

## User Stories

### Signing in and out

1. As a Staff member, I want to sign in with my login and password, so that I can use the API.
2. As a Staff member, I want my login to work in any letter case, so that `Ivan.Petrenko` and `ivan.petrenko` both sign me in.
3. As a Staff member, I want the sign-in response to include my token, the session expiry time and my Account data, so that my client can show my name and the functions of my role at once.
4. As a Staff member, I want to sign in on a second device and join my active session, so that all my devices behave as one.
5. As a Staff member, I want a sign-in on a second device not to extend my session, so that every device signs out at the same time.
6. As a Staff member, I want the sign-in response on a second device to show the real expiry of the shared session, so that my client knows when I must sign in again.
7. As a Staff member, I want to sign out on any device and be signed out on all devices, so that no forgotten device stays signed in.
8. As a Staff member who lost a device, I want to sign in on another device and sign out, so that the lost device can no longer use my Account.
9. As a Staff member, I want my session to end 7 days after my first sign-in, so that a forgotten shared device does not stay signed in for long.
10. As a Staff member, I want a clear `session_expired` error when my session has ended, so that my client can tell me to sign in again.
11. As a Staff member, I want an `invalid_token` error when my token is missing, unknown or signed out, so that my client can tell this case from an expired session.
12. As a Staff member, I want `GET /auth/me` to return my Account data and session expiry, so that my client can check the session after a restart and see role changes.
13. As a Staff member, I want the same `invalid_credentials` error for a wrong login, a wrong password or a Deactivated account, so that strangers cannot learn which logins exist.

### Protection against password guessing

14. As a Staff member, I want sign-in with my login to be refused for 15 minutes after 5 failed attempts in a row, so that nobody can guess my password.
15. As a Staff member, I want a successful sign-in to reset the failed-attempt count, so that an old typo does not lock me out later.
16. As a Staff member, I want a refused sign-in during the lock to return `too_many_attempts`, so that my client can tell me to wait.
17. As a shop owner, I want logins that do not exist to be counted and locked the same way, so that the `too_many_attempts` error does not reveal which logins exist.
18. As a shop owner, I want every endpoint except `GET /health` and `POST /auth/login` to require a signed-in Staff member by default, so that a new endpoint is never public by mistake.

### Own password

19. As a Staff member, I want to change my own password by giving my current password and a new one, so that the Admin no longer knows my password.
20. As a Staff member, I want a password change to sign out all my devices, so that anyone who knew my old password loses access.
21. As a Staff member, I want a clear error when my current password is wrong, so that I know why the change failed.
22. As a Staff member, I want the list of broken password rules when my new password is refused, so that I can fix it in one try.

### Password rules

23. As a shop owner, I want passwords of 8 to 128 characters, so that they are hard to guess and still fit any client.
24. As a shop owner, I want every password to contain an uppercase letter, a lowercase letter, a digit and a special character, so that passwords are not trivial.
25. As a shop owner, I want passwords to contain only Latin letters, digits and printable ASCII special characters without space, so that they can be typed on any device.
26. As an Admin, I want each broken password rule to have its own code, so that a client can show a helper text next to the password field.
27. As a shop owner, I want the same password rules in the API and in the CLI script, so that no Account gets a weaker password.

### Managing Accounts (Admin)

28. As an Admin, I want to create an Account with a login, a display name, a password and a role, so that a new Staff member can sign in.
29. As an Admin, I want the role to be required when I create an Account, so that I never create an Admin by mistake.
30. As an Admin, I want a `login_taken` error when the login already exists, so that I choose another login.
31. As an Admin, I want a clear error when a login breaks the login format, so that I fix it.
32. As an Admin, I want to list all Accounts with login, display name, role, state and dates, so that I see who has access.
33. As an Admin, I want Deactivated accounts in the list, so that I can activate them again.
34. As an Admin, I want to change the role of an Account, so that a Storekeeper can become an Admin and back.
35. As an Admin, I want a role change to take effect on the Staff member's next request, so that I do not have to wait for their session to end.
36. As an Admin, I want to change the display name of an Account, so that I can fix a typo or a changed name.
37. As an Admin, I want to set a new password for an Account, so that a Staff member who forgot their password can sign in again.
38. As an Admin, I want setting a new password to sign out all devices of that Account, so that the old password and old tokens stop working.
39. As an Admin, I want to deactivate an Account, so that a Staff member who left the shop can no longer sign in.
40. As an Admin, I want deactivation to end the Account's session at once, so that the Staff member loses access immediately.
41. As an Admin, I want to activate a Deactivated account, so that a returning Staff member can sign in again.
42. As an Admin, I want Accounts never to be deleted, so that later records keep their author.
43. As an Admin, I want a `last_admin` conflict when an action would leave no active Admin, so that the shop never loses Account management by mistake.
44. As an Admin, I want to change my own role or deactivate myself when another active Admin exists, so that I can hand over the role.
45. As an Admin, I want a `not_found` error for an unknown Account id, so that my client can show it.
46. As a Storekeeper, I want a `forbidden` error on Account management endpoints, so that my client knows these functions are not for me.
47. As an Admin, I want password hashes never to appear in any response, so that they cannot leak through the API.

### First Admin and recovery (CLI)

48. As a shop owner, I want to create the first Admin with a CLI script on the server, so that someone can sign in to a fresh installation.
49. As a shop owner, I want the script to ask for the password twice without showing it, so that the password does not land in shell history or on screen.
50. As a shop owner, I want the script to refuse a password that breaks the rules and to list the broken rules, so that the first Admin has a strong password.
51. As a shop owner, I want the script to refuse a login that already exists, so that it never changes an existing Account.
52. As a shop owner, I want the script to work while the API is running, so that I do not have to stop the shop's work.
53. As a shop owner who forgot the only Admin password, I want to create a second Admin with the script, so that I can set a new password for the first Admin through the API.

### Operations

54. As an operator, I want to set the session lifetime with `SESSION_TTL_DAYS`, so that the shop can change it without a code change.
55. As an operator, I want the README to state that HTTPS must be provided by a reverse proxy, so that passwords and tokens are never sent in plain text.
56. As an operator, I want expired sessions removed from the database on every sign-in, so that the session table does not grow without limit.

## Implementation Decisions

### Modules

- **Password policy**: a pure module. Input: a password. Output: the list of broken rule codes (empty when the password is valid). Used by the Account management endpoints, the own-password endpoint and the CLI.
- **Password hashing**: scrypt from `node:crypto` with a random salt per password and a timing-safe comparison. The stored value carries its salt and parameters. No new dependency.
- **Accounts**: creates and changes Accounts, enforces the login format, login uniqueness and the last-Admin rule.
- **Sessions**: signs in (joins or creates the shared session), resolves a token to an Account and session, ends a session, deletes expired sessions.
- **Sign-in lock**: in-memory counter of consecutive failed sign-ins per normalized login, including logins that do not exist. In-memory is acceptable because the API runs as one process (ADR-0001); a restart clears the counters.
- **Auth module**: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/password`.
- **Staff module**: the Admin-only `/staff` endpoints.
- **Global auth guard**: applied to every route. A route is public only when it carries an explicit public marker (`GET /health`, `POST /auth/login`). A separate marker restricts a route to the Admin role; without it any signed-in Staff member may call the route. The guard reads the Account from the database on every request, so a role change or deactivation acts on the next request.
- **Admin bootstrap**: a function that takes login, display name and password, applies the password policy and login rules, and creates an Account with the `admin` role. It fails when the login is taken. The CLI script `npm run admin:create -- --login <login> --name "<display name>"` is a thin wrapper: it parses arguments, asks for the password twice without echo, calls the function, prints the result and exits non-zero on error. The script must not need a new runtime dependency.

### Schema

- **Account**: id, login (unique, stored lowercase), display name, password hash, role (`storekeeper` or `admin`), active flag, created at, updated at.
- **Session**: id, Account (at most one session per Account), expires at, created at.
- **Session token**: id, session, token hash (unique), created at. One row per device. Deleting a session deletes its tokens.
- Tokens are 32 random bytes from `node:crypto`, encoded base64url. The database stores only a SHA-256 hash of the token.

### Rules

- **Login format**: 3–32 characters, `a–z`, `0–9`, `.`, `-`, `_`. Input is lowercased before validation and lookup. The login cannot be changed after creation.
- **Display name**: required, 1–100 characters, any characters, not unique.
- **Password**: 8–128 characters; only printable ASCII without space (codes 33–126); at least one `A–Z`, one `a–z`, one `0–9` and one special character (printable ASCII that is not a letter or digit). Rule codes: `password_too_short`, `password_too_long`, `password_invalid_characters`, `password_missing_uppercase`, `password_missing_lowercase`, `password_missing_digit`, `password_missing_special`.
- Sign-in does not check password rules; it only compares the password with the hash.
- **Session lifetime**: `SESSION_TTL_DAYS`, a positive integer, default 7. The expiry is fixed when the session is created. Signing in while the Account has an active session adds a token to that session and keeps its expiry. Signing in when the session has expired deletes it and creates a new one.
- On every successful sign-in, all expired sessions in the database are deleted.
- A session is expired when the server time is at or past its expiry.
- **Ending the session** (all tokens of the Account): sign-out, own password change, a new password set by an Admin, deactivation.
- **Sign-in lock**: a failed sign-in (unknown login, wrong password, Deactivated account) increments the counter for the normalized login. At 5 failures in a row the login is locked for 15 minutes from the 5th failure. During the lock every sign-in with that login gets `429 too_many_attempts`, even with the right password. A successful sign-in resets the counter. Sign-in with an unknown login still computes a password hash, so its response time does not reveal that the login does not exist.
- **Last Admin**: a role change from `admin` or a deactivation that would leave no active Account with the `admin` role is refused with `409 last_admin`.

### API contract

Error responses have the shape `{ "statusCode": <number>, "code": "<code>", "message": "<English text>" }`. A password rule failure adds `"violations": ["<rule code>", ...]` and uses the code `password_invalid`. Messages are in English; clients rely on codes. Request bodies are validated without a new dependency; a missing or wrongly typed field gives `400 validation_failed`.

Account data in responses: `id`, `login`, `displayName`, `role`, `active`, `createdAt`, `updatedAt`. The password hash never appears.

| Endpoint | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /auth/login` | public | `login`, `password` | `200` `{ token, expiresAt, account }` | `401 invalid_credentials`, `429 too_many_attempts`, `400 validation_failed` |
| `POST /auth/logout` | signed in | — | `204` | `401` |
| `GET /auth/me` | signed in | — | `200` `{ expiresAt, account }` | `401` |
| `POST /auth/password` | signed in | `currentPassword`, `newPassword` | `204`, session ended | `400 current_password_incorrect`, `400 password_invalid`, `401` |
| `POST /staff` | Admin | `login`, `displayName`, `password`, `role` | `201` account | `400 invalid_login`, `400 password_invalid`, `400 validation_failed`, `409 login_taken` |
| `GET /staff` | Admin | — | `200` array of accounts, ordered by login, Deactivated accounts included | — |
| `PATCH /staff/:id` | Admin | `role` and/or `displayName` | `200` account | `400 validation_failed`, `404 not_found`, `409 last_admin` |
| `POST /staff/:id/password` | Admin | `password` | `204`, session of that Account ended | `400 password_invalid`, `404 not_found` |
| `POST /staff/:id/deactivate` | Admin | — | `200` account, session ended | `404 not_found`, `409 last_admin` |
| `POST /staff/:id/activate` | Admin | — | `200` account | `404 not_found` |

- Every endpoint that needs a signed-in Staff member answers `401 session_expired` for an expired token and `401 invalid_token` for a missing, malformed, unknown or signed-out token, or a token of a Deactivated account.
- A Storekeeper calling an Admin endpoint gets `403 forbidden`.
- Deactivating a Deactivated account or activating an active one succeeds and changes nothing.
- An Admin who sets their own password through `/staff/:id/password` or deactivates themselves also ends their own session.

### Documentation

- `.env.example` and the README configuration table get `SESSION_TTL_DAYS`.
- The README gets: how to create the first Admin, the endpoint list, and the requirement that HTTPS is provided by a reverse proxy.

## Testing Decisions

- Tests check external behaviour only: HTTP status codes, response bodies, and what a later request can or cannot do. They do not inspect tables, hashes or in-memory counters.
- **Seam 1, the HTTP API**: e2e tests with supertest against the whole application and the e2e database, like the existing `GET /health` e2e test. They cover sign-in, sign-out, `/auth/me`, own password change, every `/staff` endpoint, password and login rules, error codes, the default auth requirement for routes, the Admin-only restriction and the sign-in lock.
- **Time**: tests of the 7-day session and the 15-minute lock fake only `Date` with Vitest fake timers, so the application in the same process sees the moved clock. No clock abstraction is added to the code.
- **Seam 2, Admin bootstrap**: tests call the bootstrap function directly against the e2e database: it creates an Admin who can then sign in through the API, refuses a taken login, and refuses a password that breaks the rules. The same function creates the first Admin in the HTTP e2e tests. The CLI wrapper (argument parsing, hidden prompt) is checked by hand, not by automated tests.
- The password policy is exercised through both seams; it gets no separate unit tests unless a rule is hard to reach through them.
- **Isolation**: all e2e files share one SQLite file. Each test uses its own unique logins, so tests do not depend on each other's data. E2e files run one after another (no file parallelism) to avoid SQLite write locks and interference with the in-memory sign-in lock.
- Prior art: the `GET /health` e2e test and the e2e global setup that recreates the test database and applies migrations.

## Out of Scope

- Self-registration (ADR-0004).
- Password reset by email or any email storage.
- Cookie-based tokens and CSRF protection.
- Sign-in without a password (QR code, pairing code).
- Deleting Accounts.
- Changing a login after creation.
- Forced password change after the first sign-in.
- Rate limiting by IP address.
- HTTPS inside the application.
- Further CLI scripts (setting passwords, activating Accounts, changing roles).
- Pagination of the Account list.
- An audit log of who changed what.
- Any client or UI.
- Running more than one API instance (the sign-in lock is in-memory).

## Further Notes

- The project has no Prisma migrations yet; this feature adds the first one.
- Endpoints for inventory do not exist yet. When they are added, they require a signed-in Staff member and are open to both roles unless marked Admin-only.
- The sign-in lock lets anyone who knows a login keep that Staff member out for 15 minutes at a time. This was accepted in exchange for stopping distributed password guessing.
