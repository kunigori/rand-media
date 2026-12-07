import { expect, test } from '@playwright/test';

test.describe('Phase 1-A minimal site & Workers runtime smoke tests', () => {
  test('renders static top page with rand. logo, Editorial Pop palette, noindex in non-prod, and dynamic Server Island', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);

    // Approved rand. logo presence & typography
    const logo = page.locator('header').getByRole('link', { name: 'rand. トップページ' });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveText('rand.');

    const logoStyle = await logo.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        color: style.color,
      };
    });
    expect(logoStyle.fontSize).toBe('30px');
    expect(Number(logoStyle.fontWeight)).toBeGreaterThanOrEqual(700);
    expect(logoStyle.color).toBe('rgb(37, 37, 33)'); // #252521

    // Editorial Pop butter yellow (#F5DA79 -> rgb(245, 218, 121)) hero band
    const heroBg = await page.locator('main section').first().evaluate((el) => {
      return window.getComputedStyle(el).backgroundColor;
    });
    expect(heroBg).toBe('rgb(245, 218, 121)');

    // Non-production builds must include noindex meta
    const robotsMeta = page.locator('meta[name="robots"]');
    await expect(robotsMeta).toHaveAttribute('content', 'noindex, nofollow');

    // Dynamic Server Island executes on Cloudflare Workers runtime and replaces fallback
    const dynamicProbe = page.getByTestId('dynamic-probe');
    await expect(dynamicProbe).toBeVisible({ timeout: 10_000 });
    await expect(dynamicProbe).toContainText('Workers Server Island 稼働確認');

    // No unintended horizontal overflow
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });

  test('serves dynamic /api/health/ endpoint via Cloudflare Workers with no-store and noindex', async ({
    request,
  }) => {
    const res = await request.get('/api/health/');
    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toContain('no-store');
    expect(res.headers()['x-robots-tag']).toBe('noindex, nofollow');

    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.service).toBe('rand-media');
    expect(json.runtime).toBe('cloudflare-workers');
    expect(json.analyticsEnabled).toBe(false);
  });

  test('disables direct review submission API (/api/reviews/) with 405 in Phase 1 and fails closed on gated /media/', async ({
    request,
  }) => {
    const reviewPost = await request.post('/api/reviews/', { data: { pros: 'test' } });
    expect(reviewPost.status()).toBe(405);
    expect(reviewPost.headers()['cache-control']).toContain('no-store');

    const mediaRes = await request.get('/media/unknown-asset/768-webp/');
    expect(mediaRes.status()).toBe(404);
    expect(mediaRes.headers()['cache-control']).toContain('no-store');
  });

  test('returns 404 page for unknown route', async ({ page }) => {
    const res = await page.goto('/non-existent-route-phase-1a/');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toContainText('お探しのページが見つかりません');
  });

  test('disallows crawlers in robots.txt on non-production build', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Disallow: /');
  });
});
