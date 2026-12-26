# 4. No self-registration: admins create accounts

- Status: accepted
- Date: 2026-12-26

## Context

Only staff members of the shop may use the API. The API may be reachable
from the internet (the deployment place is not chosen yet). Someone has to
create the first account before anyone can sign in.

## Decision

- The API has no registration endpoint. Only an Admin creates
  accounts, through `POST /staff`.
- The first Admin is created by a CLI script on the server:
  `npm run admin:create`. It asks for the password interactively, so the
  password does not land in shell history or in a file.
- The script is also the recovery path when no Admin can sign in:
  create a new Admin, sign in, and fix the old account through the
  API.
- An action that would leave no active Admin is refused with
  `409 Conflict`.

## Considered options

- **Open registration** (`POST /auth/register`). Rejected: anyone who can
  reach the API could create an account and read the inventory.
- **First Admin from environment variables.** Rejected: the
  password stays in plain text in `.env`.
- **First-run setup endpoint** that works while no account exists.
  Rejected: on a public API a stranger could call it first.
- **Seeded default password** (for example `admin/admin`). Rejected: if
  nobody changes it, everyone knows how to sign in.

## Consequences

- Creating the first Admin, or recovering access, needs shell
  access to the server.
- Staff members cannot reset a forgotten password themselves; an
  Admin sets a new one.
