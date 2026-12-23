# 1. SQLite in a file as the database

- Status: accepted
- Date: 2026-12-23

## Context

The API serves the inventory of one small shop. It runs as a single process
with low write traffic. We want zero database setup for development, tests
and CI.

## Decision

Use SQLite stored in one file. The path comes from `DATABASE_URL`
(default `file:./data/inventory.db`, relative to the project root). Database
files in `data/` are not committed.

The e2e tests use a separate file, `data/test.db`. The e2e setup deletes it
and applies all migrations before each run, so tests never touch the
development database.

## Consequences

- No database server to install or run; backup is a file copy.
- Only one writer at a time. This is enough for one shop, but not for many
  concurrent instances of the API.
- SQLite has fewer types and constraints than PostgreSQL. A later move to
  another database needs a new migration history.
