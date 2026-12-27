# 5. Immutable movements, mistakes fixed by reversal

- Status: accepted
- Date: 2026-12-27

## Context

Staff members record receipts and issues of products. Sometimes they record
a wrong quantity or a wrong product, and the mistake must be fixed. The
history must show who recorded each movement, and the balance of a product
must never be negative.

## Decision

- A movement is never changed or deleted.
- A mistake is fixed by a reversal: a new movement that moves the same
  quantity the opposite way and is linked to the mistaken one. The correct
  movement is then recorded as a new one.
- A receipt or an issue can be reversed once, and only in full. A reversal
  cannot be reversed.
- Any staff member can reverse any movement.
- A reversal that would make the balance negative is refused.
- The API sets the time of a movement when it is recorded. Staff members
  cannot backdate a movement.
- The product stores its current balance, updated in the same transaction as
  the movement. Each movement stores the balance after it.

## Considered options

- **Editing and deleting movements.** Rejected: the shown author might not be
  the one who entered the current quantity, a shortage could be hidden by
  editing an old receipt, and past balances would change. Every edit would
  also have to check all later movements, because the balance could become
  negative in the past even when the current one is not.
- **Editing with a change log.** Rejected: it keeps the trace, but still needs
  the check of all later movements and adds a second history to maintain.
- **A manual opposite movement without a link.** Rejected: a corrected
  receipt would look like a real issue in the history.

## Consequences

- Movements are only ever added at the end, so checking the current balance
  is enough to keep it from being negative at any time.
- The history shows both the mistake and its fix, each with its author.
- Fixing a wrong quantity takes two actions: a reversal and a new movement.
- A mistaken receipt whose goods were already issued cannot be reversed until
  enough of those issues are reversed or a new receipt is recorded.
- When goods arrived earlier than they were recorded, the real date can only
  go into the note.
