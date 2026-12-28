import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3099',
    viewport: { width: 412, height: 900 }, // phone-first
  },
  webServer: {
    command: 'npm run build -w core && npm run build -w web && npx tsx e2e/start.ts',
    url: 'http://localhost:3099/healthz',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
