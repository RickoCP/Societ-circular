import { defineConfig, devices } from '@playwright/test';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';

const url = process.env.SOCIET_E2E_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use a dedicated SOCIET_E2E_DATABASE_URL database ending in _test');
}

const salt = randomBytes(16);
const password = process.env.SOCIET_E2E_PASSWORD || 'synthetic-' + randomUUID();
const email = process.env.SOCIET_E2E_EMAIL || 'carbon-live-' + randomUUID() + '@example.invalid';
process.env.SOCIET_E2E_EMAIL = email;
process.env.SOCIET_E2E_PASSWORD = password;

export default defineConfig({
  testDir: './tests/carbon-live',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'retain-on-failure',
    launchOptions: process.env.SOCIET_CHROMIUM_PATH
      ? { executablePath: process.env.SOCIET_CHROMIUM_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : {},
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run start',
    url: 'http://127.0.0.1:4175/api/health',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      NODE_ENV: 'production',
      PORT: '4175',
      SOCIET_DEMO_MODE: 'false',
      DATABASE_URL: url,
      SOCIET_CARBON_ENABLED: 'true',
      SOCIET_CARBON_MRV_ENABLED: 'true',
      SOCIET_CARBON_REGISTRY_ENABLED: 'true',
      SOCIET_CARBON_MARKET_ENABLED: 'true',
      SOCIET_CARBON_FINANCE_ENABLED: 'true',
      SOCIET_CARBON_PASSPORT_ENABLED: 'true',
      SOCIET_CARBON_CORPORATE_ENABLED: 'true',
      SOCIET_CARBON_READINESS_ENABLED: 'true',
      SOCIET_CARBON_PORTFOLIO_ENABLED: 'true',
      SOCIET_CARBON_SPONSOR_ENABLED: 'true',
      SOCIET_CARBON_FINANCING_ENABLED: 'true',
      SOCIET_ACCOUNTS_JSON: JSON.stringify([
        {
          id: 'e2e-carbon-manager',
          tenantId: 'e2e-carbon-' + randomUUID(),
          email,
          name: 'Synthetic Carbon Manager',
          role: 'TPS_MANAGER',
          passwordHash: salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex'),
        },
      ]),
    },
  },
});
