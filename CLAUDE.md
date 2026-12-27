# inventory-api

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage roles, each label equal to its name (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Finished features

A feature is finished when its `.scratch/<feature>/spec.md` has the status `done`. Do not read the spec or the tickets of a finished feature unless the user asks: the code, tests, `README.md`, `GLOSSARY.md` and `docs/adr/` are the current source of truth. To check the status, search for the `Status` line instead of opening the file.

When you add a ticket to a finished feature, set the status of its spec back to `ready-for-agent`.

### Ticket workflow

After you implement a ticket, it waits for the user's review. Keep its status as it is until the user says the review passed.

When the user says the review passed:

1. Commit all uncommitted changes that belong to the ticket.
2. In the ticket's markdown file, set the status to `done` and mark every checkbox item `[x]` for visibility. Commit both changes together.
3. If every ticket of the feature is now `done`, set the status of its `spec.md` to `done` in a separate commit.
4. Push the commits.

Done when the ticket file shows `done` and every checkbox item is `[x]`, the spec shows `done` if this was the feature's last open ticket, the working tree has no uncommitted ticket changes, and the push succeeded.

Ticket commits: English, Conventional Commits, with the ticket's number and slug as the scope, for example `feat(01-register): add user registration` and `chore(01-register): mark ticket done`. The spec commit has the feature's folder name as the scope, for example `chore(stock): mark spec done`.
