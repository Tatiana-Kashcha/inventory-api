import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  accountNotFound,
  activateAccount,
  changeAccount,
  createAccount,
  deactivateAccount,
  isRole,
  listAccounts,
  setPassword,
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

  @Post(':id/password')
  @HttpCode(204)
  async setPassword(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { password } = requireStringFields(body, ['password']);
    await setPassword(this.prisma, accountId(id), password);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  async deactivate(@Param('id') id: string): Promise<AccountView> {
    return toAccountView(await deactivateAccount(this.prisma, accountId(id)));
  }

  @Post(':id/activate')
  @HttpCode(200)
  async activate(@Param('id') id: string): Promise<AccountView> {
    return toAccountView(await activateAccount(this.prisma, accountId(id)));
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
