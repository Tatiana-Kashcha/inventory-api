import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

export const E2E_DATABASE_FILE = 'data/test.db';
export const E2E_DATABASE_URL = `file:./${E2E_DATABASE_FILE}`;

// Recreates the e2e database file and applies all migrations before the run.
export default function setup(): void {
  rmSync(E2E_DATABASE_FILE, { force: true });
  rmSync(`${E2E_DATABASE_FILE}-journal`, { force: true });
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });
}
