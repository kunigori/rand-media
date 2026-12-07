import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import YAML from 'yaml';
import { mediaRightSchema, type MediaRight, type MediaScope } from '../src/lib/schemas';
import { evaluateMediaRights, requiresGatedDelivery } from '../src/lib/media';

export const RESPONSIVE_WIDTHS = [320, 480, 768, 1200, 1600] as const;

export interface ProcessMediaInput {
  inputPath: string;
  assetId: string;
  sourceType: 'official' | 'ugc' | 'original';
  alt: string;
  rightsHolderRef: string;
  consentEvidenceRef: string;
  allowedScope: MediaScope[];
  guardianConsentRequired: boolean;
  guardianConsentConfirmed: boolean;
  cropAllowed: boolean;
  editAllowed: boolean;
  focalPoint?: { x: number; y: number };
  startsAt?: string | null;
  expiresAt?: string | null;
  includeOgp?: boolean;
  outDir: string;
  mediaRightsDir: string;
  dryRun: boolean;
  overwrite?: boolean;
}

export interface ProcessMediaOutput {
  dryRun: boolean;
  assetId: string;
  originalWidth: number;
  originalHeight: number;
  generatedVariants: Array<{
    width: number;
    height: number;
    format: 'webp';
    localPath: string;
    r2Key: string;
    deliveryMode: 'public_r2' | 'gated_worker';
  }>;
  metadataPath: string;
  metadata: MediaRight;
}

/**
 * Process a local source image with sharp:
 * - Applies EXIF orientation (.rotate()) and strips ALL EXIF/GPS/IPTC/XMP metadata
 * - Generates responsive WebP variants WITHOUT upscaling beyond original width
 * - Always initializes media_rights with permission_status: "pending" (never auto-approves)
 */
export async function processMediaAsset(input: ProcessMediaInput): Promise<ProcessMediaOutput> {
  if (!fs.existsSync(input.inputPath)) {
    throw new Error(`入力画像が存在しません: ${input.inputPath}`);
  }
  const metadataPath = path.join(input.mediaRightsDir, `${input.assetId}.yaml`);
  if (!input.overwrite && fs.existsSync(metadataPath)) {
    throw new Error(
      `media_rights が既に存在します (${metadataPath})。上書きするには --overwrite を明示指定してください`,
    );
  }

  const probe = await sharp(input.inputPath).rotate().metadata();
  const originalWidth = probe.width ?? 0;
  const originalHeight = probe.height ?? 0;
  if (originalWidth <= 0 || originalHeight <= 0) {
    throw new Error(`画像寸法を読み取れませんでした: ${input.inputPath}`);
  }

  const targetWidths = RESPONSIVE_WIDTHS.filter((w) => w <= originalWidth);
  if (targetWidths.length === 0) {
    targetWidths.push(originalWidth as (typeof RESPONSIVE_WIDTHS)[number]);
  }

  const isTimeLimitedOrUgc =
    input.sourceType === 'ugc' || Boolean(input.startsAt) || Boolean(input.expiresAt);
  const deliveryMode: 'public_r2' | 'gated_worker' = isTimeLimitedOrUgc
    ? 'gated_worker'
    : 'public_r2';

  const privateOriginalKey = `originals/${input.assetId}${path.extname(input.inputPath).toLowerCase() || '.bin'}`;
  const assetOutDir = path.join(input.outDir, input.assetId);

  const generatedVariants: ProcessMediaOutput['generatedVariants'] = [];
  for (const width of targetWidths) {
    const r2Key = `variants/${input.assetId}/${width}.webp`;
    const localPath = path.join(assetOutDir, `${width}.webp`);
    const height = Math.round((originalHeight * width) / originalWidth);

    if (!input.dryRun) {
      fs.mkdirSync(assetOutDir, { recursive: true });
      // sharp strips EXIF/GPS/ICC metadata by default unless .keepMetadata() is called
      await sharp(input.inputPath)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(localPath);
    }

    generatedVariants.push({
      width,
      height,
      format: 'webp',
      localPath,
      r2Key,
      deliveryMode,
    });
  }

  if (input.includeOgp && originalWidth >= 1200) {
    const ogpKey = `variants/${input.assetId}/ogp-1200x630.webp`;
    const ogpPath = path.join(assetOutDir, 'ogp-1200x630.webp');
    if (!input.dryRun) {
      fs.mkdirSync(assetOutDir, { recursive: true });
      await sharp(input.inputPath)
        .rotate()
        .resize({ width: 1200, height: 630, fit: 'cover', position: 'centre' })
        .webp({ quality: 82 })
        .toFile(ogpPath);
    }
    generatedVariants.push({
      width: 1200,
      height: 630,
      format: 'webp',
      localPath: ogpPath,
      r2Key: ogpKey,
      deliveryMode,
    });
  }

  // Always start as "pending" — human approval is required before public release
  const metadata = mediaRightSchema.parse({
    asset_id: input.assetId,
    r2_key: privateOriginalKey,
    public_variants: generatedVariants.map((v) => ({
      width: v.width,
      format: v.format,
      key: v.r2Key,
      delivery_mode: v.deliveryMode,
    })),
    alt: input.alt,
    width: originalWidth,
    height: originalHeight,
    focal_point: input.focalPoint ?? { x: 0.5, y: 0.5 },
    source_type: input.sourceType,
    permission_status: 'pending',
    allowed_scope: input.allowedScope,
    rights_holder_ref: input.rightsHolderRef,
    consent_evidence_ref: input.consentEvidenceRef,
    guardian_consent_required: input.guardianConsentRequired,
    guardian_consent_confirmed: input.guardianConsentConfirmed,
    crop_allowed: input.cropAllowed,
    edit_allowed: input.editAllowed,
    starts_at: input.startsAt ?? null,
    expires_at: input.expiresAt ?? null,
    revoked_at: null,
  });

  if (!input.dryRun) {
    fs.mkdirSync(input.mediaRightsDir, { recursive: true });
    fs.writeFileSync(metadataPath, YAML.stringify(metadata), 'utf8');
  }

  return {
    dryRun: input.dryRun,
    assetId: input.assetId,
    originalWidth,
    originalHeight,
    generatedVariants,
    metadataPath,
    metadata,
  };
}

