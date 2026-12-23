# 2. Prisma as the ORM

- Status: accepted
- Date: 2026-12-23

## Context

We need typed database access and schema migrations for SQLite in a Nest.js
app. We considered Prisma, TypeORM and Drizzle.

## Decision

Use Prisma 7 with the `@prisma/adapter-better-sqlite3` driver adapter.

- The schema is `prisma/schema.prisma`; the connection URL and migrations
  path are in `prisma.config.ts`.
- The client is generated into `src/generated/prisma` (ESM, not committed);
  `npm install` regenerates it.
- `PrismaService` in `src/prisma/` extends the generated client and is
  provided globally by `PrismaModule`.

We chose Prisma 7.10.1, not 8.0.1: version 8 was released on 2026-12-22,
and its driver adapters were not yet published.

## Consequences

- One schema file gives generated types and migrations (`prisma migrate`).
- `better-sqlite3` is a native module. npm must be allowed to run its install
  script (`allowScripts` in `package.json`).
- TypeORM has an official Nest package, but weaker typing and migrations.
  Drizzle is lighter, but has no official Nest integration.
