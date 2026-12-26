import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Authenticated } from './sessions.service.js';

export type AuthenticatedRequest = Request & { auth?: Authenticated };

// The signed-in Account and session that AuthGuard attached to the request.
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Authenticated => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new Error('CurrentAuth used on a route without AuthGuard.');
    }
    return request.auth;
  },
);
