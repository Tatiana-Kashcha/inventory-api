import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { normalizeLogin } from '../accounts/login.js';
import {
  prepareDummyHash,
  verifyAgainstDummy,
  verifyPassword,
} from '../accounts/password-hashing.js';
import { DomainError } from '../common/domain-error.js';
import type { Account } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseSessionTtlDays } from './session-ttl.js';
import { SignInLock } from './sign-in-lock.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;
// 32 bytes in base64url without padding.
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

export interface SignInResult {
  token: string;
  expiresAt: Date;
  account: Account;
}

export interface Authenticated {
  account: Account;
  expiresAt: Date;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function invalidToken(): DomainError {
  return new DomainError(
    401,
    'invalid_token',
    'The token is missing or not valid.',
  );
}

@Injectable()
export class SessionsService implements OnModuleInit {
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly signInLock: SignInLock,
    config: ConfigService,
  ) {
    this.ttlMs =
      parseSessionTtlDays(config.get<string>('SESSION_TTL_DAYS')) * DAY_MS;
  }

  // Computed at start-up, so the first sign-in with an unknown login takes
  // as long as any other.
  async onModuleInit(): Promise<void> {
    await prepareDummyHash();
  }

  async signIn(login: string, password: string): Promise<SignInResult> {
    const normalizedLogin = normalizeLogin(login);
    const account = await this.signInLock.attempt(normalizedLogin, () =>
      this.checkCredentials(normalizedLogin, password),
    );
    if (!account) {
      throw this.invalidCredentials();
    }

    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = hashToken(token);
    const now = Date.now();
    const expiresAt = await this.prisma.$transaction(async (tx) => {
      // Every sign-in deletes all expired sessions, the Account's own included.
      await tx.session.deleteMany({
        where: { expiresAt: { lte: new Date(now) } },
      });
      // The password check above ran outside this transaction. If an Admin
      // deactivated the Account or set a new password since then, the
      // session they ended must not come back.
      const current = await tx.account.findUnique({
        where: { id: account.id },
      });
      if (!current?.active || current.passwordHash !== account.passwordHash) {
        throw this.invalidCredentials();
      }
      const session = await tx.session.findUnique({
        where: { accountId: account.id },
      });
      // Join the active session: a new token, the same expiry (ADR-0003).
      if (session) {
        await tx.sessionToken.create({
          data: { sessionId: session.id, tokenHash },
        });
        return session.expiresAt;
      }
      const created = await tx.session.create({
        data: {
          accountId: account.id,
          expiresAt: new Date(now + this.ttlMs),
          tokens: { create: { tokenHash } },
        },
      });
      return created.expiresAt;
    });
    return { token, expiresAt, account };
  }

  // Resolves a raw token to its Account and session, or throws
  // `401 invalid_token` / `401 session_expired`.
  async authenticate(token: string): Promise<Authenticated> {
    if (!TOKEN_FORMAT.test(token)) {
      throw invalidToken();
    }
    const sessionToken = await this.prisma.sessionToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { session: { include: { account: true } } },
    });
    // Deactivation ends the session; the `active` check also holds if a
    // token of a Deactivated account still exists.
    if (!sessionToken?.session.account.active) {
      throw invalidToken();
    }
    const { session } = sessionToken;
    if (Date.now() >= session.expiresAt.getTime()) {
      throw new DomainError(401, 'session_expired', 'The session has expired.');
    }
    return {
      account: session.account,
      expiresAt: session.expiresAt,
    };
  }

  // Ends the Account's session: every token of every device stops working.
  async endSession(accountId: number): Promise<void> {
    await this.prisma.$transaction((tx) =>
      tx.session.deleteMany({ where: { accountId } }),
    );
  }

  // The Account when it is active and the password matches; otherwise
  // undefined. A Deactivated account fails like a wrong password, after the
  // same password check, so neither the error nor the time reveals its state.
  private async checkCredentials(
    normalizedLogin: string,
    password: string,
  ): Promise<Account | undefined> {
    const account = await this.prisma.account.findUnique({
      where: { login: normalizedLogin },
    });
    if (!account) {
      await verifyAgainstDummy(password);
      return undefined;
    }
    const matches = await verifyPassword(password, account.passwordHash);
    return matches && account.active ? account : undefined;
  }

  private invalidCredentials(): DomainError {
    return new DomainError(
      401,
      'invalid_credentials',
      'The login or the password is wrong.',
    );
  }
}
