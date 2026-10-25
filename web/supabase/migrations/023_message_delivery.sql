-- Delivery state for staff WhatsApp replies, and a once-per-escalation hold flag.
-- Additive only. Existing rows keep NULL, which means "not sent yet".

ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivery_status TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivery_error TEXT;

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS escalation_hold_sent_at TIMESTAMPTZ;
