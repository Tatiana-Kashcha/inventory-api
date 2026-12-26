import { Body, Controller, Get, Post } from '@nestjs/common';
import { createAccount, isRole, listAccounts } from '../accounts/accounts.js';
import { toAccountView, type AccountView } from '../accounts/account-view.js';
import { AdminOnly } from '../auth/admin-only.decorator.js';
import { requireStringFields, validationFailed } from '../common/validation.js';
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
}
