-- Migration 0001: Initial D1 schema for rand. (reviews, surveys, delivery_blocks)
-- MASTER_SPEC §8: UGC originals and PII must NEVER be stored in Git.
-- All public reads must enforce approval_status='approved' + consent + approved_at + withdrawn_at IS NULL.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS reviews (
  review_id TEXT PRIMARY KEY NOT NULL,
  brand_id TEXT NOT NULL,
  item_id TEXT,
  admission_year INTEGER NOT NULL CHECK (admission_year BETWEEN 2020 AND 2040),
  model_year INTEGER NOT NULL CHECK (model_year BETWEEN 2020 AND 2040),
  rating_overall INTEGER CHECK (rating_overall IS NULL OR (rating_overall BETWEEN 1 AND 5)),
  pros TEXT NOT NULL DEFAULT '' CHECK (length(pros) <= 2000),
  cons TEXT NOT NULL DEFAULT '' CHECK (length(cons) <= 2000),
  deciding_factor TEXT NOT NULL DEFAULT '' CHECK (length(deciding_factor) <= 1000),
  reviewer_attribute TEXT NOT NULL CHECK (length(reviewer_attribute) BETWEEN 1 AND 120),
  review_type TEXT NOT NULL CHECK (review_type IN ('purchase', 'usage', 'snap', 'exhibition')),
  usage_months INTEGER CHECK (usage_months IS NULL OR (usage_months BETWEEN 0 AND 84)),
  is_incentivized INTEGER NOT NULL DEFAULT 0 CHECK (is_incentivized IN (0, 1)),
  photo_asset_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(photo_asset_ids) AND json_type(photo_asset_ids) = 'array'),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  consent_at TEXT,
  consent_version TEXT,
  approved_at TEXT,
  withdrawn_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    approval_status != 'approved'
    OR (consent_at IS NOT NULL AND consent_version IS NOT NULL AND approved_at IS NOT NULL AND withdrawn_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_reviews_brand_approval
  ON reviews (brand_id, approval_status);

CREATE INDEX IF NOT EXISTS idx_reviews_item_approval
  ON reviews (item_id, approval_status);

CREATE TABLE IF NOT EXISTS surveys (
  survey_id TEXT PRIMARY KEY NOT NULL,
  survey_version TEXT NOT NULL CHECK (length(survey_version) BETWEEN 1 AND 40),
  admission_year INTEGER NOT NULL CHECK (admission_year BETWEEN 2020 AND 2040),
  budget_range TEXT NOT NULL CHECK (length(budget_range) BETWEEN 1 AND 80),
  selected_brand_id TEXT,
  considered_brand_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(considered_brand_ids) AND json_type(considered_brand_ids) = 'array'),
  color_category TEXT,
  sns_used TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(sns_used) AND json_type(sns_used) = 'array'),
  exhibition_visits INTEGER CHECK (exhibition_visits IS NULL OR (exhibition_visits BETWEEN 0 AND 50)),
  satisfaction INTEGER CHECK (satisfaction IS NULL OR (satisfaction BETWEEN 1 AND 5)),
  consent_at TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  withdrawn_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_surveys_admission_year
  ON surveys (admission_year);

-- Rollback-resistant independent public delivery blocklist (NO PII)
CREATE TABLE IF NOT EXISTS delivery_blocks (
  resource_type TEXT NOT NULL CHECK (resource_type IN ('asset', 'campaign', 'placement', 'article', 'review', 'page')),
  resource_id TEXT NOT NULL CHECK (length(resource_id) BETWEEN 1 AND 200),
  blocked_at TEXT NOT NULL,
  reason_code TEXT NOT NULL CHECK (length(reason_code) BETWEEN 1 AND 80),
  PRIMARY KEY (resource_type, resource_id)
);