export interface PublishPlan {
  allowed: boolean;
  reason?: string;
  targetBucket: 'MEDIA_PRIVATE' | 'MEDIA_PUBLIC';
  operations: Array<{ bucket: string; key: string; localPath: string }>;
}

/**
 * Guarded publish planner:
 * - Refuses unless media_rights is human-approved (permission_status === "approved"), scope includes "web",
 *   guardian consent satisfied, and within valid window
 * - Routes time-limited or UGC derivatives ONLY to MEDIA_PRIVATE (never MEDIA_PUBLIC)
 */
export function planMediaPublish(
  metadata: MediaRight,
  options: {
    localVariantsDir: string;
    privateBucketName: string;
    publicBucketName: string;
    now?: Date;
  },
): PublishPlan {
  const evalResult = evaluateMediaRights(metadata, {
    now: options.now ?? new Date(),
    requiredScope: 'web',
  });

  if (!evalResult.allowed) {
    return {
      allowed: false,
      reason: `公開不可: 権利判定に失敗しました (${evalResult.reason})`,
      targetBucket: 'MEDIA_PRIVATE',
      operations: [],
    };
  }

  const gated = requiresGatedDelivery(metadata);
  const targetBucket: 'MEDIA_PRIVATE' | 'MEDIA_PUBLIC' = gated ? 'MEDIA_PRIVATE' : 'MEDIA_PUBLIC';
  const bucketName = gated ? options.privateBucketName : options.publicBucketName;

  const operations = metadata.public_variants.map((v) => ({
    bucket: bucketName,
    key: v.key,
    localPath: path.join(options.localVariantsDir, metadata.asset_id, path.basename(v.key)),
  }));

  return { allowed: true, targetBucket, operations };
}

