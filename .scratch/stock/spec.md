# Spec: Stock

Status: ready-for-agent

## Problem Statement

The inventory API knows who its Staff members are, but nothing about the
shop's goods. The shop cannot record which Products it keeps, what came into
stock, what went out and who recorded it. Nobody can ask the API how much of
a Product is left, or why the Balance is what it is.

## Solution

Every Staff member, Storekeeper or Admin, can create Products with a name, a
SKU and a Unit. They record Receipts when goods come in and Issues when goods
go out for any reason, a sale included. The API keeps the Balance of every
Product and refuses any Movement that would make it negative.

The Product list shows every Product with its Balance and can be searched by
name or SKU. The history of a Product shows each Movement, its author, its
time and the Balance after it. Movements are never changed or deleted: a
mistake is fixed by a Reversal, which stays in the history next to the
mistaken Movement (ADR-0005).

Terms follow `GLOSSARY.md`.

## User Stories

### Products

1. As a Staff member, I want to create a Product with a name, a SKU and a Unit, so that I can record its Movements.
2. As a Storekeeper, I want to create a Product without an Admin, so that a delivery of new goods does not have to wait.
3. As a Staff member, I want a new Product to have a Balance of 0, so that its stock comes only from recorded Movements.
4. As a Staff member, I want a `sku_taken` error when another Product has the same SKU in any letter case, so that the Balance of one Product is not split between two.
5. As a Staff member, I want the SKU to be shown as it was entered, so that it matches the price tag.
6. As a Staff member, I want an `invalid_sku` error for a SKU with Cyrillic letters or other characters that are not allowed, so that I notice a wrong keyboard layout at once.
7. As a Staff member, I want spaces around a name or a SKU to be removed, so that a stray space does not create a second SKU.
8. As a Staff member, I want two Products to be able to have the same name, so that I can keep the same goods from two suppliers under different SKUs.
9. As a Staff member, I want to choose the Unit from pieces, packs, kilograms, metres and litres, so that the same Unit is never written in several ways.
10. As a Staff member, I want to see one Product with its Balance, so that I can check it before I record a Movement.
11. As a Staff member, I want to change the name of a Product at any time, so that I can fix a typo.
12. As a Staff member, I want to change the SKU of a Product at any time and keep its history, so that a new supplier code does not lose past Movements.
13. As a Staff member, I want to change only the letter case of a SKU, so that I can fix how it is shown.
14. As a Staff member, I want to change the Unit of a Product that has no Movements, so that I can fix a mistake made at creation.
15. As a Staff member, I want a `unit_locked` error when I change the Unit of a Product that has Movements, so that past quantities keep their meaning.
16. As a Staff member, I want a `not_found` error for an unknown Product, so that my client can show it.

### Receipts and Issues

17. As a Staff member, I want to record a Receipt of a Product, so that its Balance grows by the quantity that came in.
18. As a Staff member, I want to record an Issue of a Product, so that its Balance drops by the quantity that went out.
19. As a Staff member, I want an `insufficient_stock` error when I issue more than the Balance, so that the Balance is never negative.
20. As a Staff member, I want to issue exactly the whole Balance, so that a sold-out Product shows 0.
21. As a shop owner, I want two Issues sent at the same moment not to make the Balance negative together, so that the rule holds with several devices.
22. As a shop owner, I want a refused Movement to change nothing, so that neither the Balance nor the history shows it.
23. As a Staff member, I want to enter kilograms, metres and litres with up to three decimal places, so that I can record goods sold by weight, length or volume.
24. As a Staff member, I want an `invalid_quantity` error for a fraction of a piece or a pack, so that I notice the typo.
25. As a Staff member, I want an `invalid_quantity` error for a quantity that is zero, negative, too large or too precise, so that the API never rounds or guesses.
26. As a shop owner, I want fractional quantities to add up exactly, so that receiving 0.1 kg and 0.2 kg gives 0.3 kg.
27. As a Staff member, I want to add an optional note to a Movement, so that I can write a delivery note number or the reason of an Issue.
28. As a Staff member, I want the response to include the recorded Movement with the Balance after it, so that my client can show the new Balance at once.
29. As a shop owner, I want the author of a Movement to be the signed-in Staff member, so that nobody can record a Movement in another name.
30. As a shop owner, I want the API to set the time of a Movement, so that the history always follows the order of recording.
31. As a Staff member, I want to enter the opening stock as an ordinary Receipt, so that the shop can start with the goods it already has.

### Reversals

