// Ids are positive 32-bit integers, written without leading zeros.
// Returns undefined for any other path parameter: it names nothing.
export function parseId(param: string): number | undefined {
  const id = Number(param);
  return /^[1-9]\d*$/.test(param) && id <= 2_147_483_647 ? id : undefined;
}
