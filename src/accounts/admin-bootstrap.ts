import type { Account, PrismaClient } from '../generated/prisma/client.js';
import { createAccount, loginTaken, validLoginAndName } from './accounts.js';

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
export function createAdmin(
  prisma: PrismaClient,
  input: NewAdmin,
): Promise<Account> {
  return createAccount(prisma, { ...input, role: 'admin' });
}
