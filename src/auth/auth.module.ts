import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { SessionsService } from './sessions.service.js';
import { SignInLock } from './sign-in-lock.js';

@Module({
  controllers: [AuthController],
  providers: [
    SessionsService,
    SignInLock,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}
