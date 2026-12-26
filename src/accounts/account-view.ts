import type { Account } from '../generated/prisma/client.js';

// Account data as the API returns it. The password hash never appears.
export interface AccountView {
  id: number;
  login: string;
  displayName: string;
  role: Account['role'];
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toAccountView(account: Account): AccountView {
  return {
    id: account.id,
    login: account.login,
    displayName: account.displayName,
    role: account.role,
    active: account.active,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}
