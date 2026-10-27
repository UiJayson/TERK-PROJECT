-- Phone-first business profile. Additive only.
-- Apply this file manually in the Supabase SQL editor. It does not drop or rewrite existing rows.
--
-- business_profiles gains the answers that do not already have a home
-- (what you sell, location, delivery, payment methods, tone, handover note).
-- Prices, hours, refunds, and escalation contacts stay in the 021 tables.
-- knowledge_gaps records customer questions the assistant could not answer.
-- profile_reminder_dismissals hides a Home/Chats reminder until a newer gap arrives.

ALTER TABLE business_profiles
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS location_text TEXT,
  ADD COLUMN IF NOT EXISTS areas_served TEXT,
  ADD COLUMN IF NOT EXISTS offers_delivery BOOLEAN,
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS delivery_areas TEXT,
  ADD COLUMN IF NOT EXISTS payment_methods TEXT,
  ADD COLUMN IF NOT EXISTS tone TEXT,
  ADD COLUMN IF NOT EXISTS handover_when TEXT,
  ADD COLUMN IF NOT EXISTS profile_approved_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS knowledge_gaps (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  topic        TEXT NOT NULL,
  question     TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_knowledge_gaps_ws
  ON knowledge_gaps (workspace_id, topic, created_at DESC);

CREATE TABLE IF NOT EXISTS profile_reminder_dismissals (
  workspace_id  TEXT NOT NULL,
  topic         TEXT NOT NULL,
  dismissed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, topic)
);

ALTER TABLE knowledge_gaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_reminder_dismissals ENABLE ROW LEVEL SECURITY;
