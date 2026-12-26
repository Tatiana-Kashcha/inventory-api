export const DEFAULT_SESSION_TTL_DAYS = 7;

// Parses SESSION_TTL_DAYS: a positive integer, 7 when not set.
export function parseSessionTtlDays(value: string | undefined): number {
  if (value === undefined || value === '') {
    return DEFAULT_SESSION_TTL_DAYS;
  }
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new Error(
      `SESSION_TTL_DAYS must be a positive integer, got "${value}".`,
    );
  }
  return Number(value);
}
