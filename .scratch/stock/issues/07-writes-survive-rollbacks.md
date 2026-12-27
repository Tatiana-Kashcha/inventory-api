# 07: Successful writes survive a refused request

**What to build:** A refused request never undoes the successful write of another request. When the API answers with success, the change stays in the database.

**Blocked by:** 06 (Change a Product): both change `src/products/products.ts`.

**Status:** ready-for-agent

## Problem

The whole API uses one SQLite connection. `@prisma/adapter-better-sqlite3` queues transactions one after another, but a query outside a transaction does not wait in that queue. It can run inside the open transaction of another request. When that request is refused and its transaction rolls back, the write is undone too, although its client got a success response.

Three writes run outside a transaction:

- `createProduct` in `src/products/products.ts` (`POST /products`);
- `createAccount` in `src/accounts/accounts.ts` (`POST /staff`, `npm run admin:create`);
- `endSession` in `src/auth/sessions.service.ts` (`POST /auth/logout`). If it is undone, the signed-out tokens keep working.

Reproduced for `createProduct` on a scratch database, with the timing forced to overlap: 200 of 300 successfully created Products were lost next to refused Issues (`insufficient_stock`), and the same number next to refused Unit changes (`unit_locked`). The other two writes were not tested; the conclusion for them comes from the code.

## Acceptance criteria

- [ ] The three writes run in `$transaction`, so that they wait for the open transaction of another request.
- [ ] No other write in `src/` runs outside a transaction.
- [ ] A Product created with `201` while another request is refused is still found by `GET /products/:id`.
- [ ] An Account created with `201` while another request is refused can sign in.
- [ ] After a sign-out with `204` while another request is refused, the old token returns `401 invalid_token`.
- [ ] E2e tests cover the three cases above with parallel requests through the HTTP API. Each test is seen to fail without the fix; if the overlap cannot be forced reliably through HTTP, ask the user which other seam to use.
- [ ] Responses and error codes stay the same, `409 sku_taken` and `409 login_taken` included.
- [ ] A comment at `PrismaService` states the rule: every write runs in a transaction, and why.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

## Out of scope

- Reads outside a transaction. They can see changes of another request that are rolled back later, but they lose no data.
- Another database, adapter or connection setup (ADR-0001, ADR-0002).
