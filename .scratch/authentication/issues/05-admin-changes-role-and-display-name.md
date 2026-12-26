# 05: Admin changes role and display name

**What to build:** An Admin changes the role or the display name of an Account. A role change takes effect on the Staff member's next request. An action that would leave the shop without an active Admin is refused. See the spec (`.scratch/authentication/spec.md`) and ADR-0004.

**Blocked by:** 04 (Admin creates and lists Accounts).

**Status:** ready-for-agent

- [ ] `PATCH /staff/:id` with `role` and/or `displayName` returns `200` and the updated Account data; at least one field is required, otherwise `400 validation_failed`.
- [ ] An invalid role or display name returns `400 validation_failed`; an unknown id returns `404 not_found`.
- [ ] A Storekeeper promoted to Admin can call `/staff` on their next request without signing in again; an Admin demoted to Storekeeper gets `403 forbidden` on their next request.
- [ ] Changing the role of the last active Admin to `storekeeper` returns `409 last_admin` and changes nothing.
- [ ] An Admin can change their own role when another active Admin exists.
- [ ] The last-Admin check is written so that deactivation (ticket 06) can reuse it.
- [ ] E2e tests (seam 1) cover both fields, the next-request effect, `404` and `409 last_admin`.
- [ ] The README endpoint list includes `PATCH /staff/:id`.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
