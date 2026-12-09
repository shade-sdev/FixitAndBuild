import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

async function expectAxeClean(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

test('public deep links reach Angular instead of a deployment 404', async ({ page }) => {
  for (const path of ['/', '/category/diy-repairs']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('app-root')).toBeVisible();
    if (path === '/category/diy-repairs')
      await expect(page.getByRole('heading', { name: 'DIY Repairs', exact: true })).toBeVisible();
  }
});

test('the admin route redirects unauthenticated visitors to sign in', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to Studio' })).toBeVisible();
});

test('analytics remain unloaded until the visitor chooses', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Reject all' })).toBeVisible();
  await expect(page.locator('script[src^="/_vercel/"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reject all' }).click();
  await expect(page.getByRole('button', { name: 'Reject all' })).toHaveCount(0);
  await expect(page.locator('script[src^="/_vercel/"]')).toHaveCount(0);
});

test('public page passes automated WCAG checks', async ({ page }) => {
  await page.goto('/');
  await expectAxeClean(page);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expectAxeClean(page);
});

test('category page passes automated WCAG checks', async ({ page }) => {
  await page.goto('/category/diy-repairs');
  await expect(page.getByRole('heading', { name: 'DIY Repairs', exact: true })).toBeVisible();
  await expectAxeClean(page);
});

test('admin sign-in passes automated WCAG checks', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Sign in to Studio' })).toBeVisible();
  await expectAxeClean(page);
});
