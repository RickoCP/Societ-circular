import { expect, test } from '@playwright/test';

for (const width of [360, 390, 768, 1440]) {
  test(`SOCIET Carbon responsive layout has no horizontal overflow at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route('**/*', (route) =>
      route.request().url().startsWith(baseURL!) ? route.continue() : route.abort()
    );
    await page.goto('/');
    if (width < 768) {
      await page.locator('#mobile-menu-trigger').click();
      const drawer = page.getByRole('dialog', { name: 'Menu aplikasi' });
      await expect(drawer).toBeVisible();
      await drawer.getByRole('button').filter({ hasText: 'SOCIET Carbon (Demo)' }).first().click();
      await expect(drawer).toHaveCount(0);
    } else {
      await page.locator('aside:visible').getByRole('button').filter({ hasText: 'SOCIET Carbon (Demo)' }).first().click();
    }
    await expect(page.getByRole('heading', { name: 'SOCIET Carbon' })).toBeVisible();
    await expect(page.getByText('MODE DEMO / SIMULASI (TEST-ONLY)')).toBeVisible();
    const overviewOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overviewOverflow, 'overview overflow').toBeLessThanOrEqual(2);

    for (const tabLabel of ['Traceability', 'Keuangan']) {
      if (width < 640) {
        const mobileNav = page.getByRole('navigation', { name: 'Navigasi Mobile SOCIET Carbon' });
        await mobileNav.getByRole('button', { name: 'Lainnya' }).click();
        await mobileNav.getByRole('button', { name: tabLabel }).click();
      } else {
        await page.getByRole('button', { name: tabLabel }).first().click();
      }
      const tabOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(tabOverflow, `${tabLabel} overflow`).toBeLessThanOrEqual(2);
    }
  });
}
