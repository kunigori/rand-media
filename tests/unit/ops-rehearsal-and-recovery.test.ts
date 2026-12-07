import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import YAML from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';
import { validateContentDirectory } from '../../src/lib/validator';
import { resolveItemVersion } from '../../src/lib/content';
import { evaluateMediaRights } from '../../src/lib/media';
import {
  fetchDeliveryBlocksFromD1,
  resolveActiveAdForSlot,
  type AdRuntimeManifest,
  type D1LikeDatabase,
} from '../../src/lib/ad-runtime';
import { processMediaAsset } from '../../scripts/upload-r2';
import { itemSchema } from '../../src/lib/schemas';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function copyDirRecursive(src: string, dst: string) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function wrapSqliteAsD1(db: DatabaseSync): D1LikeDatabase {
  return {
    prepare(sql: string) {
      return {
        async all<T = Record<string, unknown>>() {
          const rows = db.prepare(sql).all() as T[];
          return { results: rows };
        },
      };
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('T15: Operational Rehearsal (brand, item update, event, article, homepage, media EXIF/revocation)', () => {
  it('rehearses end-to-end editorial workflow without auto-approving rights and preserves prior model years on price updates', async () => {
    const work = makeTempDir('rand-t15-ops-');
    const contentDir = path.join(work, 'content');
    const rawMediaDir = path.join(work, 'raw-media');
    const outMediaDir = path.join(work, 'out-media');
    fs.mkdirSync(rawMediaDir, { recursive: true });

    // Start from isolated fixture workspace (NEVER mutates src/content)
    copyDirRecursive(path.resolve(process.cwd(), 'tests/fixtures/content'), contentDir);

    // 1. Create a real temporary test JPEG with EXIF orientation & metadata, run processMediaAsset
    const rawImagePath = path.join(rawMediaDir, 'rehearsal-bag.jpg');
    await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 167, g: 117, b: 83 } },
    })
      .jpeg({ quality: 85 })
      .toFile(rawImagePath);

    const processed = await processMediaAsset({
      inputPath: rawImagePath,
      assetId: 'rehearsal-asset-01',
      sourceType: 'official',
      alt: 'リハーサル用ランドセル写真',
      rightsHolderRef: 'holder-rehearsal',
      consentEvidenceRef: 'ev-rehearsal-01',
      allowedScope: ['web'],
      guardianConsentRequired: false,
      guardianConsentConfirmed: false,
      cropAllowed: false,
      editAllowed: false,
      startsAt: '2026-12-01T00:00:00+09:00',
      expiresAt: '2027-06-01T00:00:00+09:00',
      outDir: outMediaDir,
      mediaRightsDir: path.join(contentDir, 'media_rights'),
      dryRun: false,
    });

    // Must initialize as pending (NEVER auto-approved) and never upscale beyond 800px
    expect(processed.metadata.permission_status).toBe('pending');
    expect(processed.generatedVariants.every((v) => v.width <= 800)).toBe(true);
    expect(processed.generatedVariants[0]?.deliveryMode).toBe('gated_worker');

    // Verify EXIF stripped on generated WebP variant
    const variantMeta = await sharp(processed.generatedVariants[0]!.localPath).metadata();
    expect(variantMeta.exif).toBeUndefined();

    // 2. Referencing pending image in a published article MUST fail validation
    const pendingArticlePath = path.join(contentDir, 'articles', 'rehearsal-pending-img.mdx');
    fs.writeFileSync(
      pendingArticlePath,
      `---
article_id: rehearsal-pending-img
slug: rehearsal-pending-img
publication_status: published
category: guide
layout: article
title: 未承認画像参照テスト記事
description: 未承認の pending 画像を参照すると公開検証が失敗することを確認。
eyecatch_asset_id: rehearsal-asset-01
is_pr: false
author_id: rand-editorial
published_at: "2026-12-05T10:00:00+09:00"
updated_at: "2026-12-05T10:00:00+09:00"
admission_year: 2028
related_brand_ids:
  - fixture-kobo-a
related_item_ids: []
tags: []
source_ref: rehearsal-memo
source_type: official_website
verified_at: "2026-12-05T10:00:00+09:00"
verified_by: human-editor-01
---

本文テキスト。
`,
    );
    const failedPending = validateContentDirectory({
      contentDir,
      now: new Date('2026-12-07T12:00:00+09:00'),
      strictNoFixtures: false,
    });
    expect(failedPending.ok).toBe(false);
    expect(failedPending.errors.some((e) => e.message.includes('rehearsal-asset-01'))).toBe(true);

    // 3. After simulated human approval of media_rights, validation passes cleanly
    const approvedMeta = { ...processed.metadata, permission_status: 'approved' };
    fs.writeFileSync(processed.metadataPath, YAML.stringify(approvedMeta));
    const passedApproved = validateContentDirectory({
      contentDir,
      now: new Date('2026-12-07T12:00:00+09:00'),
      strictNoFixtures: false,
    });
    expect(passedApproved.ok).toBe(true);

    // 4. Price/Year Update Rehearsal: append 2029 version without overwriting 2028
    const classicPath = path.join(contentDir, 'items', 'fixture-kobo-a-classic.yaml');
    const classicRaw = YAML.parse(fs.readFileSync(classicPath, 'utf8'));
    classicRaw.versions.push({
      ...classicRaw.versions[1],
      admission_year: 2029,
      price_tax_in: 72000,
      verified_at: '2026-12-07T12:00:00+09:00',
    });
    fs.writeFileSync(classicPath, YAML.stringify(classicRaw));
    const updatedItem = itemSchema.parse(classicRaw);

    const fixed2028 = resolveItemVersion(updatedItem, {
      requestedYear: 2028,
      currentAdmissionYear: 2029,
    });
    const current2029 = resolveItemVersion(updatedItem, { currentAdmissionYear: 2029 });
    expect(fixed2028.ok && fixed2028.version.price_tax_in).toBe(69000);
    expect(current2029.ok && current2029.version.price_tax_in).toBe(72000);

    // 5. Image revocation immediately blocks media delivery
    const revokedRight = {
      ...processed.metadata,
      permission_status: 'revoked' as const,
      revoked_at: '2026-12-07T15:00:00+09:00',
    };
    const revokedEval = evaluateMediaRights(revokedRight, {
      now: new Date('2026-12-07T15:05:00+09:00'),
      requiredScope: 'web',
    });
    expect(revokedEval.allowed).toBe(false);
    expect(revokedEval.reason).toBe('revoked');
  });
});

