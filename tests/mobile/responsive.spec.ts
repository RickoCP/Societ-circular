import { test, expect, type Page } from '@playwright/test';

const modules = [
  ['Command Center', 'Command Center'],
  ['Collector App', 'Petugas'],
  ['Portal Warga & Mitra', 'Warga'],
  ['Bank Sampah & Point', 'Bank Sampah'],
  ['Operasional TPS 3R', 'Operasional TPS 3R'],
  ['Armada & Petugas', 'Armada & Petugas'],
  ['Keuangan & Iuran', 'Keuangan & Iuran'],
  ['Pengaduan & SLA', 'Pengaduan & SLA'],
  ['Analitik & Leaderboard', 'Analitik & Leaderboard'],
  ['Jejak Audit Sistem', 'Jejak Audit Sistem'],
  ['Dokumentasi Sistem', 'Dokumentasi Sistem'],
] as const;

async function assertNoPageOverflow(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label).toBe(true);
}

for (const width of [320, 360, 390, 768, 1280]) {
  test(`all demo modules fit a ${width}px viewport`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 800 });
    // Layout should also work without network-loaded fonts, avatars and tiles.
    await page.route('**/*', route => route.request().url().startsWith(baseURL!) ? route.continue() : route.abort());
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Command Center', exact: true })).toBeVisible();
    for (const [label, heading] of modules) {
      if (width < 768) {
        const trigger = page.locator('#mobile-menu-trigger');
        await trigger.click();
        const drawer = page.getByRole('dialog', { name: 'Menu aplikasi' });
        await expect(drawer).toBeVisible();
        await drawer.getByRole('button').filter({ hasText: label }).first().click();
        await expect(drawer).toHaveCount(0);
        const targets = await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button').evaluateAll(buttons =>
          buttons.map(button => ({ width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height })));
        expect(targets).toHaveLength(5);
        for (const target of targets) {
          expect(target.width).toBeGreaterThanOrEqual(44);
          expect(target.height).toBeGreaterThanOrEqual(44);
        }
      } else {
        await page.locator('aside:visible').getByRole('button').filter({ hasText: label }).first().click();
      }
      await expect(page.locator('main h1')).toHaveText(heading);
      await assertNoPageOverflow(page, label);

      if (label === 'Bank Sampah & Point' || label === 'Operasional TPS 3R') {
        const tabs = page.getByRole('tablist').getByRole('tab');
        for (let i = 0; i < await tabs.count(); i++) {
          await tabs.nth(i).click();
          await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
          await assertNoPageOverflow(page, label + ' tab ' + i);
        }
      }
    }
    if (width < 768) {
      await page.locator('#mobile-menu-trigger').click();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Menu aplikasi' })).toHaveCount(0);
      await expect(page.locator('#mobile-menu-trigger')).toBeFocused();
    }
  });
}
