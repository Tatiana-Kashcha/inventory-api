import { DomainError } from '../common/domain-error.js';
import { validationFailed } from '../common/validation.js';
import {
  Prisma,
  type Account,
  type PrismaClient,
} from '../generated/prisma/client.js';
import { isValidDisplayName, isValidLogin, normalizeLogin } from './login.js';
import { hashPassword } from './password-hashing.js';
import { checkPassword } from './password-policy.js';

export interface NewAdmin {
  login: string;
  displayName: string;
  password: string;
}

// Checks everything about a new Admin except the password, so
// `npm run admin:create` can refuse a taken login before it asks for one.
// createAdmin checks the same again: the login can be taken in between.
export async function checkNewAdmin(
  prisma: PrismaClient,
  input: Omit<NewAdmin, 'password'>,
): Promise<void> {
  const login = validLoginAndName(input);
  const existing = await prisma.account.findUnique({ where: { login } });
  if (existing) {
    throw loginTaken();
  }
}

// Creates an Account with the `admin` role. Used by `npm run admin:create`.
// Never changes an existing Account: a taken login is refused.
export async function createAdmin(
  prisma: PrismaClient,
  input: NewAdmin,
): Promise<Account> {
  const login = validLoginAndName(input);
  const violations = checkPassword(input.password);
  if (violations.length > 0) {
    throw new DomainError(
      400,
      'password_invalid',
      'The password breaks the password rules.',
      violations,
    );
  }
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.account.create({
      data: {
        login,
        displayName: input.displayName,
        passwordHash,
        role: 'admin',
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw loginTaken();
    }
    throw error;
  }
}

// Returns the normalized login, or throws for an invalid login or display name.
function validLoginAndName(input: Omit<NewAdmin, 'password'>): string {
  const login = normalizeLogin(input.login);
  if (!isValidLogin(login)) {
    throw new DomainError(
      400,
      'invalid_login',
      'A login must have 3–32 characters: a–z, 0–9, ".", "-" or "_".',
    );
  }
  if (!isValidDisplayName(input.displayName)) {
    throw validationFailed('A display name must have 1–100 characters.');
  }
  return login;
}

function loginTaken(): DomainError {
  return new DomainError(409, 'login_taken', 'This login is already taken.');
}
