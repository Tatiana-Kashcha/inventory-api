# inventory-api

Inventory API for a small shop. Built with Nest.js, Prisma and SQLite.

Staff members sign in with a login and a password. Every endpoint except
`GET /health` and `POST /auth/login` requires a signed-in Staff member.

## Requirements

- Node.js 24 or later (see `.nvmrc`)
- npm

## Setup

```sh
npm install
cp .env.example .env   # optional: the defaults work without it
npx prisma migrate deploy
```

`npm install` also generates the Prisma client.

## Run

```sh
npm run start:dev   # watch mode
npm run build && npm run start:prod
```

Check that the server works:

```sh
curl http://localhost:3000/health
# {"status":"ok","database":"up"}
```

`GET /health` runs `SELECT 1` on the database. It returns `200` when the
database answers and `503` when it does not.

## HTTPS

The API itself speaks plain HTTP. Passwords and tokens must never travel in
plain text, so in any deployment reachable over a network put the API behind a
reverse proxy (for example nginx or Caddy) that provides HTTPS.

## First Admin

The API has no self-registration (ADR-0004). Create the first Admin on the
server:

```sh
npm run build   # once, if dist/ is missing or older than the source
npm run admin:create -- --login <login> --name "<display name>"
```

The script runs the built code in `dist/`. It first checks the login and the
display name, then asks for the password twice without showing
it, and creates an Account with the `admin` role. It refuses a taken login, a
login outside the format (3–32 characters: `a–z`, `0–9`, `.`, `-`, `_`) and a
password that breaks the password rules, and lists the broken rules. It exits
with a non-zero code on any error. It can run while the API is running.

If nobody can sign in as an Admin any more, create a new Admin with the same
script.

Password rules: 8–128 characters, printable ASCII without space, at least one
uppercase letter, one lowercase letter, one digit and one special character.

## Authentication

Sign in to get a token, then send it in the `Authorization: Bearer <token>`
header. The session ends `SESSION_TTL_DAYS` days after sign-in.

All devices of an Account share one session. A sign-in on another device
joins the active session and keeps its expiry. Signing out on any device signs
out every device.

| Endpoint              | Access    | Request                          | Result                                 |
| --------------------- | --------- | -------------------------------- | -------------------------------------- |
| `POST /auth/login`    | public    | `login`, `password`              | `200 { token, expiresAt, account }`    |
| `POST /auth/logout`   | signed in | —                                | `204`, every device of the Account out |
| `GET /auth/me`        | signed in | —                                | `200 { expiresAt, account }`           |
| `POST /auth/password` | signed in | `currentPassword`, `newPassword` | `204`, every device of the Account out |

`POST /auth/password` changes the Staff member's own password. After the
change every token of the Account stops working, so the Staff member signs in
again with the new password. A wrong current password returns
`400 current_password_incorrect` and changes nothing; it does not count as a
failed sign-in. A new password that breaks the password rules returns
`400 password_invalid`.

Errors have the shape `{ "statusCode": 401, "code": "invalid_token", "message": "..." }`.
Clients rely on `code`: `invalid_credentials`, `invalid_token`,
`session_expired`, `forbidden`, `validation_failed`,
`invalid_login`, `login_taken`, `not_found`, `last_admin`,
`password_invalid`, `current_password_incorrect`, `invalid_sku`,
`sku_taken`, `unit_locked`, `invalid_quantity`, `insufficient_stock`,
`not_reversible`, `already_reversed`. A `password_invalid` error also has
`"violations"`, the list of broken password rules.

## Accounts

Only an Admin manages Accounts. A Storekeeper gets `403 forbidden` on these
endpoints.

| Endpoint                     | Access | Request                                    | Result                                 |
| ---------------------------- | ------ | ------------------------------------------ | -------------------------------------- |
| `POST /staff`                | Admin  | `login`, `displayName`, `password`, `role` | `201` account                          |
| `GET /staff`                 | Admin  | —                                          | `200` all accounts, by login           |
| `PATCH /staff/:id`           | Admin  | `role` and/or `displayName`                | `200` account                          |
| `POST /staff/:id/password`   | Admin  | `password`                                 | `204`, every device of the Account out |
| `POST /staff/:id/deactivate` | Admin  | —                                          | `200` account, every device of it out  |
| `POST /staff/:id/activate`   | Admin  | —                                          | `200` account                          |

`role` is `storekeeper` or `admin`. The login is stored lowercase. An account
in a response has `id`, `login`, `displayName`, `role`, `active`,
`createdAt` and `updatedAt`; the password hash never appears.

