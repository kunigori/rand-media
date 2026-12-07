import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { evaluateMediaRights, resolveMediaUrl } from '../../src/lib/media';
import type { MediaRight } from '../../src/lib/schemas';
import { handleGatedMediaRequest } from '../../src/pages/media/[assetId]/[variant]';
import { planMediaPublish, processMediaAsset } from '../../scripts/upload-r2';

const BASE_APPROVED_PUBLIC: MediaRight = {
  asset_id: 'test-public',
  r2_key: 'originals/test-public.jpg',
  public_variants: [
    { width: 768, format: 'webp', key: 'variants/test-public/768.webp', delivery_mode: 'public_r2' },
    { width: 1200, format: 'webp', key: 'variants/test-public/1200.webp', delivery_mode: 'public_r2' },
  ],
  alt: 'テスト画像',
  width: 1200,
  height: 900,
  focal_point: { x: 0.5, y: 0.5 },
  source_type: 'official',
  permission_status: 'approved',
  allowed_scope: ['web'],
  rights_holder_ref: 'holder-01',
  consent_evidence_ref: 'ev-01',
  guardian_consent_required: false,
  guardian_consent_confirmed: false,
  crop_allowed: false,
  edit_allowed: false,
  starts_at: null,
  expires_at: null,
  revoked_at: null,
};