32. As a Staff member, I want to reverse a mistaken Receipt or Issue in one action, so that I do not have to calculate the opposite Movement.
33. As a Staff member, I want to reverse a Movement recorded by another Staff member, so that a mistake can be fixed when they are away.
34. As a shop owner, I want a Reversal to have its own author and time, so that I see who fixed the mistake and when.
35. As a shop owner, I want the mistaken Movement to stay in the history, so that a shortage cannot be hidden.
36. As a Staff member, I want an `insufficient_stock` error when a Reversal of a Receipt would make the Balance negative, so that the rule holds for Reversals too.
37. As a Staff member, I want an `already_reversed` error when the Movement is already reversed, so that a mistake is not fixed twice.
38. As a Staff member, I want a `not_reversible` error when I try to reverse a Reversal, so that I know to record the Movement again instead.
39. As a Staff member, I want to add a note to a Reversal, so that I can explain the mistake.
40. As a Staff member, I want a `not_found` error for an unknown Movement, so that my client can show it.

### Balances

41. As a Staff member, I want to list all Products with their current Balances, so that I see what the shop has.
42. As a Staff member, I want Products with a Balance of 0 in the list, so that I see what has run out.
43. As a Staff member, I want to search Products by a part of the name or of the SKU, so that I find one quickly.
44. As a Staff member, I want the search to ignore letter case for Ukrainian names too, so that `кава` finds `Кава мелена`.
45. As a Staff member, I want `_` in a search to mean only itself, so that a search for a SKU with `_` does not find other Products.
46. As a Staff member, I want the list ordered by SKU and split into pages with a total count, so that my client can show "page 2 of 7".

### History

47. As a Staff member, I want to see the Movements of one Product, newest first, so that I see the latest changes at once.
48. As a Staff member, I want each Movement to show its kind, direction, quantity, author, time, note and the Balance after it, so that I can understand how the Balance came about.
49. As a Staff member, I want a reversed Movement and its Reversal to point at each other, so that my client can mark the mistake.
50. As a shop owner, I want Movements of a Deactivated account to keep their author, so that the history stays complete after a Staff member leaves.
51. As a Staff member, I want the history split into pages with a total count, so that a long history stays fast.
52. As a Staff member, I want an empty history for a Product without Movements, so that my client does not treat it as an error.

### Access

53. As a shop owner, I want every Product and Movement endpoint to require a signed-in Staff member, so that strangers cannot see the inventory.
54. As an Admin, I want the same rights to Products and Movements as a Storekeeper, so that I can do their work.

## Implementation Decisions

### Modules

- **Quantity**: a pure module. It converts between the JSON number of the API and the stored whole number of thousandths, and enforces the precision of the Unit and the limits. All arithmetic and comparison of quantities uses thousandths.
- **Products**: creates, changes, finds and lists Products; enforces the name and SKU rules, SKU uniqueness and the Unit lock.
- **Movements**: records Receipts, Issues and Reversals and lists the history of a Product. It is the only code that changes a Balance.
- **Pagination**: reads `page` and `limit` from the query. Shared by both lists.
- The HTTP controllers stay thin, like the existing Staff endpoints. The existing global auth guard protects the new endpoints; they carry neither the public marker nor the Admin-only marker. The author comes from the signed-in Account, never from the request.
- No new dependency.

### Schema

New migrations add two tables, each in the ticket that first needs it. Existing tables keep their columns.

- **Product**: id, name, lowercase name for search, SKU as entered, lowercase SKU (unique; used for uniqueness, search and order), Unit (`pcs`, `pack`, `kg`, `m`, `l`), Balance in thousandths, created at.
- **Movement**: id, Product, kind (`receipt`, `issue`, `reversal`), signed change in thousandths, Balance after it in thousandths, author (Account), note (optional), reversed Movement (optional, unique), created at. Indexed for reading the history of one Product.
- The Balance columns must hold more than a 32-bit integer: many Receipts can exceed 2,147,483 whole units in thousandths.
- The lowercase copies are made in the application, because SQLite changes the case of ASCII letters only.

### Rules

