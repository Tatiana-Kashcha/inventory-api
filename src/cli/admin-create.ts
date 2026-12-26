// Creates an Admin Account on the server (ADR-0004).
// Usage: npm run admin:create -- --login <login> --name "<display name>"
// The password is asked twice without echo, so it never lands in shell history.
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkNewAdmin, createAdmin } from '../accounts/admin-bootstrap.js';
import { DomainError } from '../common/domain-error.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { DEFAULT_DATABASE_URL } from '../prisma/prisma.service.js';

const USAGE =
  'Usage: npm run admin:create -- --login <login> --name "<display name>"';

class CliError extends Error {}

function readArguments(): { login: string; displayName: string } {
  let values: { login?: string; name?: string };
  try {
    ({ values } = parseArgs({
      options: { login: { type: 'string' }, name: { type: 'string' } },
      strict: true,
    }));
  } catch (error) {
    throw new CliError(`${(error as Error).message}\n${USAGE}`);
  }
  if (values.login === undefined || values.name === undefined) {
    throw new CliError(USAGE);
  }
  return { login: values.login, displayName: values.name };
}

// Input typed or pasted after Enter, kept for the next prompt.
let pendingInput = '';

// Reads one line from the terminal without showing what is typed.
function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) {
    return Promise.reject(
      new CliError('The password prompt needs an interactive terminal.'),
    );
  }
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();

  return new Promise((resolve, reject) => {
    let input = '';
    const finish = (error?: Error, rest = '') => {
      pendingInput = rest;
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(input);
    };
    const onData = (chunk: string) => {
      const chars = [...chunk];
      for (const [index, char] of chars.entries()) {
        if (char === '\r' || char === '\n') {
          // Skip the \n of a pasted \r\n line break.
          const next = chars[index + 1] === '\n' && char === '\r' ? 2 : 1;
          finish(undefined, chars.slice(index + next).join(''));
          return;
        }
        if (char === '\u0003') {
          finish(new CliError('Cancelled.'));
          return;
        }
        if (char === '\u007f' || char === '\b') {
          input = input.slice(0, -1);
        } else {
          input += char;
        }
      }
    };
    stdin.on('data', onData);
    if (pendingInput !== '') {
      onData(pendingInput);
    }
  });
}

function databaseUrl(): string {
  // Same source as the API: the environment first, then .env.
  if (process.env.DATABASE_URL === undefined && existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  return process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
}

async function main(): Promise<void> {
  const { login, displayName } = readArguments();
  const prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: databaseUrl() }),
  });
  try {
    // Refuse a taken or invalid login before asking for the password.
    await checkNewAdmin(prisma, { login, displayName });
    const password = await promptHidden('Password: ');
    const repeated = await promptHidden('Repeat the password: ');
    if (password !== repeated) {
      throw new CliError('The passwords do not match.');
    }

    const account = await createAdmin(prisma, {
      login,
      displayName,
      password,
    });
    console.log(
      `Created Admin "${account.login}" (${account.displayName}), id ${account.id}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

try {
  await main();
} catch (error) {
  if (error instanceof DomainError) {
    console.error(`Error: ${error.code}: ${error.message}`);
    for (const rule of error.violations ?? []) {
      console.error(`  - ${rule}`);
    }
  } else if (error instanceof CliError) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}
