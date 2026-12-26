import { Injectable } from '@nestjs/common';
import { DomainError } from '../common/domain-error.js';

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

interface LoginAttempts {
  // Consecutive failed sign-ins.
  failures: number;
  // Sign-ins whose password check has not finished yet.
  inProgress: number;
  // Set at the MAX_FAILURES-th failure in a row.
  lockedUntil?: number;
}

// In-memory counter of consecutive failed sign-ins per normalized login,
// logins that do not exist included. In-memory is enough because the API
// runs as one process (ADR-0001); a restart clears the counters.
@Injectable()
export class SignInLock {
  private readonly attempts = new Map<string, LoginAttempts>();

  // Runs `checkCredentials` for the normalized login, or throws
  // `429 too_many_attempts` while the login is locked.
  // `checkCredentials` returns a value for a successful sign-in and
  // `undefined` for a failed one; a failure is counted, a success resets the
  // count. If it throws, nothing is counted.
  //
  // A check in progress counts as a possible failure, so sign-ins that arrive
  // at the same time get at most MAX_FAILURES password checks in a row.
  async attempt<T>(
    login: string,
    checkCredentials: () => Promise<T | undefined>,
  ): Promise<T | undefined> {
    const entry = this.startAttempt(login);
    let result: T | undefined;
    try {
      result = await checkCredentials();
    } finally {
      entry.inProgress -= 1;
    }
    if (result === undefined) {
      entry.failures += 1;
      if (entry.failures === MAX_FAILURES) {
        entry.lockedUntil = Date.now() + LOCK_MS;
      }
    } else {
      entry.failures = 0;
    }
    if (
      entry.failures === 0 &&
      entry.inProgress === 0 &&
      this.attempts.get(login) === entry
    ) {
      this.attempts.delete(login);
    }
    return result;
  }

  private startAttempt(login: string): LoginAttempts {
    let entry = this.attempts.get(login);
    // A lock that has ended is removed, so the count starts again from zero.
    if (entry?.lockedUntil !== undefined && Date.now() >= entry.lockedUntil) {
      this.attempts.delete(login);
      entry = undefined;
    }
    if (!entry) {
      entry = { failures: 0, inProgress: 0 };
      this.attempts.set(login, entry);
    }
    if (entry.failures + entry.inProgress >= MAX_FAILURES) {
      throw new DomainError(
        429,
        'too_many_attempts',
        'Too many failed sign-ins. Try again later.',
      );
    }
    entry.inProgress += 1;
    return entry;
  }
}
