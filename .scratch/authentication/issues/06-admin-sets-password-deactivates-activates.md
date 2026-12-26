# 06: Admin sets a new password, deactivates and activates Accounts

**What to build:** An Admin sets a new password for a Staff member who forgot theirs, deactivates the Account of a Staff member who left, and activates it again when they return. A new password and deactivation sign the Account out on all devices at once. A Deactivated account cannot sign in. See the spec (`.scratch/authentication/spec.md`), ADR-0003 and ADR-0004.

**Blocked by:** 02 (Shared session across devices and sign-out), 05 (Admin changes role and display name).

**Status:** ready-for-agent

- [ ] `POST /staff/:id/password` with `password` returns `204`; the old password stops working, the new one works, and every token of that Account gets `401 invalid_token`.
- [ ] A password that breaks the policy returns `400 password_invalid` with the list of broken rules; an unknown id returns `404 not_found`.
- [ ] `POST /staff/:id/deactivate` returns `200` with `active: false` and ends the Account's session at once.
- [ ] Sign-in to a Deactivated account returns `401 invalid_credentials`, the same as a wrong password, and counts as a failed sign-in.
- [ ] Deactivating the last active Admin returns `409 last_admin` and changes nothing; an Admin can deactivate themselves when another active Admin exists, which also ends their own session.
- [ ] `POST /staff/:id/activate` returns `200` with `active: true`; the Staff member can sign in again.
- [ ] Deactivating a Deactivated account or activating an active one returns `200` and changes nothing.
- [ ] An Admin who sets their own password through this endpoint also ends their own session.
- [ ] E2e tests (seam 1) cover every case above.
- [ ] The README endpoint list includes the endpoints of this ticket.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
