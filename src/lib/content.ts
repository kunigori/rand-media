import type {
  AdPlacement,
  Campaign,
  Item,
  ItemVariant,
  ItemVersion,
  MediaRight,
} from './schemas';
import { isWithinWindow } from './date';
import { evaluateMediaRights } from './media';

export interface ResolvedItemVariant {
  variant_id: string;
  color_category: string;
  color_name: string;
  asset_id: string | null;
  price_tax_in: number | null;
  weight_gram: number | null;
  status: ItemVersion['status'];
}

export type ResolveItemVersionResult =
  | { ok: true; version: ItemVersion }
  | { ok: false; reason: 'missing_fixed_year' | 'missing_current_year'; requestedYear: number };

/**
 * Resolve item version by explicit fixed year or site current_admission_year.
 * MASTER_SPEC §4 & §7:
 * - Never simply pick Math.max(admission_year).
 * - When a fixed year is requested (e.g. PR/interview ItemCard) and absent, DO NOT silently fall back.
 */
export function resolveItemVersion(
  item: Item,
  options: { requestedYear?: number | null; currentAdmissionYear: number },
): ResolveItemVersionResult {
  if (options.requestedYear !== null && options.requestedYear !== undefined) {
    const fixed = item.versions.find((v) => v.admission_year === options.requestedYear);
    if (!fixed) {
      return { ok: false, reason: 'missing_fixed_year', requestedYear: options.requestedYear };
    }
    return { ok: true, version: fixed };
  }

  const current = item.versions.find((v) => v.admission_year === options.currentAdmissionYear);
  if (!current) {
    return {
      ok: false,
      reason: 'missing_current_year',
      requestedYear: options.currentAdmissionYear,
    };
  }
  return { ok: true, version: current };
}

/**
 * Resolve variant values according to ADR-004:
 * - null or omitted on variant inherits from parent version
 * - price_undisclosed: true / weight_undisclosed: true explicitly overrides to null (undisclosed)
 */
export function resolveItemVariant(
  version: ItemVersion,
  variant: ItemVariant,
): ResolvedItemVariant {
  const price_tax_in = variant.price_undisclosed
    ? null
    : variant.price_tax_in !== null && variant.price_tax_in !== undefined
      ? variant.price_tax_in
      : (version.price_tax_in ?? null);

  const weight_gram = variant.weight_undisclosed
    ? null
    : variant.weight_gram !== null && variant.weight_gram !== undefined
      ? variant.weight_gram
      : (version.weight_gram ?? null);

  const status = variant.status ?? version.status;

  return {
    variant_id: variant.variant_id,
    color_category: variant.color_category,
    color_name: variant.color_name,
    asset_id: variant.asset_id ?? null,
    price_tax_in,
    weight_gram,
    status,
  };
}

export interface AdEvaluationOptions {
  now: Date;
  blockedCampaignIds?: ReadonlySet<string>;
  blockedPlacementIds?: ReadonlySet<string>;
  blockedAssetIds?: ReadonlySet<string>;
  contextSponsorBrandId?: string | null;
}

export interface AdEvaluationResult {
  eligible: boolean;
  reason?:
    | 'campaign_missing'
    | 'campaign_not_approved'
    | 'placement_not_active'
    | 'campaign_outside_window'
    | 'placement_outside_window'
    | 'delivery_blocked'
    | 'competitor_excluded'
    | 'creative_rights_invalid';
}

/**
 * Evaluate whether an ad placement may be rendered right now (fail closed).
 * MASTER_SPEC §9 & DESIGN_SYSTEM §7.4 / §8:
 * - campaign approved & placement active
 * - start_at <= now < end_at for BOTH campaign and placement
 * - not blocked in D1 delivery_blocks
 * - creative_asset_id (if set) has approved rights with scope "ad"
 * - competitor sponsor excluded inside SponsoredLayout
 */
export function evaluateAdPlacement(
  placement: AdPlacement,
  campaign: Campaign | null | undefined,
  creativeRight: MediaRight | null | undefined,
  options: AdEvaluationOptions,
): AdEvaluationResult {
  if (!campaign) {
    return { eligible: false, reason: 'campaign_missing' };
  }
  if (
    options.blockedCampaignIds?.has(campaign.campaign_id) ||
    options.blockedPlacementIds?.has(placement.placement_id) ||
    (placement.creative_asset_id && options.blockedAssetIds?.has(placement.creative_asset_id))
  ) {
    return { eligible: false, reason: 'delivery_blocked' };
  }
  if (campaign.status !== 'approved') {
    return { eligible: false, reason: 'campaign_not_approved' };
  }
  if (placement.status !== 'active') {
    return { eligible: false, reason: 'placement_not_active' };
  }
  if (!isWithinWindow(options.now, campaign.start_at, campaign.end_at)) {
    return { eligible: false, reason: 'campaign_outside_window' };
  }
  if (!isWithinWindow(options.now, placement.start_at, placement.end_at)) {
    return { eligible: false, reason: 'placement_outside_window' };
  }
  if (
    options.contextSponsorBrandId &&
    campaign.sponsor_brand_id !== options.contextSponsorBrandId
  ) {
    return { eligible: false, reason: 'competitor_excluded' };
  }
  if (placement.creative_asset_id) {
    const mediaCheck = evaluateMediaRights(creativeRight, {
      now: options.now,
      requiredScope: 'ad',
      blockedAssetIds: options.blockedAssetIds,
    });
    if (!mediaCheck.allowed) {
      return { eligible: false, reason: 'creative_rights_invalid' };
    }
  }
  return { eligible: true };
}
