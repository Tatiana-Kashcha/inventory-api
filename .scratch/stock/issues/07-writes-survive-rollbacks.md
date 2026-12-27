# 07: Successful writes survive a refused request

**What to build:** A refused request never undoes the successful write of another request. When the API answers with success, the change stays in the database.

**Blocked by:** 06 (Change a Product): both change `src/products/products.ts`.

**Status:** ready-for-agent

## Problem

The whole API uses one SQLite connection. `@prisma/adapter-better-sqlite3` queues transactions one after another, but a query outside a transaction does not wait in that queue. It can run inside the open transaction of another request. When that request is refused and its transaction rolls back, the write is undone too, although its client got a success response.

HTTP requests do not trigger this today: a refused transaction runs from `BEGIN` to `ROLLBACK` within one turn of the event loop (500 of 500 measured), and the server handles each request in its own turn. This protection is an internal detail of Prisma and the adapter. A package update, or an `await` of something slow inside a transaction, can remove it without any visible error. So this ticket is a safeguard, not a fix of an observed loss.

Three writes run outside a transaction:

- `createProduct` in `src/products/products.ts` (`POST /products`);
- `createAccount` in `src/accounts/accounts.ts` (`POST /staff`, `npm run admin:create`);
- `endSession` in `src/auth/sessions.service.ts` (`POST /auth/logout`). If it is undone, the signed-out tokens keep working.

Reproduced for all three writes by calling the functions directly while another transaction is open. Attempts through HTTP, pipelined requests included, lost nothing.

## Acceptance criteria

- [ ] The three writes run in `$transaction`, so that they wait for the open transaction of another request.
- [ ] No other write in `src/` runs outside a transaction.
- [ ] A Product created while another transaction is open and then rolls back is still found by `GET /products/:id`.
- [ ] An Account created in the same way can sign in.
- [ ] After a sign-out in the same way, the old token returns `401 invalid_token`.
- [ ] Tests cover the three cases above, and each is seen to fail without the fix. They start the write by calling the function directly, with the real database: an agreed exception to "one seam, the HTTP API", because HTTP requests cannot force the overlap.
- [ ] Responses and error codes stay the same, `409 sku_taken` and `409 login_taken` included.
- [ ] A comment at `PrismaService` states the rule: every write runs in a transaction, and why.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

## Out of scope

- Reads outside a transaction. They can see changes of another request that are rolled back later, but they lose no data.
- Another database, adapter or connection setup (ADR-0001, ADR-0002).
