# 05: Reversals

**What to build:** Any signed-in Staff member cancels a mistaken Receipt or Issue in one action. The API records a Reversal that moves the same quantity the opposite way. Both Movements stay in the history and point at each other. See the spec (`.scratch/stock/spec.md`) and ADR-0005.

**Blocked by:** 04 (Issues).

**Status:** ready-for-agent

- [ ] `POST /movements/:id/reversal` returns `201` and the Reversal: `kind` is `reversal`, `quantity` is that of the mistaken Movement, `direction` is the opposite, `reversalOf` is its id. It works without a request body.
- [ ] A Reversal of a Receipt lowers the Balance; a Reversal of an Issue raises it.
- [ ] The history shows both Movements; the mistaken one has the id of the Reversal in `reversedBy` and is otherwise unchanged.
- [ ] A Staff member can reverse a Movement of another Staff member; the Reversal has its own author and time.
- [ ] An optional `note` follows the rules of the other Movements.
- [ ] A Reversal that would make the Balance negative returns `409 insufficient_stock`.
- [ ] A second Reversal of the same Movement returns `409 already_reversed`; two sent in parallel give one `201` and one `409 already_reversed`.
- [ ] A Reversal of a Reversal returns `409 not_reversible`.
- [ ] When several errors apply, the order is `not_found`, `not_reversible`, `already_reversed`, `insufficient_stock`.
- [ ] A refused Reversal changes neither the Balance nor the history.
- [ ] An unknown or malformed Movement id returns `404 not_found`; the endpoint is open to both roles and returns `401 invalid_token` without a token.
- [ ] E2e tests through the HTTP API cover every case above.
- [ ] The README describes the endpoint, how to fix a mistaken Movement and the new error codes.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** record a Receipt of 100 by mistake, send `POST /movements/:id/reversal` with its id, see the old Balance in `GET /products/:id`; send it again and get `409 already_reversed`.
