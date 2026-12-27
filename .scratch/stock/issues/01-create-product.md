# 01: Create a Product

**What to build:** Any signed-in Staff member creates a Product with a name, a SKU and a Unit, and sees it by its id with a Balance of 0. The SKU is unique in any letter case and is shown as it was entered. See the spec (`.scratch/stock/spec.md`).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] `POST /products` with `name`, `sku` and `unit` returns `201` and the product: `id`, `name`, `sku`, `unit`, `balance`, `createdAt`; `balance` is `0`.
- [ ] `GET /products/:id` returns `200` and the same product; an unknown or malformed id returns `404 not_found`.
- [ ] Spaces around the name and the SKU are removed; the SKU keeps its letter case in responses.
- [ ] A SKU that another Product has in any letter case returns `409 sku_taken`; two Products can have the same name.
- [ ] A SKU outside the format (1–64 characters: `A–Z`, `a–z`, `0–9`, `.`, `-`, `_`, `/`), for example with Cyrillic letters, returns `400 invalid_sku`.
- [ ] A name outside 1–200 characters, a unit other than `pcs`, `pack`, `kg`, `m` or `l`, or a missing or wrongly typed field returns `400 validation_failed`.
- [ ] A Storekeeper and an Admin can use both endpoints; a request without a token returns `401 invalid_token`.
- [ ] A migration adds the Product table and changes no existing table.
- [ ] E2e tests through the HTTP API cover every case above.
- [ ] The README describes both endpoints, the SKU format, the Units and the new error codes.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** create a Product with `POST /products`, open it with `GET /products/:id`, then send the same SKU in another letter case and get `409 sku_taken`.
