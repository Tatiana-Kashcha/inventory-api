import { DomainError } from '../common/domain-error.js';
import { parseId } from '../common/id.js';
import { itemsBefore, type PageRequest } from '../common/pagination.js';
import { validationFailed } from '../common/validation.js';
import {
  MovementKind,
  Prisma,
  type PrismaClient,
} from '../generated/prisma/client.js';
import { getProduct } from '../products/products.js';
import { toThousandths } from '../products/quantity.js';

const NOTE_MAX_LENGTH = 500;

// What a response shows of the author and of the Reversal of a Movement.
const WITH_LINKS = {
  author: { select: { id: true, displayName: true } },
  reversedBy: { select: { id: true } },
} satisfies Prisma.MovementInclude;

export type RecordedMovement = Prisma.MovementGetPayload<{
  include: typeof WITH_LINKS;
}>;

export interface NewMovement {
  productId: number;
  authorId: number;
  quantity: number;
  // Spaces around the note are removed; a blank note is no note.
  note: string | null;
}

// Records a Receipt: the Balance of the Product grows by the quantity.
// Throws `404 not_found` for an unknown Product and `400 invalid_quantity`
// for a quantity that its Unit does not allow.
export function recordReceipt(
  prisma: PrismaClient,
  input: NewMovement,
): Promise<RecordedMovement> {
  return recordMovement(prisma, MovementKind.receipt, input);
}

// Records an Issue: the Balance of the Product drops by the quantity.
// Throws the same errors as `recordReceipt`, and `409 insufficient_stock` for
// a quantity above the Balance.
export function recordIssue(
  prisma: PrismaClient,
  input: NewMovement,
): Promise<RecordedMovement> {
  return recordMovement(prisma, MovementKind.issue, input);
}

async function recordMovement(
  prisma: PrismaClient,
  kind: typeof MovementKind.receipt | typeof MovementKind.issue,
  input: NewMovement,
): Promise<RecordedMovement> {
  const note = validNote(input.note);
  // One transaction: the Balance changes only together with a new Movement.
  return prisma.$transaction(async (tx) => {
    const product = await getProduct(tx, input.productId);
    const quantity = toThousandths(input.quantity, product.unit);
    return addMovement(tx, {
      productId: product.id,
      kind,
      changeThousandths: kind === MovementKind.issue ? -quantity : quantity,
      authorId: input.authorId,
      note,
    });
  });
}

export interface NewReversal {
  // The mistaken Movement.
  movementId: number;
  authorId: number;
  // The same rules as for the other Movements.
  note: string | null;
}

// Records a Reversal: moves the full quantity of a Receipt or an Issue the
// opposite way. Throws, in this order: `404 not_found` for an unknown
// Movement, `409 not_reversible` for a Reversal, `409 already_reversed` for a
// Movement that has a Reversal, and `409 insufficient_stock` when the Balance
// would become negative.
export async function recordReversal(
  prisma: PrismaClient,
  input: NewReversal,
): Promise<RecordedMovement> {
  const note = validNote(input.note);
  // Transactions of this process run one after another, so a concurrent
  // Reversal of the same Movement is already visible here. The unique
  // `reversalOfId` backs this up.
  return prisma.$transaction(async (tx) => {
    const mistake = await tx.movement.findUnique({
      where: { id: input.movementId },
      include: WITH_LINKS,
    });
    if (!mistake) {
      throw movementNotFound();
    }
    if (mistake.kind === MovementKind.reversal) {
      throw new DomainError(
        409,
        'not_reversible',
        'A Reversal cannot be reversed. Record the Movement again instead.',
      );
    }
    if (mistake.reversedBy) {
      throw new DomainError(
        409,
        'already_reversed',
        'The Movement is already reversed.',
      );
    }
    return addMovement(tx, {
      productId: mistake.productId,
      kind: MovementKind.reversal,
      changeThousandths: -mistake.changeThousandths,
      authorId: input.authorId,
      note,
      reversalOfId: mistake.id,
    });
  });
}

// Changes the Balance and adds the Movement; must run in a transaction.
// Throws `409 insufficient_stock` when the Balance would become negative.
async function addMovement(
  tx: Prisma.TransactionClient,
  movement: Omit<
    Prisma.MovementUncheckedCreateInput,
    'balanceAfterThousandths' | 'changeThousandths'
  > & { changeThousandths: bigint },
): Promise<RecordedMovement> {
  const change = movement.changeThousandths;
  // The check and the change are one conditional update, so that concurrent
  // requests cannot pass the check together. A change into stock always passes.
  const [updated] = await tx.product.updateManyAndReturn({
    where: { id: movement.productId, balanceThousandths: { gte: -change } },
    data: { balanceThousandths: { increment: change } },
    select: { balanceThousandths: true },
  });
  if (!updated) {
    throw insufficientStock();
  }
  return tx.movement.create({
    data: { ...movement, balanceAfterThousandths: updated.balanceThousandths },
    include: WITH_LINKS,
  });
}

// Reads a Movement id from a path parameter, or throws `404 not_found` when
// the parameter cannot be an id.
export function parseMovementId(param: string): number {
  const id = parseId(param);
  if (id === undefined) {
    throw movementNotFound();
  }
  return id;
}

function movementNotFound(): DomainError {
  return new DomainError(404, 'not_found', 'No Movement has this id.');
}

function insufficientStock(): DomainError {
  return new DomainError(
    409,
    'insufficient_stock',
    'The Balance of the Product is not enough.',
  );
}

// Returns the note without spaces around it, null for a blank one, or throws
// `400 validation_failed` for a note that is too long.
function validNote(input: string | null): string | null {
  const note = input?.trim() ?? '';
  if (note.length > NOTE_MAX_LENGTH) {
    throw validationFailed('A note must have at most 500 characters.');
  }
  return note === '' ? null : note;
}

// Lists one page of the history of a Product, newest first. `total` counts
// all its Movements. Throws `404 not_found` for an unknown Product.
export function listMovements(
  prisma: PrismaClient,
  productId: number,
  pageRequest: PageRequest,
): Promise<{ movements: RecordedMovement[]; total: number }> {
  const where = { productId };
  // One transaction, so that the Movements and the total match.
  return prisma.$transaction(async (tx) => {
    await getProduct(tx, productId);
    const total = await tx.movement.count({ where });
    const skip = itemsBefore(pageRequest);
    // Past the end `skip` can be too large for the query.
    if (skip >= total) {
      return { movements: [], total };
    }
    const movements = await tx.movement.findMany({
      where,
      // Ids grow in the order of recording; two times can be equal.
      orderBy: { id: 'desc' },
      skip: Number(skip),
      take: pageRequest.limit,
      include: WITH_LINKS,
    });
    return { movements, total };
  });
}
