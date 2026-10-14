import { test, expect } from '@playwright/test';

/** #cceabc brand primary as computed rgb */
const BRAND_PRIMARY = 'rgb(204, 234, 188)';
/** ink label on light primary (#152028) */
const BTN_FG = 'rgb(21, 32, 40)';
/** --surface / white chrome */
const SURFACE = 'rgb(255, 255, 255)';
/** --line hairline #dde2e6 */
const LINE = 'rgb(221, 226, 230)';

test.describe('eSchool theme specificity vs utilities', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/theme-specificity.html');
    await expect(page.getByTestId('primary-btn')).toBeVisible();
  });

  test('themed primary button wins over .btn-primary', async ({ page }) => {
    const btn = page.getByTestId('primary-btn');
    await expect(btn).toHaveCSS('background-color', BRAND_PRIMARY);
    await expect(btn).toHaveCSS('color', BTN_FG);
  });

  test('sidebar chrome wins over .bg-white / .border-end', async ({ page }) => {
    const sidebar = page.getByTestId('sidebar');
    await expect(sidebar).toHaveCSS('background-color', SURFACE);
    // Theme uses 1px --line, not the competing 4px magenta utility
    await expect(sidebar).toHaveCSS('border-inline-end-width', '1px');
    await expect(sidebar).toHaveCSS('border-inline-end-color', LINE);
  });

  test('topbar chrome wins over .border-bottom / .bg-white', async ({
    page,
  }) => {
    const topbar = page.getByTestId('topbar');
    await expect(topbar).toHaveCSS('background-color', SURFACE);
    await expect(topbar).toHaveCSS('border-bottom-width', '1px');
    await expect(topbar).toHaveCSS('border-bottom-color', LINE);
  });
});