A role change takes effect on the Staff member's next request; they do not
need to sign in again. `PATCH /staff/:id` needs at least one of `role` and
`displayName`. It answers `404 not_found` for an unknown id and
`409 last_admin` when the change would leave no active Admin. An Admin may
change their own role while another active Admin exists.

`POST /staff/:id/password` sets a new password for a Staff member who forgot
theirs. The new password must follow the password rules
(`400 password_invalid`). Every token of that Account stops working, so the
Staff member signs in again with the new password.

`POST /staff/:id/deactivate` signs the Account out on every device at once. A
Deactivated account cannot sign in: it gets `401 invalid_credentials`, the
same as a wrong password, and the attempt counts as a failed sign-in.
Deactivation answers `409 last_admin` when no active Admin would remain.
`POST /staff/:id/activate` lets the Staff member sign in again. Deactivating
a Deactivated account or activating an active one returns `200` and changes
nothing. Accounts are never deleted.

An Admin who sets their own password or deactivates themselves through these
endpoints is signed out too. All three endpoints answer `404 not_found` for an
unknown id.

## Products

Every signed-in Staff member, Storekeeper or Admin, can use these endpoints.

| Endpoint              | Access    | Request                                        | Result                 |
| --------------------- | --------- | ---------------------------------------------- | ---------------------- |
| `POST /products`      | signed in | `name`, `sku`, `unit`                          | `201` product          |
| `GET /products`       | signed in | query: `search`, `page`, `limit`, all optional | `200` page of products |
| `GET /products/:id`   | signed in | —                                              | `200` product          |
| `PATCH /products/:id` | signed in | at least one of `name`, `sku` and `unit`       | `200` product          |

A product in a response has `id`, `name`, `sku`, `unit`, `balance` and
`createdAt`. The `balance` of a new Product is `0`; only Movements change it.

- **Name**: 1–200 characters. Two Products can have the same name.
- **SKU**: 1–64 characters: `A–Z`, `a–z`, `0–9`, `.`, `-`, `_`, `/`. Any other
  character, for example a Cyrillic letter, returns `400 invalid_sku`. The SKU
  is unique in any letter case (`409 sku_taken`) and is shown as it was
  entered.
- **Unit**: `pcs` (pieces), `pack` (packs), `kg` (kilograms), `m` (metres) or
  `l` (litres).

Spaces around the name and the SKU are removed. A bad name, an unknown unit,
or a missing or wrongly typed field returns `400 validation_failed`.
`GET /products/:id` and `PATCH /products/:id` answer `404 not_found` for an
unknown id.

`PATCH /products/:id` changes a Product with the same rules as
`POST /products`. Fields that are not sent stay the same. The Balance and the
history stay with the Product, and its old SKU is free for another Product.

The Unit can change only while the Product has no Movements. After any Movement,
a reversed one included, another Unit returns `409 unit_locked`, so that past
quantities keep their meaning. Sending the current Unit again succeeds.

A refused change changes nothing, also when other fields in the request are
valid. When both `409` errors apply, `unit_locked` is returned.

`GET /products` returns `{ items, total, page, limit }`. The Products are
ordered by SKU without regard to letter case; Products with a Balance of 0 are
included.

- **`search`**: finds Products whose name or SKU contains the text in any
  letter case, Ukrainian names included: `кава` finds `Кава мелена`. `%`, `_`
  and `\` mean only themselves. Spaces around the text are ignored. A blank
  `search` returns all Products.
- **`page`**: starts at 1, default 1. A page past the end has no items.
- **`limit`**: Products on one page, 1–200, default 50.

`total` counts all found Products, not only the page. A `page` or `limit` that
is out of range or not a whole number returns `400 validation_failed`.

URL-encode Cyrillic text, for example with curl:

```sh
curl -G http://localhost:3000/products -H "Authorization: Bearer <token>" \
  --data-urlencode "search=кава" -d page=1 -d limit=10