export function planMediaRevocation(
  metadata: MediaRight,
  options: { publicBucketName: string; privateBucketName: string },
): {
  deliveryBlockSql: string;
  r2Deletes: Array<{ bucket: string; key: string }>;
  purgeKeys: string[];
} {
  const r2Deletes: Array<{ bucket: string; key: string }> = [];
  const purgeKeys: string[] = [];

  for (const v of metadata.public_variants) {
    const bucket = v.delivery_mode === 'public_r2' ? options.publicBucketName : options.privateBucketName;
    r2Deletes.push({ bucket, key: v.key });
    purgeKeys.push(v.key);
  }

  return {
    deliveryBlockSql: `INSERT INTO delivery_blocks (resource_type, resource_id, blocked_at, reason_code) VALUES ('asset', '${metadata.asset_id}', '<ISO_UTC_NOW>', 'rights_revoked');`,
    r2Deletes,
    purgeKeys,
  };
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  const prefix = `${flag}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.length === 0) {
    console.log(`Usage:
  1) Local transform & register pending media_rights (dry-run by default):
     npm run upload:media -- --input <path> --asset-id <id> --source-type <official|ugc|original> \\
       --alt "<alt>" --rights-holder-ref <ref> --consent-evidence-ref <ref> --scope web[,sns,ad] \\
       [--starts-at <ISO>] [--expires-at <ISO>] [--guardian-consent-required] [--guardian-consent-confirmed] \\
       [--crop-allowed] [--edit-allowed] [--focal-x 0.5] [--focal-y 0.5] [--apply-local] [--overwrite]

  2) Publish approved derivatives to R2 (requires prior human approval in media_rights):
     npm run upload:media -- --publish --asset-id <id> --env <preview|production> [--execute-remote]

  3) Plan revocation & cache purge:
     npm run upload:media -- --revoke --asset-id <id>`);
    return;
  }

  const rootDir = process.cwd();
  const mediaRightsDir = getArg(args, '--media-rights-dir') ?? path.join(rootDir, 'src', 'content', 'media_rights');
  const outDir = getArg(args, '--out-dir') ?? path.join(rootDir, 'local-media', 'variants');
  const assetId = getArg(args, '--asset-id');

  if (!assetId) {
    console.error('[upload:media] --asset-id は必須です');
    process.exit(1);
  }

  if (args.includes('--revoke')) {
    const metaPath = path.join(mediaRightsDir, `${assetId}.yaml`);
    const meta = mediaRightSchema.parse(YAML.parse(fs.readFileSync(metaPath, 'utf8')));
    const plan = planMediaRevocation(meta, {
      privateBucketName: 'rand-media-private',
      publicBucketName: 'rand-media-public',
    });
    console.log('[upload:media] 撤回・削除計画（dry-run）:');
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  if (args.includes('--publish')) {
    const env = getArg(args, '--env') ?? 'preview';
    const metaPath = path.join(mediaRightsDir, `${assetId}.yaml`);
    if (!fs.existsSync(metaPath)) {
      console.error(`[upload:media] media_rights が見つかりません: ${metaPath}`);
      process.exit(1);
    }
    const meta = mediaRightSchema.parse(YAML.parse(fs.readFileSync(metaPath, 'utf8')));
    const suffix = env === 'production' ? '' : '-preview';
    const plan = planMediaPublish(meta, {
      localVariantsDir: outDir,
      privateBucketName: `rand-media-private${suffix}`,
      publicBucketName: `rand-media-public${suffix}`,
    });

    if (!plan.allowed) {
      console.error(`[upload:media] ${plan.reason}`);
      process.exit(1);
    }

    const executeRemote = args.includes('--execute-remote');
    console.log(
      `[upload:media] 公開計画 (${executeRemote ? 'EXECUTE REMOTE' : 'DRY-RUN'}) -> ${plan.targetBucket}:`,
    );
    for (const op of plan.operations) {
      console.log(`  - PUT r2://${op.bucket}/${op.key} <= ${op.localPath}`);
      if (executeRemote) {
        if (!fs.existsSync(op.localPath)) {
          throw new Error(`ローカル派生ファイルが見つかりません: ${op.localPath}`);
        }
        execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${op.bucket}/${op.key}`, '--file', op.localPath], {
          stdio: 'inherit',
        });
      }
    }
    return;
  }

  const inputPath = getArg(args, '--input');
  const sourceType = getArg(args, '--source-type') as ProcessMediaInput['sourceType'] | undefined;
  const alt = getArg(args, '--alt') ?? '';
  const rightsHolderRef = getArg(args, '--rights-holder-ref');
  const consentEvidenceRef = getArg(args, '--consent-evidence-ref');
  const scopeRaw = getArg(args, '--scope') ?? 'web';

  if (!inputPath || !sourceType || !rightsHolderRef || !consentEvidenceRef) {
    console.error('[upload:media] --input, --source-type, --rights-holder-ref, --consent-evidence-ref は必須です');
    process.exit(1);
  }

  const dryRun = !args.includes('--apply-local');
  const result = await processMediaAsset({
    inputPath,
    assetId,
    sourceType,
    alt,
    rightsHolderRef,
    consentEvidenceRef,
    allowedScope: scopeRaw.split(',').map((s) => s.trim()) as MediaScope[],
    guardianConsentRequired: args.includes('--guardian-consent-required'),
    guardianConsentConfirmed: args.includes('--guardian-consent-confirmed'),
    cropAllowed: args.includes('--crop-allowed'),
    editAllowed: args.includes('--edit-allowed'),
    focalPoint: {
      x: Number(getArg(args, '--focal-x') ?? '0.5'),
      y: Number(getArg(args, '--focal-y') ?? '0.5'),
    },
    startsAt: getArg(args, '--starts-at') ?? null,
    expiresAt: getArg(args, '--expires-at') ?? null,
    includeOgp: args.includes('--include-ogp'),
    outDir,
    mediaRightsDir,
    dryRun,
    overwrite: args.includes('--overwrite'),
  });

  console.log(
    `[upload:media] ${result.dryRun ? 'DRY-RUN' : 'APPLIED LOCAL'} asset=${result.assetId} (${result.originalWidth}x${result.originalHeight}) status=pending variants=${result.generatedVariants.length}`,
  );
  for (const v of result.generatedVariants) {
    console.log(`  - ${v.width}x${v.height} (${v.deliveryMode}) -> ${v.r2Key}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error('[upload:media] ERROR:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