describe('media rights evaluation, URL resolver, upload CLI, and gated Worker delivery', () => {
  it('resolves unrestricted approved public assets to R2 public URL and time-limited/UGC assets to gated Worker URL', () => {
    const now = new Date('2026-12-07T00:00:00+09:00');
    const pub = resolveMediaUrl(BASE_APPROVED_PUBLIC, {
      now,
      r2PublicBaseUrl: 'https://media.example.invalid/',
      preferredWidth: 768,
    });
    expect(pub.evaluation.allowed).toBe(true);
    expect(pub.evaluation.deliveryMode).toBe('public_r2');
    expect(pub.url).toBe('https://media.example.invalid/variants/test-public/768.webp');

    const timeLimited: MediaRight = {
      ...BASE_APPROVED_PUBLIC,
      asset_id: 'test-limited',
      starts_at: '2026-12-01T00:00:00+09:00',
      expires_at: '2026-12-07T00:10:00+09:00', // 600s remaining
      public_variants: [
        { width: 768, format: 'webp', key: 'variants/test-limited/768.webp', delivery_mode: 'gated_worker' },
      ],
    };
    const lim = resolveMediaUrl(timeLimited, { now, r2PublicBaseUrl: 'https://media.example.invalid' });
    expect(lim.evaluation.allowed).toBe(true);
    expect(lim.evaluation.deliveryMode).toBe('gated_worker');
    expect(lim.url).toBe('/media/test-limited/768-webp/');
    expect(lim.evaluation.cacheControl).toContain('max-age=600');

    const ugc: MediaRight = {
      ...timeLimited,
      asset_id: 'test-ugc',
      source_type: 'ugc',
      guardian_consent_required: true,
      guardian_consent_confirmed: true,
    };
    const ugcRes = resolveMediaUrl(ugc, { now });
    expect(ugcRes.evaluation.allowed).toBe(true);
    expect(ugcRes.evaluation.cacheControl).toBe('private, no-store, max-age=0');
  });

  it('fails closed on pending, expired, revoked, scope mismatch, guardian unconfirmed, and delivery_blocks', () => {
    const now = new Date('2026-12-07T00:00:00+09:00');

    expect(evaluateMediaRights(null, { now }).reason).toBe('missing_metadata');
    expect(evaluateMediaRights({ ...BASE_APPROVED_PUBLIC, permission_status: 'pending' }, { now }).reason).toBe(
      'not_approved',
    );
    expect(
      evaluateMediaRights({ ...BASE_APPROVED_PUBLIC, permission_status: 'revoked' }, { now }).reason,
    ).toBe('revoked');
    expect(
      evaluateMediaRights(
        { ...BASE_APPROVED_PUBLIC, expires_at: '2026-12-07T00:00:00+09:00' },
        { now },
      ).reason,
    ).toBe('outside_window');
    expect(evaluateMediaRights(BASE_APPROVED_PUBLIC, { now, requiredScope: 'ad' }).reason).toBe(
      'scope_mismatch',
    );
    expect(
      evaluateMediaRights(
        { ...BASE_APPROVED_PUBLIC, guardian_consent_required: true, guardian_consent_confirmed: false },
        { now },
      ).reason,
    ).toBe('guardian_consent_unconfirmed');
    expect(
      evaluateMediaRights(BASE_APPROVED_PUBLIC, {
        now,
        blockedAssetIds: new Set(['test-public']),
      }).reason,
    ).toBe('delivery_blocked');
  });

  it('strips EXIF metadata, avoids upscaling, registers pending status, and guards --publish via sharp', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rand-media-img-'));
    try {
      const srcPath = path.join(tmpDir, 'source.jpg');
      // Create a 800x600 JPEG with embedded EXIF metadata
      await sharp({
        create: { width: 800, height: 600, channels: 3, background: { r: 245, g: 218, b: 121 } },
      })
        .withExif({ IFD0: { Make: 'TestCamera', ImageDescription: 'SecretGPSNote' } })
        .jpeg()
        .toFile(srcPath);

      const outDir = path.join(tmpDir, 'out');
      const rightsDir = path.join(tmpDir, 'rights');

      // Dry-run writes nothing
      const dry = await processMediaAsset({
        inputPath: srcPath,
        assetId: 'sample-bag-01',
        sourceType: 'official',
        alt: 'サンプルバッグ',
        rightsHolderRef: 'holder-01',
        consentEvidenceRef: 'ev-01',
        allowedScope: ['web'],
        guardianConsentRequired: false,
        guardianConsentConfirmed: false,
        cropAllowed: false,
        editAllowed: false,
        outDir,
        mediaRightsDir: rightsDir,
        dryRun: true,
      });
      expect(dry.dryRun).toBe(true);
      expect(fs.existsSync(dry.metadataPath)).toBe(false);
      // 800px wide source must NOT upscale to 1200/1600!
      expect(dry.generatedVariants.map((v) => v.width)).toEqual([320, 480, 768]);

      // Apply local generates WebP without EXIF and writes pending media_rights YAML
      const applied = await processMediaAsset({
        inputPath: srcPath,
        assetId: 'sample-bag-01',
        sourceType: 'official',
        alt: 'サンプルバッグ',
        rightsHolderRef: 'holder-01',
        consentEvidenceRef: 'ev-01',
        allowedScope: ['web'],
        guardianConsentRequired: false,
        guardianConsentConfirmed: false,
        cropAllowed: false,
        editAllowed: false,
        outDir,
        mediaRightsDir: rightsDir,
        dryRun: false,
      });
      expect(applied.metadata.permission_status).toBe('pending');
      expect(fs.existsSync(applied.metadataPath)).toBe(true);

      const variantMeta = await sharp(applied.generatedVariants[0]!.localPath).metadata();
      expect(variantMeta.format).toBe('webp');
      expect(variantMeta.exif).toBeUndefined();

      // Publish MUST be refused while status is pending
      const blockedPlan = planMediaPublish(applied.metadata, {
        localVariantsDir: outDir,
        privateBucketName: 'rand-media-private',
        publicBucketName: 'rand-media-public',
      });
      expect(blockedPlan.allowed).toBe(false);

      // Once human-approved, time-limited UGC routes ONLY to MEDIA_PRIVATE
      const ugcApproved: MediaRight = {
        ...applied.metadata,
        source_type: 'ugc',
        permission_status: 'approved',
        guardian_consent_required: true,
        guardian_consent_confirmed: true,
      };
      const ugcPlan = planMediaPublish(ugcApproved, {
        localVariantsDir: outDir,
        privateBucketName: 'rand-media-private',
        publicBucketName: 'rand-media-public',
      });
      expect(ugcPlan.allowed).toBe(true);
      expect(ugcPlan.targetBucket).toBe('MEDIA_PRIVATE');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces fail-closed gated delivery endpoint on D1 block, expiry, missing DB, and valid request', async () => {
    const gatedAsset: MediaRight = {
      ...BASE_APPROVED_PUBLIC,
      asset_id: 'gated-01',
      starts_at: '2026-12-01T00:00:00+09:00',
      expires_at: '2026-12-08T00:00:00+09:00',
      public_variants: [
        { width: 768, format: 'webp', key: 'variants/gated-01/768.webp', delivery_mode: 'gated_worker' },
      ],
    };

    const makeMockDb = (blocked: boolean) => ({
      prepare: () => {
        const stmt = {
          bind: () => stmt,
          first: async <T = Record<string, unknown>>() =>
            (blocked ? ({ resource_id: 'gated-01' } as T) : null),
          all: async <T = Record<string, unknown>>() => ({ results: [] as T[] }),
          run: async () => ({ success: true }),
        };
        return stmt;
      },
    });

    const mockR2 = {
      get: async (key: string) =>
        key === 'variants/gated-01/768.webp'
          ? { body: new Uint8Array([1, 2, 3]), httpMetadata: { contentType: 'image/webp' } }
          : null,
    };

    // Valid inside window & not blocked -> 200
    const okRes = await handleGatedMediaRequest('gated-01', '768.webp', {
      getMediaRight: async () => gatedAsset,
      db: makeMockDb(false),
      mediaPrivateBucket: mockR2,
      now: new Date('2026-12-07T00:00:00+09:00'),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Type')).toBe('image/webp');
    expect(okRes.headers.get('Cache-Control')).toContain('max-age=');

    // Blocked in D1 delivery_blocks -> 403 no-store
    const blockedRes = await handleGatedMediaRequest('gated-01', '768.webp', {
      getMediaRight: async () => gatedAsset,
      db: makeMockDb(true),
      mediaPrivateBucket: mockR2,
      now: new Date('2026-12-07T00:00:00+09:00'),
    });
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.headers.get('Cache-Control')).toBe('no-store');

    // Past expires_at -> 403 no-store
    const expiredRes = await handleGatedMediaRequest('gated-01', '768.webp', {
      getMediaRight: async () => gatedAsset,
      db: makeMockDb(false),
      mediaPrivateBucket: mockR2,
      now: new Date('2026-12-08T00:00:00+09:00'),
    });
    expect(expiredRes.status).toBe(403);

    // Missing D1 binding -> 503 fail-closed
    const noDbRes = await handleGatedMediaRequest('gated-01', '768.webp', {
      getMediaRight: async () => gatedAsset,
      db: null,
      mediaPrivateBucket: mockR2,
      now: new Date('2026-12-07T00:00:00+09:00'),
    });
    expect(noDbRes.status).toBe(503);
  });
});
