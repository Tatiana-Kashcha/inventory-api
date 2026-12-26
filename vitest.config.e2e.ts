import { defineConfig } from 'vitest/config';
import { E2E_DATABASE_URL } from './test/e2e-global-setup.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/e2e-global-setup.ts'],
    // All files share one SQLite file: run them one after another.
    fileParallelism: false,
    // Set before the app loads .env, so the e2e run never touches the dev database.
    env: { DATABASE_URL: E2E_DATABASE_URL },
  },
});
