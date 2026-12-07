import { expect, test, type APIRequestContext } from '@playwright/test';

async function hasFixtureContent(request: APIRequestContext): Promise<boolean> {
  const res = await request.get('/search-index.json');
  if (res.status() !== 200) return false;
  const json = (await res.json()) as { items?: Array<{ itemId?: string }> };
  return Boolean(json.items?.some((i) => i.itemId?.startsWith('fixture-')));
}

test.describe('Phase 1-D Media Features E2E', () => {
  test('serves all P0 index & utility routes with 200 and enforces noindex, follow on /search/', async ({
    page,
    request,
  }) => {
    const coreRoutes = [
      '/',
      '/feature/',
      '/guide/',
      '/news/',
      '/brand/',
      '/item/',
      '/event/',
      '/voice/',
      '/year/2028/',
      '/search/',
    ];

    for (const route of coreRoutes) {
      const res = await page.goto(route);
      expect(res?.status(), `Expected 200 on ${route}`).toBe(200);
      await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
      await expect(page.locator('meta[property="og:url"]')).toHaveCount(1);
    }

    // /search/ must always emit noindex, follow
    await page.goto('/search/');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');

    // /search-index.json must return valid JSON
    const idxRes = await request.get('/search-index.json');
    expect(idxRes.status()).toBe(200);
    const idxJson = (await idxRes.json()) as { currentAdmissionYear: number; items: unknown[] };
    expect(idxJson.currentAdmissionYear).toBe(2028);
    expect(Array.isArray(idxJson.items)).toBe(true);
  });

  test('verifies fixture-backed P0 detail routes, draft exclusion, and 301 redirects', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    const fixtureRoutes = [
      '/feature/fixture-pr-kobo-a/',
      '/guide/fixture-guide-choosing/',
      '/brand/fixture-kobo-a/',
      '/brand/fixture-maker-b/',
      '/item/fixture-kobo-a/classic/',
      '/item/fixture-kobo-a/air/',
      '/item/fixture-maker-b/light/',
      '/color/brown/',
      '/event/tokyo/',
      '/event/detail/fixture-event-future/',
      '/event/detail/fixture-event-ended/',
      '/year/2027/',
      '/year/2028/',
    ];

    for (const route of fixtureRoutes) {
      const res = await page.goto(route);
      expect(res?.status(), `Expected 200 on ${route}`).toBe(200);
    }

    // Draft article must NOT be published
    const draftRes = await request.get('/news/fixture-draft-unreleased/');
    expect(draftRes.status()).toBe(404);

    // 301 redirect from editorial/redirects.yaml
    const redirectRes = await request.get('/old-fixture-guide/', { maxRedirects: 0 });
    expect(redirectRes.status()).toBe(301);
    expect(redirectRes.headers()['location']).toContain('/guide/fixture-guide-choosing/');
  });

  test('keeps permanent canonical URL while switching ?year= and color variants on product detail', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/item/fixture-kobo-a/classic/');

    // Permanent canonical URL without ?year=
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toMatch(/\/item\/fixture-kobo-a\/classic\/$/);

    // Default 2028 model specs
    await expect(page.locator('[data-product-price]')).toHaveText('¥69,000（税込）');
    await expect(page.locator('[data-spec-year]')).toHaveText('2028年度入学モデル');

    // Product + BreadcrumbList JSON-LD present without fake AggregateRating
    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    const parsedLd = ldScripts.map((s) => JSON.parse(s) as Record<string, unknown>);
    const productLd = parsedLd.find((d) => d['@type'] === 'Product');
    expect(productLd).toBeTruthy();
    expect(productLd?.aggregateRating).toBeUndefined();
    expect(parsedLd.some((d) => d['@type'] === 'BreadcrumbList')).toBe(true);

    // Switch to 2027 model
    await page.getByRole('button', { name: '2027年度モデル' }).click();
    await expect(page.locator('[data-product-price]')).toHaveText('¥66,000（税込）');
    await expect(page.locator('[data-spec-weight]')).toHaveText('約1,320g');
    await expect(page.locator('[data-spec-year]')).toHaveText('2027年度入学モデル');
    expect(page.url()).toContain('year=2027');

    // Switch back to 2028 and test color variant overrides (including undisclosed price/weight)
    await page.getByRole('button', { name: '2028年度モデル' }).click();
    await page.getByRole('button', { name: '限定ブラック' }).click();
    await expect(page.locator('[data-product-price]')).toHaveText('¥74,000（税込）');
    await expect(page.locator('[data-spec-weight]')).toHaveText('約1,310g');

    await page.getByRole('button', { name: '先行予定グリーン' }).click();
    await expect(page.locator('[data-product-price]')).toHaveText('価格：未公表');
    await expect(page.locator('[data-spec-weight]')).toHaveText('未公表');

    expect(consoleErrors).toEqual([]);
  });

  test('filters items on /search/, excludes undisclosed null specs, persists URL query, and handles 0-result reset', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/search/');
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：3件');

    // Weight filter (<1300g) must exclude fixture-kobo-a-air (weight_gram: null)
    await page.locator('#f-weight').selectOption('under-1300');
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：2件');
    await expect(page.locator('[data-search-results] [data-item-id="fixture-kobo-a-air"]')).toHaveCount(0);
    expect(page.url()).toContain('weight=under-1300');

    // Combine with brown color filter -> only classic remains
    await page.locator('#f-color').selectOption('brown');
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：1件');
    await expect(page.locator('[data-search-results] [data-item-id="fixture-kobo-a-classic"]')).toHaveCount(1);
    expect(page.url()).toContain('color=brown');

    // Reload preserves URL query state
    await page.reload();
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：1件');

    // 0-result UI & recovery reset
    await page.locator('#f-q').fill('絶対に一致しないキーワード999');
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：0件');
    await expect(page.locator('#rand-search-empty')).toBeVisible();

    await page.locator('#rand-search-empty-reset').click();
    await expect(page.locator('[data-search-count]')).toHaveText('該当件数：3件');
    await expect(page.locator('#rand-search-empty')).toBeHidden();
    expect(page.url()).not.toContain('color=');

    expect(consoleErrors).toEqual([]);
  });

  test('renders exhibition lifecycle states in static HTML and date-only Event JSON-LD without fabricated times', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    await page.goto('/event/');
    // Core info exists immediately in static HTML
    await expect(page.locator('body')).toContainText('架空工房A 2028年度 東京展示会');
    await expect(page.locator('body')).toContainText('終了');

    await page.goto('/event/detail/fixture-event-future/');
    await expect(page.locator('body')).toContainText('未公表');

    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    const eventLd = ldScripts
      .map((s) => JSON.parse(s) as Record<string, unknown>)
      .find((d) => d['@type'] === 'Event');
    expect(eventLd).toBeTruthy();
    expect(eventLd?.startDate).toBe('2027-03-20');
    expect(eventLd?.endDate).toBe('2027-03-21');
  });

  test('renders PR disclosure, rel="sponsored", Article JSON-LD, and fixed-year ItemCard in sponsored feature', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    await page.goto('/feature/fixture-pr-kobo-a/');
    await expect(page.locator('main')).toContainText('PR');
    await expect(page.locator('main')).toContainText('クラシックモデル（架空）');
    await expect(page.locator('main')).toContainText('2028年度');
    await expect(page.locator('a[rel~="sponsored"]').first()).toBeVisible();

    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    const parsedLd = ldScripts.map((s) => JSON.parse(s) as Record<string, unknown>);
    expect(parsedLd.some((d) => d['@type'] === 'Article')).toBe(true);
    expect(parsedLd.some((d) => d['@type'] === 'BreadcrumbList')).toBe(true);
  });

  test('keeps SP (390px) and PC (1440px) free of horizontal overflow on key Phase 1-D routes', async ({
    page,
    request,
  }) => {
    test.skip(!(await hasFixtureContent(request)), 'Fixture content not loaded in this build');

    const routes = ['/item/fixture-kobo-a/classic/', '/search/', '/event/', '/feature/fixture-pr-kobo-a/'];
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of routes) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow, `Overflow on ${route} at ${width}px`).toBe(false);
      }
    }
  });
});
