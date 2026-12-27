// Quantities are stored as whole thousandths of the Unit, so that they add up
// exactly. The API shows them as JSON numbers.
export function fromThousandths(thousandths: bigint): number {
  return Number(thousandths) / 1000;
}
