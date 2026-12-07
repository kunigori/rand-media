import { expect, test, type APIRequestContext } from '@playwright/test';

async function hasFixtureContent(request: APIRequestContext): Promise<boolean> {
  const res = await request.get('/search-index.json');
  if (res.status() !== 200) return false;
  const json = (await res.json()) as { items?: Array<{ itemId?: string }> };
  return Boolean(json.items?.some((i) => i.itemId?.startsWith('fixture-')));
}

test.describe('Phase 1-E Ads, Server Islands, GA4 Analytics & Policy Pages E2E', () => {
  test('serves /advertising/, /about/, /editorial-policy/, /privacy/, /contact/ cleanly with 200 and no overflow', async ({
    page,
  }) => {
    const routes = ['/advertising/', '/about/', '/editorial-policy/', '/privacy/', '/contact/'];
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    for (const route of routes) {
      const res = await page.goto(route);
      expect(res?.status(), `Expected 200 on ${route}`).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Overflow on ${route}`).toBe(false);
    }

    // /advertising/ must label provisional prices honestly and avoid fake PV claims
    await page.goto('/advertising/');
    await expect(page.locator('main')).toContainText('仮価格');
    await expect(page.locator('main')).toContainText('公開準備中（実測値なし）');
    await expect(page.locator('main')).toContainText('業界認証指標');
    await expect(page.locator('main')).toContainText('CV');

    // /privacy/ opt-out toggle persists in localStorage
    await page.goto('/privacy/');
    await page.locator('[data-consent-btn="denied"]').click();
    await expect(page.locator('[data-consent-status]')).toContainText('計測停止中');
    await page.reload();
    await expect(page.locator('[data-consent-status]')).toContainText('計測停止中');
    await page.locator('[data-consent-btn="granted"]').click();
    await expect(page.locator('[data-consent-status]')).toContainText('計測許可');

    expect(consoleErrors).toEqual([]);
  });

  test('never bakes active ads into static HTML and dynamically enforces Server Island period/competitor/fallback gating with low CLS', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    // Static HTML of / must NOT bake an active ad (only Server Island fallback skeleton)
    const rawHomeHtml = await (await request.get('/')).text();
    expect(rawHomeHtml).toContain('data-ad-state="fallback"');
    expect(rawHomeHtml).not.toContain('data-ad-state="active"');

    // Verify Server Island boundary, competitor exclusion, and CLS on /_preview/ad-slots/
    await page.addInitScript(() => {
      (window as unknown as { __cls?: number }).__cls = 0;
      if (typeof PerformanceObserver !== 'undefined') {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const ls = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
            if (!ls.hadRecentInput && typeof ls.value === 'number') {
              (window as unknown as { __cls: number }).__cls += ls.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      }
    });

    await page.goto('/_preview/ad-slots/');

    // 1. Active window renders real ad with PR label and rel="sponsored"
    const activeSlot = page.locator('[data-testid="ad-case-active"] [data-ad-slot="top_primary"]');
    await expect(activeSlot).toHaveAttribute('data-ad-state', 'active', { timeout: 10_000 });
    await expect(activeSlot).toContainText('広告 / PR・提供：架空工房A');
    await expect(activeSlot.locator('a[data-ad-link]')).toHaveAttribute('rel', /sponsored/);

    // 2. Before start -> house fallback
    await expect(
      page.locator('[data-testid="ad-case-before-start"] [data-ad-slot="top_primary"]'),
    ).toHaveAttribute('data-ad-state', 'house', { timeout: 10_000 });

    // 3. At end boundary -> house fallback (half-open [start, end))
    await expect(
      page.locator('[data-testid="ad-case-at-end"] [data-ad-slot="top_primary"]'),
    ).toHaveAttribute('data-ad-state', 'house', { timeout: 10_000 });

    // 4. Competitor sponsor excluded -> house fallback
    await expect(
      page.locator('[data-testid="ad-case-competitor-excluded"] [data-ad-slot="top_primary"]'),
    ).toHaveAttribute('data-ad-state', 'house', { timeout: 10_000 });

    // 5. Empty slot (article_mid) -> house fallback
    await expect(
      page.locator('[data-testid="ad-case-empty-slot"] [data-ad-slot="article_mid"]'),
    ).toHaveAttribute('data-ad-state', 'house', { timeout: 10_000 });

    // CLS must stay strictly below Core Web Vitals 0.1 threshold
    const cls = await page.evaluate(() => (window as unknown as { __cls?: number }).__cls ?? 0);
    expect(cls).toBeLessThanOrEqual(0.05);
  });

  test('tracks view_ad (50%/1s), click_ad, view_item, filter_item (no PII/raw query), view_sponsored, and click_outbound with ZERO GA4 network requests in preview', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    const gaRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('googletagmanager.com') || url.includes('google-analytics.com')) {
        gaRequests.push(url);
      }
    });

    // 1. view_ad (50% for >= 1s) & click_ad on /_preview/ad-slots/
    await page.goto('/_preview/ad-slots/');
    const activeSlot = page.locator('[data-testid="ad-case-active"] [data-ad-slot="top_primary"]');
    await expect(activeSlot).toHaveAttribute('data-ad-state', 'active', { timeout: 10_000 });
    await activeSlot.scrollIntoViewIfNeeded();

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const log = (window as unknown as { __randAnalyticsLog?: Array<{ name: string }> })
              .__randAnalyticsLog ?? [];
            return log.filter((e) => e.name === 'view_ad').length;
          }),
        { timeout: 5_000 },
      )
      .toBe(1);

    // Click ad link (prevent actual navigation to example.invalid)
    await activeSlot.locator('a[data-ad-link]').evaluate((el) => {
      el.addEventListener('click', (ev) => ev.preventDefault(), { once: true });
    });
    await activeSlot.locator('a[data-ad-link]').click();

    const adEvents = await page.evaluate(
      () =>
        (window as unknown as {
          __randAnalyticsLog?: Array<{
            name: string;
            params: Record<string, unknown>;
            sentToGa4: boolean;
            blockedReason?: string;
          }>;
        }).__randAnalyticsLog ?? [],
    );
    const clickAd = adEvents.find((e) => e.name === 'click_ad');
    expect(clickAd).toBeTruthy();
    expect(clickAd?.sentToGa4).toBe(false);
    expect(clickAd?.blockedReason).toBe('non_production_env');
    expect(clickAd?.params.viewed_before_click).toBe(true);

    // 2. view_item + deduplication across year switch
    await page.goto('/item/fixture-kobo-a/classic/');
    await page.getByRole('button', { name: '2027年度モデル' }).click();
    await page.getByRole('button', { name: '2028年度モデル' }).click();

    const itemYears = await page.evaluate(() => {
      const log = (window as unknown as {
        __randAnalyticsLog?: Array<{ name: string; params: Record<string, unknown> }>;
      }).__randAnalyticsLog ?? [];
      return log
        .filter((e) => e.name === 'view_item')
        .map((e) => e.params.admission_year);
    });
    expect(itemYears).toEqual([2028, 2027]);

    // 3. filter_item sends ONLY filter key names, NEVER raw user keyword text
    await page.goto('/search/');
    await expect(page.locator('[data-search-results] article')).toHaveCount(3);
    await page.locator('#f-color').selectOption('brown');
    await page.locator('#f-q').fill('秘密の検索テキスト123');
    const filterLog = await page.evaluate(() => {
      const log = (window as unknown as {
        __randAnalyticsLog?: Array<{ name: string; params: Record<string, unknown> }>;
      }).__randAnalyticsLog ?? [];
      return log.filter((e) => e.name === 'filter_item');
    });
    expect(filterLog.length).toBeGreaterThanOrEqual(2);
    const lastFilter = filterLog[filterLog.length - 1];
    expect(lastFilter?.params.filter_keys).toBe('color,keyword');
    expect(JSON.stringify(filterLog)).not.toContain('秘密の検索テキスト123');

    // 4. view_sponsored & click_outbound on sponsored feature
    await page.goto('/feature/fixture-pr-kobo-a/');
    const sponsorCta = page.locator('a[data-outbound-type="official"]').first();
    await sponsorCta.evaluate((el) => {
      el.addEventListener('click', (ev) => ev.preventDefault(), { once: true });
    });
    await sponsorCta.click();

    const prLog = await page.evaluate(() => {
      const log = (window as unknown as {
        __randAnalyticsLog?: Array<{ name: string; params: Record<string, unknown> }>;
      }).__randAnalyticsLog ?? [];
      return log;
    });
    expect(prLog.some((e) => e.name === 'view_sponsored' && e.params.campaign_id === 'fixture-camp-active')).toBe(true);
    expect(
      prLog.some(
        (e) =>
          e.name === 'click_outbound' &&
          e.params.outbound_type === 'official' &&
          e.params.campaign_id === 'fixture-camp-active',
      ),
    ).toBe(true);

    // ZERO GA4 network requests in preview!
    expect(gaRequests).toEqual([]);
  });
});
