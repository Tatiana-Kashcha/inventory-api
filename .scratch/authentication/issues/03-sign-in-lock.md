# 03: Sign-in lock after failed attempts

**What to build:** After 5 failed sign-ins in a row with one login, sign-in with that login is refused for 15 minutes, even with the right password. A successful sign-in resets the count. Logins that do not exist are counted the same way, so the lock does not reveal which logins exist. See the spec (`.scratch/authentication/spec.md`).

**Blocked by:** 01 (First Admin signs in).

**Status:** ready-for-agent

- [ ] A failed sign-in (unknown login, wrong password) increments an in-memory counter for the lowercased login.
- [ ] After the 5th failure in a row, every sign-in with that login returns `429 too_many_attempts` for 15 minutes from the 5th failure, including one with the right password.
- [ ] After the 15 minutes, sign-in with the right password succeeds.
- [ ] A successful sign-in before the lock resets the counter.
- [ ] The lock for one login does not affect other logins; letter case of the login does not matter.
- [ ] An unknown login is locked after 5 failures in the same way.
- [ ] No new dependency and no database table are added.
- [ ] E2e tests (seam 1) cover the lock, the reset and the 15-minute window with a faked `Date`.
- [ ] `npm run lint`, `npm test` and `npm run test:e2e` pass.
