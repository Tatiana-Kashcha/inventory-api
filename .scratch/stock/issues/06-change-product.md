# 06: Change a Product

**What to build:** Any signed-in Staff member changes the name and the SKU of a Product at any time, and its Unit only while the Product has no Movements. The history stays with the Product. See the spec (`.scratch/stock/spec.md`).

**Blocked by:** 03 (Receipts and Movement history).

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` with at least one of `name`, `sku` and `unit` returns `200` and the changed product; fields that are not sent stay the same.
- [ ] After a change, `GET /products` finds the Product by its new name and SKU and not by the old ones.
- [ ] After a SKU change, the Balance and the history of the Product are unchanged, and the old SKU is free for another Product.
- [ ] A SKU of another Product in any letter case returns `409 sku_taken`; changing only the letter case of the Product's own SKU succeeds.
- [ ] The Unit of a Product without Movements can be changed; with any Movement it returns `409 unit_locked`. Sending the current Unit again succeeds.
- [ ] A refused change changes nothing, also when other fields in the same request are valid.
- [ ] The name, SKU and Unit rules and their errors are the same as in `POST /products`; a body with none of the three fields returns `400 validation_failed`.
- [ ] The endpoint returns `404 not_found` for an unknown Product, is open to both roles and returns `401 invalid_token` without a token.
- [ ] E2e tests through the HTTP API cover every case above.
- [ ] The README describes the endpoint and the new error code.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** change the Unit of a new Product with `PATCH /products/:id` and `{ "unit": "kg" }`, record a Receipt, then change the Unit again and get `409 unit_locked`.
