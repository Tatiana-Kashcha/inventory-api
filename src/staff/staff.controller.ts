import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  accountNotFound,
  changeAccount,
  createAccount,
  isRole,
  listAccounts,
} from '../accounts/accounts.js';
import { toAccountView, type AccountView } from '../accounts/account-view.js';
import { AdminOnly } from '../auth/admin-only.decorator.js';
import {
  optionalStringFields,
  requireStringFields,
  validationFailed,
} from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';

// Account management. Every route is open only to Admins.
@AdminOnly()
@Controller('staff')
export class StaffController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  async create(@Body() body: unknown): Promise<AccountView> {
    const { login, displayName, password, role } = requireStringFields(body, [
      'login',
      'displayName',
      'password',
      'role',
    ]);
    if (!isRole(role)) {
      throw validationFailed('The role must be "storekeeper" or "admin".');
    }
    const account = await createAccount(this.prisma, {
      login,
      displayName,
      password,
      role,
    });
    return toAccountView(account);
  }

  @Get()
  async list(): Promise<AccountView[]> {
    const accounts = await listAccounts(this.prisma);
    return accounts.map(toAccountView);
  }

  @Patch(':id')
  async change(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AccountView> {
    const { role, displayName } = optionalStringFields(body, [
      'role',
      'displayName',
    ]);
    if (role === undefined && displayName === undefined) {
      throw validationFailed('Give a "role", a "displayName" or both.');
    }
    if (role !== undefined && !isRole(role)) {
      throw validationFailed('The role must be "storekeeper" or "admin".');
    }
    const account = await changeAccount(this.prisma, accountId(id), {
      role,
      displayName,
    });
    return toAccountView(account);
  }
}

// Account ids are positive 32-bit integers, written without leading zeros.
// Any other `:id` names no Account.
function accountId(param: string): number {
  const id = Number(param);
  if (!/^[1-9]\d*$/.test(param) || id > 2_147_483_647) {
    throw accountNotFound();
  }
  return id;
}
