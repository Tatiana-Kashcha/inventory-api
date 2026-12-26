import { DomainError } from '../common/domain-error.js';
import { validationFailed } from '../common/validation.js';
import {
  Prisma,
  type Account,
  Role,
  type PrismaClient,
} from '../generated/prisma/client.js';
import { isValidDisplayName, isValidLogin, normalizeLogin } from './login.js';
import { hashPassword } from './password-hashing.js';
import { checkPassword } from './password-policy.js';

export function isRole(value: string): value is Role {
  return (Object.values(Role) as string[]).includes(value);
}

export interface NewAccount {
  login: string;
  displayName: string;
  password: string;
  role: Role;
}

// Creates an Account. Never changes an existing Account: a taken login
// (in any letter case) is refused with `409 login_taken`.
export async function createAccount(
  prisma: PrismaClient,
  input: NewAccount,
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
        role: input.role,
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
export function validLoginAndName(input: {
  login: string;
  displayName: string;
}): string {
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

export function loginTaken(): DomainError {
  return new DomainError(409, 'login_taken', 'This login is already taken.');
}

// Every Account, Deactivated accounts included, ordered by login.
export function listAccounts(prisma: PrismaClient): Promise<Account[]> {
  return prisma.account.findMany({ orderBy: { login: 'asc' } });
}
