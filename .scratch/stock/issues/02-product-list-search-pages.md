# 02: Product list with search and pages

**What to build:** Any signed-in Staff member lists all Products with their Balances, page by page, and finds a Product by a part of its name or SKU in any letter case, Ukrainian names included. See the spec (`.scratch/stock/spec.md`).

**Blocked by:** 01 (Create a Product).

**Status:** ready-for-agent

- [ ] `GET /products` returns `200` and `{ items, total, page, limit }`; each item is a product as in `GET /products/:id`, Products with a Balance of 0 included.
- [ ] Products are ordered by SKU without regard to letter case.
- [ ] `search` finds Products whose name or SKU contains the text without regard to letter case: `кава` finds `Кава мелена`, `ab-1` finds `AB-101`.
- [ ] `%`, `_` and `\` in `search` mean only themselves; spaces around the text are ignored; a blank `search` returns all Products.
- [ ] `page` defaults to 1 and `limit` to 50; `total` counts all found Products, not only the page.
- [ ] A page past the end returns no items and the real `total`.
- [ ] A `page` below 1, a `limit` outside 1–200 or a value that is not a whole number returns `400 validation_failed`.
- [ ] A Storekeeper and an Admin can list Products; a request without a token returns `401 invalid_token`.
- [ ] E2e tests through the HTTP API cover every case above; they search for a unique text, so Products of other tests do not change the result.
- [ ] The README describes the endpoint, the search and the page parameters.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.

**Check with a request:** create `Кава мелена`, then find it with `GET /products?search=кава&page=1&limit=10` (URL-encode the Cyrillic text).
