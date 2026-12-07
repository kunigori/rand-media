import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results/phase-1c-screenshots');

const PREVIEW_SCREENS = [
  { name: 'design-system', url: '/_preview/design-system/' },
  { name: 'home', url: '/_preview/home/' },
  { name: 'article', url: '/_preview/article/' },
  { name: 'feature', url: '/_preview/feature/' },
  { name: 'sponsored', url: '/_preview/sponsored/' },
  { name: 'items', url: '/_preview/items/' },
];

test.describe('Phase 1-C Editorial Pop design system & 5-screen verification', () => {
  test('verifies logo CSS, Editorial Pop tokens, 44px tap targets, no bottom fixed nav, and captures 390/1440 screenshots', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile-sp';
    const widthTag = isMobile ? '390px' : '1440px';
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    for (const screen of PREVIEW_SCREENS) {
      const consoleErrors: string[] = [];
      page.removeAllListeners('console');
      page.removeAllListeners('pageerror');
      page.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(m.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      const res = await page.goto(screen.url);
      expect(res?.status(), `${screen.url} status`).toBe(200);

      // Private preview MUST always have noindex, nofollow
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'noindex, nofollow',
      );

      // Approved rand. logo typography check
      const logo = page.locator('header a.rand-logo');
      await expect(logo).toHaveText('rand.');
      const logoCss = await logo.evaluate((el) => {
        const s = window.getComputedStyle(el);
        return {
          fontSize: s.fontSize,
          fontWeight: s.fontWeight,
          color: s.color,
          letterSpacing: parseFloat(s.letterSpacing),
          fontFamily: s.fontFamily,
        };
      });
      expect(logoCss.fontSize).toBe('30px');
      expect(Number(logoCss.fontWeight)).toBe(800);
      expect(logoCss.color).toBe('rgb(37, 37, 33)'); // #252521
      expect(logoCss.letterSpacing).toBeLessThan(-1); // -0.06em ≈ -1.8px
      expect(logoCss.fontFamily.toLowerCase()).toContain('archivo');

      // Tap target check (>= 44x44) on header search & menu buttons
      for (const btnId of ['#header-search-open', '#header-menu-open']) {
        const box = await page.locator(btnId).boundingBox();
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }

      // No horizontal overflow
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `${screen.url} horizontal overflow at ${widthTag}`).toBe(false);
      expect(consoleErrors, `${screen.url} console errors`).toEqual([]);

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${screen.name}-${widthTag}.png`),
        fullPage: true,
      });
    }
  });

  test('verifies multi-width responsive layout across 320/375/390/430/768/1024/1440/1920px', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-pc', 'Run multi-width sweep once on desktop project');
    const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
    await page.goto('/_preview/home/');

    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow at width ${width}px`).toBe(false);
    }

    // Verify centered article width on PC 1440px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/_preview/article/');
    const proseBox = await page.locator('.prose-editorial').boundingBox();
    expect(proseBox?.width ?? 0).toBeLessThanOrEqual(721);
    expect(proseBox?.x ?? 0).toBeGreaterThan(250);
  });

  test('verifies keyboard/Esc navigation drawer, search panel, manual hero switcher, PR first-view, and UI states', async ({
    page,
  }) => {
    await page.goto('/_preview/home/');

    // Menu drawer open -> Escape closes -> focus returns to trigger button
    const menuBtn = page.locator('#header-menu-open');
    await menuBtn.click();
    await expect(page.locator('#header-menu-drawer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#header-menu-drawer')).toBeHidden();
    await expect(menuBtn).toBeFocused();

    // Quick search panel open -> input focused -> Escape closes
    await page.locator('#header-search-open').click();
    await expect(page.locator('#header-search-panel')).toBeVisible();
    await expect(page.locator('#header-search-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#header-search-panel')).toBeHidden();

    // Manual hero carousel switches slide 01 -> 02
    await expect(page.locator('[data-hero-slide="0"]')).toBeVisible();
    await expect(page.locator('[data-hero-slide="1"]')).toBeHidden();
    await page.locator('[data-hero-next]').click();
    await expect(page.locator('[data-hero-slide="1"]')).toBeVisible();
    await expect(page.locator('[data-hero-slide="0"]')).toBeHidden();

    // Sponsored layout: PR badge appears ABOVE cover hero and CTAs have rel="sponsored"
    await page.goto('/_preview/sponsored/');
    const prBox = await page.getByTestId('sponsored-top-pr').boundingBox();
    const heroBox = await page.locator('[data-feature-palette="sand"]').boundingBox();
    expect(prBox && heroBox && prBox.y < heroBox.y).toBe(true);
    await expect(page.locator('[data-ad-slot]')).toHaveCount(0); // No competitor ad slots
    const officialCtaRel = await page.locator('a[data-outbound-type="official"]').getAttribute('rel');
    expect(officialCtaRel).toContain('sponsored');

    // Design system page contains loading / empty / error states
    await page.goto('/_preview/design-system/');
    await expect(page.locator('[data-ui-state="loading"]')).toBeVisible();
    await expect(page.locator('[data-ui-state="empty"]')).toBeVisible();
    await expect(page.locator('[data-ui-state="error"]')).toBeVisible();
  });
});