```

## Movements

Every signed-in Staff member, Storekeeper or Admin, can use these endpoints.

| Endpoint                       | Access    | Request                                 | Result                        |
| ------------------------------ | --------- | --------------------------------------- | ----------------------------- |
| `POST /products/:id/receipts`  | signed in | `quantity`, optional `note`             | `201` movement                |
| `POST /products/:id/issues`    | signed in | `quantity`, optional `note`             | `201` movement                |
| `POST /movements/:id/reversal` | signed in | optional `note`; the body may be absent | `201` movement (the Reversal) |
| `GET /products/:id/movements`  | signed in | query: `page`, `limit`, both optional   | `200` page of movements       |

A Receipt brings a Product into stock: its Balance grows by the quantity. An
Issue takes a Product out of stock for any reason, a sale included: its Balance
drops by the quantity. A Movement is never changed or deleted (ADR-0005).

The Balance is never negative. An Issue of more than the Balance returns
`409 insufficient_stock`; an Issue of the whole Balance leaves 0.

A movement in a response has:

- `id`, `productId` and `createdAt`;
- `kind`: `receipt`, `issue` or `reversal`;
- `direction`: `in` for goods that came into stock, `out` for goods that left
  it;
- `quantity`: always positive;
- `balanceAfter`: the Balance right after the Movement;
- `author`: `{ id, displayName }`, the Staff member who recorded it, with
  their current display name;
- `note`: text or `null`;
- `reversalOf`: the id of the Movement that this Reversal cancels, or `null`;
- `reversedBy`: the id of the Reversal that cancels this Movement, or `null`.

The API sets the author and the time itself; the request cannot change them.

- **`quantity`**: a JSON number above 0 and at most 1,000,000. It must be whole
  for `pcs` and `pack` and can have up to three decimal places for `kg`, `m`
  and `l`. The API never rounds: any other number returns
  `400 invalid_quantity`. Quantities add up exactly: 0.1 and 0.2 give 0.3.
- **`note`**: at most 500 characters; spaces around it are removed. A blank note
  is the same as no note.

A missing `quantity`, one that is not a number, or a bad note returns
`400 validation_failed`. A refused Movement changes nothing.

`GET /products/:id/movements` is the history of one Product, newest first. It
returns `{ items, total, page, limit }` with the same `page` and `limit` rules
as `GET /products`. A Product without Movements has an empty history.

The three `/products/:id/...` endpoints answer `404 not_found` for an unknown
Product.

### Fix a mistaken Movement

1. Send `POST /movements/:id/reversal` with the id of the mistaken Receipt or
   Issue. The API records a Reversal: a new Movement of the same quantity in the
   opposite direction, with its own author and time.
2. Record the correct Receipt or Issue as a new Movement.

```sh
curl -X POST http://localhost:3000/movements/42/reversal \
  -H "Authorization: Bearer <token>"
```

Any Staff member can reverse a Movement of any other. Both Movements stay in the
history and point at each other through `reversalOf` and `reversedBy`.

The body is optional. Send a note as JSON with `Content-Type: application/json`. A
body that the API cannot read, for example `text/plain`, returns
`400 validation_failed`, so that a note is never lost.

A refused Reversal changes nothing. When several errors apply, the first one in
this order is returned:

1. `404 not_found`: no Movement has this id.
2. `409 not_reversible`: the Movement is itself a Reversal. Record the Movement
   again instead.
3. `409 already_reversed`: the Movement already has a Reversal.
4. `409 insufficient_stock`: the Balance would become negative, because the goods
   of the Receipt were already issued. Reverse enough of those Issues or record a
   new Receipt first.

## Configuration

| Variable           | Default                    | Meaning                                      |
| ------------------ | -------------------------- | -------------------------------------------- |
| `DATABASE_URL`     | `file:./data/inventory.db` | SQLite file, relative to the project root    |
| `PORT`             | `3000`                     | HTTP port                                    |
| `SESSION_TTL_DAYS` | `7`                        | Session lifetime in days, a positive integer |

## Tests and checks

```sh
npm run lint       # oxlint
npm test           # unit tests (Vitest, *.spec.ts)
npm run test:e2e   # e2e tests (Vitest + supertest, test/*.e2e-spec.ts)
```

The e2e run recreates `data/test.db` and applies migrations to it first.
CI (`.github/workflows/ci.yml`) runs lint, unit and e2e tests on every push
and pull request.

## Database migrations

```sh
npm run prisma:migrate   # create and apply a migration after a schema change
```

## Project layout

```
prisma/            Prisma schema and migrations
prisma.config.ts   Prisma CLI config (database URL, migrations path)
src/accounts/      Account rules, password policy and hashing, Admin bootstrap
src/auth/          sign-in, sessions, the global auth guard
src/cli/           CLI scripts (admin:create)
src/common/        error shape, request validation, id parsing, pagination
src/health/        GET /health
src/movements/     Receipts, Issues, Reversals and the history of a Product
                   (/products/:id/..., /movements/:id/reversal)
src/prisma/        PrismaService and PrismaModule
src/products/      Products and their Balances (/products)
src/staff/         Admin-only Account management (/staff)
src/generated/     generated Prisma client (not committed)
test/              e2e tests and their setup
docs/adr/          architecture decision records
```
