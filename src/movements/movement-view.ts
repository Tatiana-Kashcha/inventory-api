import type { MovementKind } from '../generated/prisma/client.js';
import { fromThousandths } from '../products/quantity.js';
import type { RecordedMovement } from './movements.js';

// Movement data as the API returns it.
export interface MovementView {
  id: number;
  productId: number;
  kind: MovementKind;
  direction: 'in' | 'out';
  quantity: number;
  balanceAfter: number;
  author: { id: number; displayName: string };
  note: string | null;
  reversalOf: number | null;
  reversedBy: number | null;
  createdAt: Date;
}

export function toMovementView(movement: RecordedMovement): MovementView {
  const change = movement.changeThousandths;
  return {
    id: movement.id,
    productId: movement.productId,
    kind: movement.kind,
    direction: change > 0n ? 'in' : 'out',
    quantity: fromThousandths(change > 0n ? change : -change),
    balanceAfter: fromThousandths(movement.balanceAfterThousandths),
    author: movement.author,
    note: movement.note,
    reversalOf: movement.reversalOfId,
    reversedBy: movement.reversedBy?.id ?? null,
    createdAt: movement.createdAt,
  };
}
