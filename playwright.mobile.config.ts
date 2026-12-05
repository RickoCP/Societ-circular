import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/mobile',
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    serviceWorkers: 'block',
    launchOptions: process.env.SOCIET_CHROMIUM_PATH ? {
      executablePath: process.env.SOCIET_CHROMIUM_PATH,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    } : {},
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:4174/api/health',
    env: { SOCIET_DEMO_MODE: 'true', PORT: '4174', NODE_ENV: 'development' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
