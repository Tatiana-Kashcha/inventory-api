import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { toAccountView, type AccountView } from '../accounts/account-view.js';
import { requireStringFields } from '../common/validation.js';
import { CurrentAuth } from './current-auth.decorator.js';
import { Public } from './public.decorator.js';
import { SessionsService, type Authenticated } from './sessions.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly sessions: SessionsService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
  ): Promise<{ token: string; expiresAt: Date; account: AccountView }> {
    const { login, password } = requireStringFields(body, [
      'login',
      'password',
    ]);
    const result = await this.sessions.signIn(login, password);
    return {
      token: result.token,
      expiresAt: result.expiresAt,
      account: toAccountView(result.account),
    };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentAuth() auth: Authenticated): Promise<void> {
    await this.sessions.endSession(auth.account.id);
  }

  @Get('me')
  me(@CurrentAuth() auth: Authenticated): {
    expiresAt: Date;
    account: AccountView;
  } {
    return { expiresAt: auth.expiresAt, account: toAccountView(auth.account) };
  }
}
