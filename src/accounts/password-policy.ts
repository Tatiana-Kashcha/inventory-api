export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRule =
  | 'password_too_short'
  | 'password_too_long'
  | 'password_invalid_characters'
  | 'password_missing_uppercase'
  | 'password_missing_lowercase'
  | 'password_missing_digit'
  | 'password_missing_special';

// Printable ASCII without space: codes 33–126.
const ALLOWED = /^[\x21-\x7e]*$/;
// A special character is printable ASCII that is not a letter or a digit.
const SPECIAL = /[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/;

// Returns every rule the password breaks; an empty list means it is valid.
export function checkPassword(password: string): PasswordRule[] {
  const broken: PasswordRule[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) broken.push('password_too_short');
  if (password.length > PASSWORD_MAX_LENGTH) broken.push('password_too_long');
  if (!ALLOWED.test(password)) broken.push('password_invalid_characters');
  if (!/[A-Z]/.test(password)) broken.push('password_missing_uppercase');
  if (!/[a-z]/.test(password)) broken.push('password_missing_lowercase');
  if (!/[0-9]/.test(password)) broken.push('password_missing_digit');
  if (!SPECIAL.test(password)) broken.push('password_missing_special');
  return broken;
}
