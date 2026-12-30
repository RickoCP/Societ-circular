import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

test('Live Carbon v2.0 renders flag-gated tabs with zero overflow, zero console errors, and no runaway polling', async ({ page }) => {
  const email = process.env.SOCIET_E2E_EMAIL;
  const password = process.env.SOCIET_E2E_PASSWORD;
  if (!email || !password) {
    throw new Error('SOCIET_E2E_EMAIL and SOCIET_E2E_PASSWORD must be configured by playwright.carbon-live.config.ts');
  }

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const carbonRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('request', (req) => {
    if (req.url().includes('/api/carbon/')) carbonRequests.push(req.url());
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();

  const nav = page.getByRole('navigation', { name: 'Navigasi operasional' });
  await expect(nav).toBeVisible();
  await nav.getByRole('button', { name: 'Carbon' }).click();

  await expect(page.getByRole('heading', { name: 'SOCIET Carbon' })).toBeVisible();
  await expect(page.getByText('MODE DEMO / SIMULASI (TEST-ONLY)')).toHaveCount(0);

  const carbonNav = page.getByRole('navigation', { name: 'Navigasi SOCIET Carbon' });
  await expect(carbonNav.getByRole('button', { name: 'Ringkasan' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Tugas' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Paspor' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Korporasi' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Portofolio' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Sponsor' })).toBeVisible();
  await expect(carbonNav.getByRole('button', { name: 'Pembiayaan' })).toBeVisible();

  await page.waitForTimeout(800);
  const countAfterMount = carbonRequests.length;
  expect(countAfterMount).toBeLessThanOrEqual(8);

  // Confirm zero runaway polling during 3s idle
  await page.waitForTimeout(3000);
  expect(carbonRequests.length - countAfterMount).toBe(0);

  // Check zero horizontal overflow across 360, 390, 768, and 1440px
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
  }

  // Test mobile compact nav + Lainnya drawer at 360x800
  await page.setViewportSize({ width: 360, height: 800 });
  const mobileNav = page.getByRole('navigation', { name: 'Navigasi Mobile SOCIET Carbon' });
  await expect(mobileNav).toBeVisible();
  await mobileNav.getByRole('button', { name: 'Tugas' }).click();
  await expect(page.getByRole('heading', { name: 'Skor Kesiapan & Antrean Tugas' })).toBeVisible();
  await mobileNav.getByRole('button', { name: 'Paspor' }).click();
  await expect(page.getByRole('heading', { name: 'Paspor Digital Sampah & Token QR' })).toBeVisible();
  await mobileNav.getByRole('button', { name: 'Lainnya' }).click();
  await mobileNav.getByRole('button', { name: 'Pembiayaan' }).click();
  await expect(page.getByRole('heading', { name: 'Pembiayaan Hijau & Paket Mitra' })).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
