# inventory-api

Inventory API for a small shop. Built with Nest.js, Prisma and SQLite.

The project is a skeleton: it has only the `GET /health` endpoint.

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

## Configuration

| Variable       | Default                    | Meaning                                       |
| -------------- | -------------------------- | --------------------------------------------- |
| `DATABASE_URL` | `file:./data/inventory.db` | SQLite file, relative to the project root     |
| `PORT`         | `3000`                     | HTTP port                                     |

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
src/health/        GET /health
src/prisma/        PrismaService and PrismaModule
src/generated/     generated Prisma client (not committed)
test/              e2e tests and their setup
docs/adr/          architecture decision records
```