- **Name**: required, 1–200 characters after trimming, not unique.
- **SKU**: required, 1–64 characters after trimming: `A–Z`, `a–z`, `0–9`, `.`, `-`, `_`, `/`. Unique without regard to letter case. A Product may change the letter case of its own SKU.
- **Unit**: can change only while the Product has no Movements; Reversals and reversed Movements count. Sending the current Unit again is not a change and succeeds.
- **Quantity**: a JSON number greater than 0 and at most 1,000,000. Whole numbers for `pcs` and `pack`; at most three decimal places for `kg`, `m` and `l`. The API never rounds a quantity. The precision check must accept every valid decimal despite binary floating point (for example `1.005`).
- **Note**: optional, at most 500 characters after trimming. An absent, `null` or blank note is stored as no note.
- **Balance**: changes only together with a new Movement, in one transaction. The check against a negative Balance and the change of the Balance are one conditional update, so concurrent requests cannot pass the check together. The Balance after the Movement is stored on the Movement.
- **Reversal**: moves the full quantity of one Receipt or Issue the opposite way on the same Product. A Movement can be reversed once; the unique link enforces this for concurrent requests too. A Reversal cannot be reversed. When several errors apply, the order is `not_found`, `not_reversible`, `already_reversed`, `insufficient_stock`.
- **Search**: finds Products whose name or SKU contains the trimmed text, without regard to letter case. `%`, `_` and `\` have no special meaning. A blank search is the same as no search.
- **Pages**: `page` starts at 1, default 1; `limit` is 1–200, default 50. Any other value gives `400 validation_failed`. A page past the end has no items and the real total.
- **Order**: Products by lowercase SKU, ascending. Movements in the reverse order of recording.

### API contract

Errors keep the existing shape `{ statusCode, code, message }`. A missing or wrongly typed field, a bad name, an unknown Unit or a too long note gives `400 validation_failed`. An id that is not a positive integer names nothing and gives `404 not_found`, as for Accounts.

A **product** in a response has `id`, `name`, `sku`, `unit`, `balance`, `createdAt`.

A **movement** in a response has:

- `id`, `productId`, `createdAt`;
- `kind`: `receipt`, `issue` or `reversal`;
- `direction`: `in` or `out`;
- `quantity`: always positive;
- `balanceAfter`;
- `author`: `{ id, displayName }`, with the current display name of the Account;
- `note`: text or `null`;
- `reversalOf`: the id of the Movement that this Reversal cancels, or `null`;
- `reversedBy`: the id of the Reversal that cancels this Movement, or `null`.

A **page** is `{ items, total, page, limit }`. Quantities and Balances are JSON numbers.

Every endpoint is open to any signed-in Staff member and answers `401` like the existing endpoints.

| Endpoint | Request | Success | Errors |
| --- | --- | --- | --- |
| `POST /products` | `name`, `sku`, `unit` | `201` product | `400 validation_failed`, `400 invalid_sku`, `409 sku_taken` |
| `GET /products` | query: `search`, `page`, `limit`, all optional | `200` page of products | `400 validation_failed` |
| `GET /products/:id` | — | `200` product | `404 not_found` |
| `PATCH /products/:id` | at least one of `name`, `sku`, `unit` | `200` product | `400 validation_failed`, `400 invalid_sku`, `404 not_found`, `409 sku_taken`, `409 unit_locked` |
| `POST /products/:id/receipts` | `quantity`, optional `note` | `201` movement | `400 validation_failed`, `400 invalid_quantity`, `404 not_found` |
| `POST /products/:id/issues` | `quantity`, optional `note` | `201` movement | `400 validation_failed`, `400 invalid_quantity`, `404 not_found`, `409 insufficient_stock` |
| `GET /products/:id/movements` | query: `page`, `limit`, both optional | `200` page of movements | `400 validation_failed`, `404 not_found` |
| `POST /movements/:id/reversal` | optional `note`; the body may be absent | `201` movement (the Reversal) | `400 validation_failed`, `404 not_found`, `409 not_reversible`, `409 already_reversed`, `409 insufficient_stock` |

### Documentation

- The README gets the new endpoints, the SKU, Unit and quantity rules, the new error codes and the new folders in the project layout.

## Testing Decisions

- Tests check external behaviour only: status codes, response bodies, and what a later request shows. They do not inspect tables or stored thousandths.
- **One seam, the existing HTTP API**: e2e tests with supertest against the whole application and the e2e database, like the existing Staff and authentication tests. They reuse the existing helpers that start the application, create an Admin and sign in.
- The Quantity module is exercised through this seam and gets no separate unit tests. The tests include decimals that binary floating point stores inexactly: `0.1` plus `0.2`, and `1.005`.
- After a refused Movement, a test checks that both the Balance and the history are unchanged.
- Concurrency tests send requests in parallel: two Issues that fit the Balance only one at a time (one `201`, one `409 insufficient_stock`), and two Reversals of one Movement (one `201`, one `409 already_reversed`).
- Access tests check that a Storekeeper can use every endpoint and that a request without a token gets `401 invalid_token`.
- **Isolation**: all e2e files share one database. Each test uses its own unique SKUs. Tests of the Product list search for a unique text, so that Products of other tests do not change `items` or `total`.

## Out of Scope

- Deleting or archiving Products.
- Converting between Units, for example packs to pieces.
- Adding Units through the API.
- Documents with several Products, such as a delivery note.
- Fixed reasons for Issues and reports by reason.
- Editing or deleting Movements, partial Reversals, reversing a Reversal (ADR-0005).
- Backdating Movements.
- Protection against a request sent twice (`Idempotency-Key`). A duplicate is fixed by a Reversal.
- Prices, suppliers, customers, barcodes and several storage places.
- Low-stock alerts and Balances on a past date.
- Ordering Products by name; Ukrainian alphabetical order needs support that SQLite lacks.
- An audit log of Product changes.
- Any client or UI.

## Further Notes

- The glossary has the terms Product, SKU, Unit, Movement, Receipt, Issue, Reversal and Balance. ADR-0005 records why Movements are immutable.
- The rule that Accounts are never deleted keeps the author of every Movement.
- A Receipt whose goods were already issued cannot be reversed until enough of those Issues are reversed or a new Receipt is recorded.
