import { expect, test } from '@playwright/test';

test('LivePortal shows disabled Carbon notice when SOCIET_CARBON_ENABLED=false without demo watermark leakage', async ({ page }) => {
  const email = process.env.SOCIET_E2E_EMAIL;
  const password = process.env.SOCIET_E2E_PASSWORD;
  if (!email || !password) {
    throw new Error('SOCIET_E2E_EMAIL and SOCIET_E2E_PASSWORD must be configured by playwright.config.ts');
  }

  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();

  const nav = page.getByRole('navigation', { name: 'Navigasi operasional' });
  await expect(nav).toBeVisible();
  await nav.getByRole('button', { name: 'Carbon' }).click();

  await expect(page.getByText(/SOCIET_CARBON_ENABLED/i)).toBeVisible();
  await expect(page.getByText('MODE DEMO / SIMULASI (TEST-ONLY)')).toHaveCount(0);
});
