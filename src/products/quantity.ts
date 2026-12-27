import { DomainError } from '../common/domain-error.js';
import { Unit } from '../generated/prisma/client.js';

const MAX_QUANTITY = 1_000_000;

// Units that are counted in whole numbers. The others may have up to three
// decimal places.
const WHOLE_UNITS: readonly Unit[] = [Unit.pcs, Unit.pack];

// Quantities are stored as whole thousandths of the Unit, so that they add up
// exactly. The API shows them as JSON numbers.
export function fromThousandths(thousandths: bigint): number {
  return Number(thousandths) / 1000;
}

// Converts the quantity of a Movement to thousandths. A quantity that is not
// above 0, is too large or is more precise than the Unit allows is refused
// with `400 invalid_quantity`, never rounded.
export function toThousandths(quantity: number, unit: Unit): bigint {
  if (!(quantity > 0 && quantity <= MAX_QUANTITY)) {
    throw invalidQuantity(
      `A quantity must be above 0 and at most ${MAX_QUANTITY}.`,
    );
  }
  if (WHOLE_UNITS.includes(unit) && !Number.isInteger(quantity)) {
    throw invalidQuantity(`A quantity in "${unit}" must be a whole number.`);
  }
  // Binary floating point makes 1.005 * 1000 slightly less than 1005. So the
  // nearest whole number is taken, and it must give back the same quantity.
  const thousandths = Math.round(quantity * 1000);
  if (thousandths / 1000 !== quantity) {
    throw invalidQuantity(
      `A quantity in "${unit}" can have at most three decimal places.`,
    );
  }
  return BigInt(thousandths);
}

function invalidQuantity(message: string): DomainError {
  return new DomainError(400, 'invalid_quantity', message);
}