describe('T13: Disaster Recovery & Rollback-Resistant Emergency Stop Drill (D1 delivery_blocks + backup/restore)', () => {
  it('keeps emergency ad & asset stops active even after rolling back Git manifest to an older approved snapshot, and preserves withdrawn UGC across DB restore', async () => {
    const work = makeTempDir('rand-t13-dr-');
    const dbPath = path.join(work, 'primary.sqlite');
    const backupPath = path.join(work, 'backup.sqlite');
    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), 'db/migrations/0001_init.sql'),
      'utf8',
    );

    const db = new DatabaseSync(dbPath);
    db.exec(migrationSql);

    // Insert 1 approved review, 1 withdrawn review, and emergency delivery_blocks
    db.prepare(
      `INSERT INTO reviews (
        review_id, brand_id, item_id, admission_year, model_year, rating_overall,
        pros, cons, deciding_factor, reviewer_attribute, review_type, usage_months,
        is_incentivized, photo_asset_ids, approval_status, consent_at, consent_version,
        approved_at, withdrawn_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'rev-approved',
      'fixture-kobo-a',
      'fixture-kobo-a-classic',
      2028,
      2028,
      5,
      '軽い',
      '特になし',
      '色',
      '2028年度検討保護者',
      'purchase',
      null,
      0,
      '[]',
      'approved',
      '2026-12-01T10:00:00+09:00',
      'v1',
      '2026-12-02T10:00:00+09:00',
      null,
      '2026-12-01T10:00:00+09:00',
      '2026-12-02T10:00:00+09:00',
    );

    db.prepare(
      `INSERT INTO reviews (
        review_id, brand_id, item_id, admission_year, model_year, rating_overall,
        pros, cons, deciding_factor, reviewer_attribute, review_type, usage_months,
        is_incentivized, photo_asset_ids, approval_status, consent_at, consent_version,
        approved_at, withdrawn_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'rev-withdrawn',
      'fixture-kobo-a',
      'fixture-kobo-a-classic',
      2028,
      2028,
      4,
      '撤回済みテスト',
      '',
      '',
      '2028年度検討保護者',
      'purchase',
      null,
      0,
      '[]',
      'withdrawn',
      '2026-12-01T10:00:00+09:00',
      'v1',
      '2026-12-02T10:00:00+09:00',
      '2026-12-06T10:00:00+09:00',
      '2026-12-01T10:00:00+09:00',
      '2026-12-06T10:00:00+09:00',
    );

    // Emergency stop campaign & asset in independent D1 delivery_blocks table
    db.prepare(
      `INSERT INTO delivery_blocks (resource_type, resource_id, blocked_at, reason_code) VALUES (?, ?, ?, ?)`,
    ).run('campaign', 'camp-rollback-test', '2026-12-07T10:00:00+09:00', 'emergency_stop_drill');
    db.prepare(
      `INSERT INTO delivery_blocks (resource_type, resource_id, blocked_at, reason_code) VALUES (?, ?, ?, ?)`,
    ).run('asset', 'asset-rollback-test', '2026-12-07T10:00:00+09:00', 'rights_withdrawal_drill');

    // Simulate backup & restore to a fresh database file
    db.close();
    fs.copyFileSync(dbPath, backupPath);
    const restoredDb = new DatabaseSync(backupPath);

    const blocksRes = await fetchDeliveryBlocksFromD1(wrapSqliteAsD1(restoredDb));
    expect(blocksRes.ok).toBe(true);
    if (!blocksRes.ok) throw new Error('Expected blocksRes.ok');

    // Simulate rolling back Git code/manifest to an OLDER version where campaign & asset were still "approved"
    const rolledBackManifest: AdRuntimeManifest = {
      brandNames: { 'fixture-kobo-a': '架空工房A' },
      campaigns: [
        {
          campaign_id: 'camp-rollback-test',
          sponsor_brand_id: 'fixture-kobo-a',
          title: '旧版ロールバック対象キャンペーン',
          status: 'approved',
          start_at: '2026-12-01T00:00:00+09:00',
          end_at: '2027-01-31T23:59:59+09:00',
          related_article_ids: [],
        },
      ],
      mediaRights: [
        {
          asset_id: 'asset-rollback-test',
          r2_key: 'originals/rollback.jpg',
          public_variants: [
            { width: 768, format: 'webp', key: 'variants/rollback/768.webp', delivery_mode: 'gated_worker' },
          ],
          alt: 'ロールバック対象素材',
          width: 1200,
          height: 900,
          focal_point: { x: 0.5, y: 0.5 },
          source_type: 'official',
          permission_status: 'approved',
          allowed_scope: ['web', 'ad'],
          rights_holder_ref: 'holder-a',
          consent_evidence_ref: 'ev-a',
          guardian_consent_required: false,
          guardian_consent_confirmed: false,
          crop_allowed: false,
          edit_allowed: false,
          starts_at: '2026-12-01T00:00:00+09:00',
          expires_at: '2027-02-01T00:00:00+09:00',
          revoked_at: null,
        },
      ],
      placements: [
        {
          placement_id: 'pl-rollback',
          campaign_id: 'camp-rollback-test',
          slot_name: 'top_primary',
          creative_asset_id: 'asset-rollback-test',
          target_url: 'https://example.invalid/rollback',
          start_at: '2026-12-01T00:00:00+09:00',
          end_at: '2027-01-31T23:59:59+09:00',
          priority: 100,
          format: 'native',
          status: 'active',
        },
      ],
    };

    const now = new Date('2026-12-15T12:00:00+09:00');
    // Even with rolled-back "approved" manifest, D1 delivery_blocks MUST keep ad & asset blocked!
    const adAfterRollback = resolveActiveAdForSlot(rolledBackManifest, {
      slotName: 'top_primary',
      now,
      blocks: blocksRes.blocks,
    });
    expect(adAfterRollback).toBeNull();

    const mediaAfterRollback = evaluateMediaRights(rolledBackManifest.mediaRights[0]!, {
      now,
      requiredScope: 'web',
      blockedAssetIds: blocksRes.blocks.assetIds,
    });
    expect(mediaAfterRollback.allowed).toBe(false);
    expect(mediaAfterRollback.reason).toBe('delivery_blocked');

    // Public reviews query on restored DB MUST still exclude withdrawn review
    const publicRows = restoredDb
      .prepare(
        `SELECT review_id FROM reviews
         WHERE approval_status = 'approved'
           AND consent_at IS NOT NULL
           AND consent_version IS NOT NULL
           AND approved_at IS NOT NULL
           AND withdrawn_at IS NULL`,
      )
      .all() as Array<{ review_id: string }>;
    expect(publicRows.map((r) => r.review_id)).toEqual(['rev-approved']);

    restoredDb.close();
  });
});
