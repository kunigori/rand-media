import { evaluateAdPlacement } from './content';
import type { AdPlacement, Campaign, MediaRight } from './schemas';
import type { ActiveAdData, AdSlotId } from './ui-types';

export interface AdRuntimeManifest {
  placements: AdPlacement[];
  campaigns: Campaign[];
  mediaRights: MediaRight[];
  brandNames: Record<string, string>;
}

export interface DeliveryBlockSets {
  campaignIds: Set<string>;
  placementIds: Set<string>;
  assetIds: Set<string>;
}

export interface ResolveAdOptions {
  slotName: AdSlotId;
  now: Date;
  blocks?: DeliveryBlockSets;
  contextSponsorBrandId?: string | null;
}

export interface D1LikeDatabase {
  prepare(sql: string): {
    all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  };
}

function appendUtmCampaign(urlStr: string, utmCampaign?: string | null): string {
  if (!utmCampaign) return urlStr;
  try {
    const u = new URL(urlStr);
    if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'rand');
    if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'display');
    if (!u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', utmCampaign);
    return u.toString();
  } catch {
    return urlStr;
  }
}

/**
 * Evaluate all placements for a given slot and return the highest-priority eligible ad (or null).
 * Fail closed: never serves unapproved, paused, outside-window, blocked, expired-rights, or competitor ads.
 */
export function resolveActiveAdForSlot(
  manifest: AdRuntimeManifest,
  options: ResolveAdOptions,
): ActiveAdData | null {
  const campaignMap = new Map(manifest.campaigns.map((c) => [c.campaign_id, c]));
  const mediaMap = new Map(manifest.mediaRights.map((m) => [m.asset_id, m]));

  const candidates = manifest.placements
    .filter((p) => p.slot_name === options.slotName)
    .sort((a, b) => b.priority - a.priority || a.placement_id.localeCompare(b.placement_id));

  for (const placement of candidates) {
    const campaign = campaignMap.get(placement.campaign_id);
    const creativeRight = placement.creative_asset_id
      ? mediaMap.get(placement.creative_asset_id)
      : null;

    const evalRes = evaluateAdPlacement(placement, campaign, creativeRight, {
      now: options.now,
      blockedCampaignIds: options.blocks?.campaignIds,
      blockedPlacementIds: options.blocks?.placementIds,
      blockedAssetIds: options.blocks?.assetIds,
      contextSponsorBrandId: options.contextSponsorBrandId ?? null,
    });

    if (evalRes.eligible && campaign) {
      return {
        campaignId: campaign.campaign_id,
        placementId: placement.placement_id,
        sponsorBrandId: campaign.sponsor_brand_id,
        sponsorName: manifest.brandNames[campaign.sponsor_brand_id] ?? campaign.sponsor_brand_id,
        title: campaign.title,
        targetUrl: appendUtmCampaign(placement.target_url, placement.utm_campaign),
        format: placement.format,
        creativeAssetId: placement.creative_asset_id ?? null,
        creativeRight: creativeRight ?? null,
      };
    }
  }

  return null;
}

/**
 * Compute edge cache max-age in seconds that NEVER crosses any upcoming
 * start_at / end_at / media expires_at boundary for the given slot.
 * Always capped at maxCapSeconds (default 60s) so emergency stops take effect promptly.
 */
export function computeAdCacheSeconds(
  manifest: AdRuntimeManifest,
  slotName: AdSlotId,
  now: Date,
  maxCapSeconds = 60,
): number {
  const nowMs = now.getTime();
  const campaignMap = new Map(manifest.campaigns.map((c) => [c.campaign_id, c]));
  const mediaMap = new Map(manifest.mediaRights.map((m) => [m.asset_id, m]));

  let minDeltaMs = maxCapSeconds * 1000;

  for (const placement of manifest.placements) {
    if (placement.slot_name !== slotName) continue;
    const timestamps: Array<string | null | undefined> = [placement.start_at, placement.end_at];

    const camp = campaignMap.get(placement.campaign_id);
    if (camp) {
      timestamps.push(camp.start_at, camp.end_at);
    }
    if (placement.creative_asset_id) {
      const media = mediaMap.get(placement.creative_asset_id);
      if (media?.expires_at) {
        timestamps.push(media.expires_at);
      }
    }

    for (const raw of timestamps) {
      if (!raw) continue;
      const ms = new Date(raw).getTime();
      if (!Number.isNaN(ms) && ms > nowMs) {
        const delta = ms - nowMs;
        if (delta < minDeltaMs) {
          minDeltaMs = delta;
        }
      }
    }
  }

  return Math.max(0, Math.floor(minDeltaMs / 1000));
}

/**
 * Read active delivery_blocks from Cloudflare D1.
 * Fail closed: if DB is bound and throws, returns ok: false so the caller suppresses ad delivery.
 */
export async function fetchDeliveryBlocksFromD1(
  db: D1LikeDatabase | undefined | null,
): Promise<{ ok: true; blocks: DeliveryBlockSets } | { ok: false }> {
  const empty: DeliveryBlockSets = {
    campaignIds: new Set(),
    placementIds: new Set(),
    assetIds: new Set(),
  };

  if (!db) {
    return { ok: true, blocks: empty };
  }

  try {
    const res = await db
      .prepare(
        "SELECT resource_type, resource_id FROM delivery_blocks WHERE resource_type IN ('campaign', 'placement', 'asset')",
      )
      .all<{ resource_type: string; resource_id: string }>();

    for (const row of res.results ?? []) {
      if (row.resource_type === 'campaign') empty.campaignIds.add(row.resource_id);
      else if (row.resource_type === 'placement') empty.placementIds.add(row.resource_id);
      else if (row.resource_type === 'asset') empty.assetIds.add(row.resource_id);
    }
    return { ok: true, blocks: empty };
  } catch {
    return { ok: false };
  }
}
