import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env['CI'];
const baseURL = 'http://127.0.0.1:4300';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: ci ? 2 : 1,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? 'github' : 'list',
  use: {
    baseURL,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm exec tsx scripts/e2e-supabase.mts',
      url: 'http://127.0.0.1:55432/health',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'pnpm exec ng serve --host 127.0.0.1 --port 4300',
      url: `${baseURL}/favicon.ico`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        SITE_URL: 'https://fixitandbuild.ykshdesign.com',
        SUPABASE_URL: 'http://127.0.0.1:55432',
        SUPABASE_SERVICE_ROLE_KEY: 'playwright-test-placeholder',
      },
    },
  ],
});
