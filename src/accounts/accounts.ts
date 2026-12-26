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

export interface AccountChange {
  displayName?: string;
  role?: Role;
}

// Changes the role and/or the display name of an Account.
// Throws `404 not_found` for an unknown id.
export async function changeAccount(
  prisma: PrismaClient,
  id: number,
  change: AccountChange,
): Promise<Account> {
  if (
    change.displayName !== undefined &&
    !isValidDisplayName(change.displayName)
  ) {
    throw validationFailed('A display name must have 1–100 characters.');
  }
  try {
    return await keepingAnActiveAdmin(prisma, (tx) =>
      tx.account.update({
        where: { id },
        data: { displayName: change.displayName, role: change.role },
      }),
    );
  } catch (error) {
    if (isRecordNotFound(error)) {
      throw accountNotFound();
    }
    throw error;
  }
}

export function accountNotFound(): DomainError {
  return new DomainError(404, 'not_found', 'No Account has this id.');
}

// Prisma's error for an update or delete of a row that does not exist.
function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

// Runs `update` in a transaction and refuses it with `409 last_admin` when
// no active Admin remains afterwards. The check runs after the change, in the
// same transaction, so a refused change is rolled back and leaves nothing
// changed. For every change that can take away an Admin: a role change and a
// deactivation.
export async function keepingAnActiveAdmin<T>(
  prisma: PrismaClient,
  update: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const result = await update(tx);
    const activeAdmins = await tx.account.count({
      where: { role: Role.admin, active: true },
    });
    if (activeAdmins === 0) {
      throw lastAdmin();
    }
    return result;
  });
}

function lastAdmin(): DomainError {
  return new DomainError(
    409,
    'last_admin',
    'This change would leave the shop without an active Admin.',
  );
}
