import { DomainError } from '../common/domain-error.js';
import { validationFailed } from '../common/validation.js';
import {
  Prisma,
  type Account,
  Role,
  type PrismaClient,
} from '../generated/prisma/client.js';
import { isValidDisplayName, isValidLogin, normalizeLogin } from './login.js';
import { hashPassword, verifyPassword } from './password-hashing.js';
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
  requireValidPassword(input.password);
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction((tx) =>
      tx.account.create({
        data: {
          login,
          displayName: input.displayName,
          passwordHash,
          role: input.role,
        },
      }),
    );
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

// Throws `400 password_invalid` with the broken rules when the password
// breaks the password policy.
function requireValidPassword(password: string): void {
  const violations = checkPassword(password);
  if (violations.length > 0) {
    throw new DomainError(
      400,
      'password_invalid',
      'The password breaks the password rules.',
      violations,
    );
  }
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

// Sets a new password for an Account and ends its session, so every token
// of every device stops working. Throws `404 not_found` for an unknown id.
export async function setPassword(
  prisma: PrismaClient,
  id: number,
  password: string,
): Promise<void> {
  requireValidPassword(password);
  const passwordHash = await hashPassword(password);
  try {
    await prisma.$transaction([
      prisma.account.update({ where: { id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { accountId: id } }),
    ]);
  } catch (error) {
    if (isRecordNotFound(error)) {
      throw accountNotFound();
    }
    throw error;
  }
}

// Changes the signed-in Staff member's own password and ends their session,
// so every token of every device stops working. A wrong current password is
// refused with `400 current_password_incorrect` and does not count toward
// the sign-in lock.
export async function changeOwnPassword(
  prisma: PrismaClient,
  account: Account,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (!(await verifyPassword(currentPassword, account.passwordHash))) {
    throw currentPasswordIncorrect();
  }
  requireValidPassword(newPassword);
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    // The current password was checked against the hash read before this
    // transaction. If the password changed since then (for example an Admin
    // set a new one), the given current password is no longer current.
    const { count } = await tx.account.updateMany({
      where: { id: account.id, passwordHash: account.passwordHash },
      data: { passwordHash },
    });
    if (count === 0) {
      throw currentPasswordIncorrect();
    }
    await tx.session.deleteMany({ where: { accountId: account.id } });
  });
}

function currentPasswordIncorrect(): DomainError {
  return new DomainError(
    400,
    'current_password_incorrect',
    'The current password is wrong.',
  );
}

// Deactivates an Account and ends its session at once. Refused with
// `409 last_admin` when no active Admin would remain. A Deactivated account
// is returned unchanged. Throws `404 not_found` for an unknown id.
export function deactivateAccount(
  prisma: PrismaClient,
  id: number,
): Promise<Account> {
  return keepingAnActiveAdmin(prisma, async (tx) => {
    const account = await findAccount(tx, id);
    if (!account.active) {
      return account;
    }
    await tx.session.deleteMany({ where: { accountId: id } });
    return tx.account.update({ where: { id }, data: { active: false } });
  });
}

// Activates a Deactivated account. An active Account is returned unchanged.
// Throws `404 not_found` for an unknown id.
export function activateAccount(
  prisma: PrismaClient,
  id: number,
): Promise<Account> {
  return prisma.$transaction(async (tx) => {
    const account = await findAccount(tx, id);
    if (account.active) {
      return account;
    }
    return tx.account.update({ where: { id }, data: { active: true } });
  });
}

async function findAccount(
  tx: Prisma.TransactionClient,
  id: number,
): Promise<Account> {
  const account = await tx.account.findUnique({ where: { id } });
  if (!account) {
    throw accountNotFound();
  }
  return account;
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
