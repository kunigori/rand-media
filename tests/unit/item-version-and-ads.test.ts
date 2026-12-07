import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  evaluateAdPlacement,
  resolveItemVariant,
  resolveItemVersion,
} from '../../src/lib/content';
import {
  adPlacementSchema,
  campaignSchema,
  itemSchema,
  mediaRightSchema,
} from '../../src/lib/schemas';

const FIXTURE_ROOT = path.resolve(process.cwd(), 'tests/fixtures/content');

describe('item year/variant resolution & ad placement evaluation', () => {
  it('resolves fixed years strictly without silent fallback and handles ADR-004 variant inheritance vs undisclosed', () => {
    const item = itemSchema.parse(
      YAML.parse(fs.readFileSync(path.join(FIXTURE_ROOT, 'items/fixture-kobo-a-classic.yaml'), 'utf8')),
    );

    // Explicit current_admission_year = 2028
    const cur = resolveItemVersion(item, { currentAdmissionYear: 2028 });
    expect(cur.ok).toBe(true);
    if (!cur.ok) return;
    expect(cur.version.price_tax_in).toBe(69000);

    // Fixed 2027 keeps historical price/weight
    const hist = resolveItemVersion(item, { requestedYear: 2027, currentAdmissionYear: 2028 });
    expect(hist.ok).toBe(true);
    if (!hist.ok) return;
    expect(hist.version.price_tax_in).toBe(66000);
    expect(hist.version.weight_gram).toBe(1320);

    // Missing fixed year 2029 MUST fail rather than falling back silently
    const missing = resolveItemVersion(item, { requestedYear: 2029, currentAdmissionYear: 2028 });
    expect(missing).toEqual({ ok: false, reason: 'missing_fixed_year', requestedYear: 2029 });

    // Variant 1: camel inherits parent version price & weight
    const camel = resolveItemVariant(cur.version, cur.version.variants[0]!);
    expect(camel.price_tax_in).toBe(69000);
    expect(camel.weight_gram).toBe(1290);
    expect(camel.status).toBe('available');

    // Variant 2: limited-black overrides price, weight, status
    const limited = resolveItemVariant(cur.version, cur.version.variants[1]!);
    expect(limited.price_tax_in).toBe(74000);
    expect(limited.weight_gram).toBe(1310);
    expect(limited.status).toBe('upcoming');

    // Variant 3: special-undisclosed explicitly marks price/weight undisclosed despite parent having values
    const undisclosed = resolveItemVariant(cur.version, cur.version.variants[2]!);
    expect(undisclosed.price_tax_in).toBeNull();
    expect(undisclosed.weight_gram).toBeNull();
  });

  it('enforces ad placement window boundaries, delivery_blocks, creative scope, and competitor exclusion', () => {
    const campaign = campaignSchema.parse(
      YAML.parse(fs.readFileSync(path.join(FIXTURE_ROOT, 'campaigns/fixture-camp-active.yaml'), 'utf8')),
    );
    const placement = adPlacementSchema.parse(
      YAML.parse(fs.readFileSync(path.join(FIXTURE_ROOT, 'ad_placements/fixture-ad-active.yaml'), 'utf8')),
    );
    const adMedia = mediaRightSchema.parse(
      YAML.parse(fs.readFileSync(path.join(FIXTURE_ROOT, 'media_rights/fixture-asset-approved-ad.yaml'), 'utf8')),
    );

    // Inside window -> eligible
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date('2026-12-07T00:00:00+09:00'),
      }),
    ).toEqual({ eligible: true });

    // 1ms before start -> ineligible
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date(Date.parse(placement.start_at) - 1),
      }).eligible,
    ).toBe(false);

    // At exact end_at -> ineligible
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date(Date.parse(placement.end_at)),
      }).eligible,
    ).toBe(false);

    // Blocked in delivery_blocks -> ineligible
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date('2026-12-07T00:00:00+09:00'),
        blockedPlacementIds: new Set([placement.placement_id]),
      }),
    ).toEqual({ eligible: false, reason: 'delivery_blocked' });

    // Inside competitor SponsoredLayout -> excluded
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date('2026-12-07T00:00:00+09:00'),
        contextSponsorBrandId: 'fixture-maker-b',
      }),
    ).toEqual({ eligible: false, reason: 'competitor_excluded' });

    // Inside own SponsoredLayout -> allowed
    expect(
      evaluateAdPlacement(placement, campaign, adMedia, {
        now: new Date('2026-12-07T00:00:00+09:00'),
        contextSponsorBrandId: 'fixture-kobo-a',
      }),
    ).toEqual({ eligible: true });
  });
});
