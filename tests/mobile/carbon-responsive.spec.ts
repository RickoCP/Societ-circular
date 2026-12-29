import { expect, test } from '@playwright/test';

for (const width of [360, 390, 768, 1440]) {
  test(`SOCIET Carbon responsive layout has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    if (width < 768) {
      await page.getByRole('button', { name: /Menu/i }).first().click();
    }
    await page.getByText('SOCIET Carbon (Demo)').first().click();
    await expect(page.getByRole('heading', { name: 'SOCIET Carbon' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });
}
