// A login is case-insensitive: input is lowercased before validation and lookup.
export function normalizeLogin(login: string): string {
  return login.toLowerCase();
}

const LOGIN_FORMAT = /^[a-z0-9._-]{3,32}$/;

export function isValidLogin(normalizedLogin: string): boolean {
  return LOGIN_FORMAT.test(normalizedLogin);
}

export const DISPLAY_NAME_MAX_LENGTH = 100;

export function isValidDisplayName(displayName: string): boolean {
  return (
    displayName.length >= 1 && displayName.length <= DISPLAY_NAME_MAX_LENGTH
  );
}
