import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainError } from '../common/domain-error.js';
import { IS_ADMIN_ONLY } from './admin-only.decorator.js';
import type { AuthenticatedRequest } from './current-auth.decorator.js';
import { IS_PUBLIC } from './public.decorator.js';
import { SessionsService, invalidToken } from './sessions.service.js';

// Global guard: every route requires a valid Bearer token unless it is
// marked @Public(). A route marked @AdminOnly() also requires the Admin role.
// The Account is read from the database on every request.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(request.headers.authorization);
    if (token === undefined) {
      throw invalidToken();
    }
    request.auth = await this.sessions.authenticate(token);
    const isAdminOnly = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_ADMIN_ONLY,
      [context.getHandler(), context.getClass()],
    );
    if (isAdminOnly && request.auth.account.role !== 'admin') {
      throw new DomainError(
        403,
        'forbidden',
        'Only an Admin may use this endpoint.',
      );
    }
    return true;
  }
}

function bearerToken(header: string | undefined): string | undefined {
  const match = /^Bearer (\S+)$/i.exec(header ?? '');
  return match?.[1];
}
