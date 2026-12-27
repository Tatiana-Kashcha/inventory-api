# 03: Receipts and Movement history

**What to build:** Any signed-in Staff member records a Receipt of a Product with an optional note. The Balance grows, and the history of the Product shows the Movement with its author, time, note and the Balance after it. See the spec (`.scratch/stock/spec.md`) and ADR-0005.

**Blocked by:** 02 (Product list with search and pages).

**Status:** ready-for-agent

- [ ] `POST /products/:id/receipts` with `quantity` and an optional `note` returns `201` and the movement: `id`, `productId`, `kind`, `direction`, `quantity`, `balanceAfter`, `author`, `note`, `reversalOf`, `reversedBy`, `createdAt`; `kind` is `receipt`, `direction` is `in`, both reversal fields are `null`.
- [ ] After a Receipt, `GET /products/:id` and `GET /products` show the new Balance.
- [ ] The author is the signed-in Staff member (`id` and current `displayName`); an author or a time in the request body has no effect.
- [ ] `kg`, `m` and `l` accept up to three decimal places, `1.005` included; Receipts of `0.1` and `0.2` give a Balance of exactly `0.3`.
- [ ] A quantity that is 0, negative, above 1,000,000 or more precise than the Unit allows (`0.5` for `pcs` or `pack`, `1.2345` for `kg`) returns `400 invalid_quantity`.
- [ ] Receipts can bring the Balance above 2,147,483.647, and it stays exact.
- [ ] A missing or non-number quantity, a non-text note or a note over 500 characters returns `400 validation_failed`; an absent, `null` or blank note is returned as `null`.
- [ ] A refused Receipt changes neither the Balance nor the history.
- [ ] `GET /products/:id/movements` returns `{ items, total, page, limit }`, newest first, with the page rules of `GET /products`; a Product without Movements has an empty history.
- [ ] Movements of a Deactivated account keep their author.
- [ ] Both endpoints return `404 not_found` for an unknown Product, are open to both roles and return `401 invalid_token` without a token.
- [ ] A migration adds the Movement table; Products created before it keep their data.
- [ ] E2e tests through the HTTP API cover the behaviour above.
- [ ] The README describes both endpoints, the quantity rules and the new error code.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** record `POST /products/:id/receipts` with `{ "quantity": 10, "note": "delivery note 123" }`, see the Balance of 10 in `GET /products/:id` and the Movement with your name in `GET /products/:id/movements`.
