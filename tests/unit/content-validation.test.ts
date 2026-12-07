import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateContentDirectory } from '../../src/lib/validator';

const FIXTURES_CONTENT_DIR = path.resolve(process.cwd(), 'tests/fixtures/content');
const PROD_CONTENT_DIR = path.resolve(process.cwd(), 'src/content');
const FIXED_NOW = new Date('2026-12-07T12:00:00+09:00');

function copyFixtureWorkspace(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rand-validate-'));
  fs.cpSync(FIXTURES_CONTENT_DIR, tmp, { recursive: true });
  return tmp;
}

describe('content & MDX AST validation gates', () => {
  it('passes cleanly on production src/content baseline (no fixtures)', () => {
    const res = validateContentDirectory({
      contentDir: PROD_CONTENT_DIR,
      now: FIXED_NOW,
      strictNoFixtures: true,
    });
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('passes cleanly on valid isolated test fixtures', () => {
    const res = validateContentDirectory({
      contentDir: FIXTURES_CONTENT_DIR,
      now: FIXED_NOW,
      strictNoFixtures: false,
    });
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.stats.brands).toBe(2);
    expect(res.stats.items).toBe(3);
    expect(res.stats.events).toBe(3);
    expect(res.stats.articles).toBe(3);
  });

  it('fails intentionally when PR article misses sponsor_brand_id or mismatches campaign', () => {
    const dir = copyFixtureWorkspace();
    try {
      const prPath = path.join(dir, 'articles', 'fixture-pr-kobo-a.mdx');
      const broken = fs
        .readFileSync(prPath, 'utf8')
        .replace('sponsor_brand_id: fixture-kobo-a', 'sponsor_brand_id: null');
      fs.writeFileSync(prPath, broken, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.code === 'PR_SPONSOR_MISSING')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails intentionally when active ad placement references asset lacking "ad" scope', () => {
    const dir = copyFixtureWorkspace();
    try {
      const adPath = path.join(dir, 'ad_placements', 'fixture-ad-active.yaml');
      const broken = fs
        .readFileSync(adPath, 'utf8')
        .replace('creative_asset_id: fixture-asset-approved-ad', 'creative_asset_id: fixture-asset-approved-web');
      fs.writeFileSync(adPath, broken, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.code === 'MEDIA_SCOPE_MISMATCH')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails intentionally on broken ID references (brand / item / media)', () => {
    const dir = copyFixtureWorkspace();
    try {
      const guidePath = path.join(dir, 'articles', 'fixture-guide-choosing.mdx');
      const broken = fs
        .readFileSync(guidePath, 'utf8')
        .replace('itemId="fixture-kobo-a-classic"', 'itemId="non-existent-item-999"');
      fs.writeFileSync(guidePath, broken, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.code === 'MDX_BROKEN_ITEM_REF')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails intentionally on MDX raw <img>, raw HTML/script, unapproved JSX, and dynamic assetId expressions', () => {
    const dir = copyFixtureWorkspace();
    try {
      const guidePath = path.join(dir, 'articles', 'fixture-guide-choosing.mdx');
      const orig = fs.readFileSync(guidePath, 'utf8');
      const injected = `${orig}\n\n<img src="https://evil.example/a.jpg" />\n\n<CustomWidget foo="bar" />\n\n<Photo assetId={dynamicVar} />\n`;
      fs.writeFileSync(guidePath, injected, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      const codes = new Set(res.errors.map((e) => e.code));
      expect(codes.has('MDX_UNALLOWED_COMPONENT')).toBe(true);
      expect(codes.has('MDX_NON_LITERAL_PROP')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails intentionally on duplicate admission_year in item versions', () => {
    const dir = copyFixtureWorkspace();
    try {
      const itemPath = path.join(dir, 'items', 'fixture-kobo-a-classic.yaml');
      const broken = fs
        .readFileSync(itemPath, 'utf8')
        .replace('admission_year: 2027', 'admission_year: 2028');
      fs.writeFileSync(itemPath, broken, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.code === 'DUPLICATE_YEAR')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails intentionally when draft article leaks into homepage.yaml or fixture ID leaks into production content', () => {
    const dir = copyFixtureWorkspace();
    try {
      const hpPath = path.join(dir, 'editorial', 'homepage.yaml');
      const broken = fs
        .readFileSync(hpPath, 'utf8')
        .replace('fixture-guide-choosing', 'fixture-draft-unreleased');
      fs.writeFileSync(hpPath, broken, 'utf8');

      const res = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: false });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.code === 'DRAFT_LEAK_HOMEPAGE')).toBe(true);

      // Strict production mode rejects fixture-* IDs
      const prodRes = validateContentDirectory({ contentDir: dir, now: FIXED_NOW, strictNoFixtures: true });
      expect(prodRes.ok).toBe(false);
      expect(prodRes.errors.some((e) => e.code === 'FIXTURE_CONTAMINATION')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('treats newly published expired media as ERROR, but already-published baseline expiration as WARNING (non-blocking)', () => {
    const dir = copyFixtureWorkspace();
    try {
      const guidePath = path.join(dir, 'articles', 'fixture-guide-choosing.mdx');
      const withExpired = fs
        .readFileSync(guidePath, 'utf8')
        .replace('eyecatch_asset_id: fixture-asset-approved-web', 'eyecatch_asset_id: fixture-asset-expired');
      fs.writeFileSync(guidePath, withExpired, 'utf8');

      // New/changed content referencing expired media -> hard ERROR
      const newPublishRes = validateContentDirectory({
        contentDir: dir,
        now: FIXED_NOW,
        strictNoFixtures: false,
      });
      expect(newPublishRes.ok).toBe(false);
      expect(newPublishRes.errors.some((e) => e.code === 'MEDIA_EXPIRED')).toBe(true);

      // Already-published baseline content -> WARNING only (safe fallback at delivery gate)
      const existingRes = validateContentDirectory({
        contentDir: dir,
        now: FIXED_NOW,
        strictNoFixtures: false,
        knownPublishedBaselineKeys: new Set(['article:fixture-guide-choosing']),
      });
      expect(existingRes.ok).toBe(true);
      expect(existingRes.warnings.some((w) => w.code === 'MEDIA_EXPIRED_EXISTING_PUBLISHED')).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
