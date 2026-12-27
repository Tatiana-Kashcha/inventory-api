# 04: Issues

**What to build:** Any signed-in Staff member records an Issue of a Product with an optional note. The Balance drops, and an Issue of more than the Balance is refused, so the Balance is never negative. See the spec (`.scratch/stock/spec.md`) and ADR-0005.

**Blocked by:** 03 (Receipts and Movement history).

**Status:** ready-for-agent

- [ ] `POST /products/:id/issues` with `quantity` and an optional `note` returns `201` and the movement; `kind` is `issue`, `direction` is `out`, `quantity` is positive.
- [ ] After an Issue, `GET /products/:id` and `GET /products` show the new Balance, and the history shows the Issue first.
- [ ] An Issue of the whole Balance succeeds and leaves 0.
- [ ] An Issue of more than the Balance returns `409 insufficient_stock` and changes neither the Balance nor the history.
- [ ] Two Issues sent in parallel, when the Balance is enough for only one of them, give one `201` and one `409 insufficient_stock`.
- [ ] The quantity and note rules and their errors are the same as for Receipts.
- [ ] The endpoint returns `404 not_found` for an unknown Product, is open to both roles and returns `401 invalid_token` without a token.
- [ ] E2e tests through the HTTP API cover every case above.
- [ ] The README describes the endpoint and the new error code.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** for a Product with a Balance of 10, send `POST /products/:id/issues` with `{ "quantity": 11 }` and get `409 insufficient_stock`; send `{ "quantity": 4 }` and see a Balance of 6.
