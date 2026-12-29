import { expect, test } from '@playwright/test';

test('Demo UI displays watermarked SOCIET Carbon sandbox without claiming official status', async ({ page }) => {
  await page.goto('/');
  await page.getByText('SOCIET Carbon (Demo)').first().click();
  await expect(page.getByText('MODE DEMO / SIMULASI (TEST-ONLY)')).toBeVisible();
  await expect(page.getByText('28.750 tCO2e')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Traceability' })).toBeVisible();
  await page.getByRole('button', { name: 'Traceability' }).click();
  await expect(page.getByText('UNCLASSIFIED_PROCESS_GAP: 260 kg')).toBeVisible();
  await page.getByRole('button', { name: 'Keuangan' }).click();
  await expect(page.getByText('Rp 450.000')).toBeVisible();
});
