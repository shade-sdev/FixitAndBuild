# Production launch checklist

The application code and CI checks are in place. These steps require access to the Vercel project,
domain DNS, and Google Search Console.

## Vercel and domain

- Connect the GitHub repository to Vercel and use Node.js 22 with pnpm 10.11.1. Keep the Angular
  framework preset and its generated output settings; do not override the output directory.
- Add these Production environment variables under **Project → Settings → Environment Variables**:
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, and
  `SITE_URL=https://fixitandbuild.ykshdesign.com`. Add `CRON_SECRET` to authorize the scheduled social
  queue job. Never expose the Supabase service-role key to the browser.
- Confirm `fixitandbuild.ykshdesign.com` is attached under **Project → Settings → Domains**, and that
  Vercel reports its DNS and TLS configuration as valid.
- Deploy the latest `master` commit. Check the home page, `/admin`, `/category/diy-repairs`,
  `/robots.txt`, and `/sitemap.xml`; confirm the latter two return valid text/XML and that the sitemap
  lists the canonical custom domain.

## Search Console

1. Add a **Domain** property for `fixitandbuild.ykshdesign.com` in Google Search Console.
2. Publish the TXT verification record Google gives you in the DNS zone that manages the domain. Do not
   remove or replace the Vercel A/CNAME records.
3. After verification, submit `https://fixitandbuild.ykshdesign.com/sitemap.xml` in the property’s
   **Sitemaps** page and review indexing and Core Web Vitals reports as data arrives.

## Analytics and CI

- In the Vercel project, enable **Web Analytics** and **Speed Insights**. The public app injects their
  scripts only after a visitor grants analytics consent; visits without consent are not recorded.
- Require the **CI** status check before merging to `master` in GitHub branch protection. CI runs
  `pnpm build`, API typecheck, unit tests, Playwright route/consent smoke tests, and axe accessibility
  checks.
- Core Web Vitals reports need production traffic after Speed Insights is enabled. Investigate any
  field-data regressions against the bundle budgets and the actual Supabase image/CDN configuration.
