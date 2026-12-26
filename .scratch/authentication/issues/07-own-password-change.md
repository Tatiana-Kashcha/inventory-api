# 07: Staff member changes own password

**What to build:** A signed-in Staff member changes their own password by giving the current password and a new one. After the change every device of the Account is signed out, and the Staff member signs in with the new password. See the spec (`.scratch/authentication/spec.md`) and ADR-0003.

**Blocked by:** 02 (Shared session across devices and sign-out).

**Status:** ready-for-agent

- [ ] `POST /auth/password` with `currentPassword` and `newPassword` returns `204`; every token of the Account then gets `401 invalid_token`.
- [ ] After the change the old password returns `401 invalid_credentials` and the new one signs in.
- [ ] A wrong current password returns `400 current_password_incorrect` and changes nothing; it does not count toward the sign-in lock.
- [ ] A new password that breaks the policy returns `400 password_invalid` with the list of broken rules.
- [ ] Both Storekeepers and Admins can change their own password.
- [ ] E2e tests (seam 1) cover every case above.
- [ ] The README endpoint list includes `POST /auth/password`.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
