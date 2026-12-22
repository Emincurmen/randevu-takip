-- Santral API v0.7.2 Integration Migration
-- Replaces Phase 2 placeholder tables with exact Section 5 schema.

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LINE_DISCONNECTED';

DROP TABLE IF EXISTS "AppointmentCallQueue";
DROP TABLE IF EXISTS "TenantCallIntegration";

DROP TYPE IF EXISTS "CallQueueStatus";
DROP TYPE IF EXISTS "CallProvider";
DROP TYPE IF EXISTS "CallScheduleMode";
DROP TYPE IF EXISTS "CallDispatchMode";

-- Bir satır = santralden istenen tek bir arama işi
CREATE TABLE IF NOT EXISTS call_jobs (
  id              bigserial PRIMARY KEY,
  firm_id         text NOT NULL,
  ref_type        text NOT NULL,
  ref_id          text NOT NULL,
  external_id     text NOT NULL,
  payload         jsonb NOT NULL,
  expires_at      timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'sent', 'done', 'error')),
  call_id         text,
  call_status     text,
  outcome         text,
  pressed_key     text,
  call_updated_at timestamptz,
  send_at         timestamptz NOT NULL DEFAULT now(),
  result          text,
  result_text     text,
  handled_at      timestamptz,
  error_code      text,
  error_message   text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (firm_id, external_id)
);

CREATE INDEX IF NOT EXISTS call_jobs_pending ON call_jobs (send_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS call_jobs_callback ON call_jobs (firm_id) WHERE result IN ('callback', 'reschedule') AND handled_at IS NULL;
CREATE INDEX IF NOT EXISTS call_jobs_open ON call_jobs (expires_at) WHERE status = 'sent';
CREATE INDEX IF NOT EXISTS call_jobs_ref ON call_jobs (firm_id, ref_type, ref_id);

-- Aynı webhook iki kez gelirse ikinci kez işlenmez
CREATE TABLE IF NOT EXISTS santral_events (
  event_id    text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now()
);

-- Kaçan olayları çekerken nerede kaldığımız
CREATE TABLE IF NOT EXISTS santral_state (
  id            int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_event_id text
);
INSERT INTO santral_state DEFAULT VALUES ON CONFLICT (id) DO NOTHING;

-- Firmanın arama senaryoları
CREATE TABLE IF NOT EXISTS call_scenarios (
  id         bigserial PRIMARY KEY,
  firm_id    text NOT NULL,
  name       text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  body       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS call_scenarios_default ON call_scenarios (firm_id) WHERE is_default;
CREATE INDEX IF NOT EXISTS call_scenarios_firm_id_idx ON call_scenarios (firm_id);

-- Randevu grubu hangi senaryoyla aranacağı (boşsa firmanın varsayılan senaryosu)
ALTER TABLE "AppointmentGroup"
  ADD COLUMN IF NOT EXISTS call_scenario_id bigint REFERENCES call_scenarios(id) ON DELETE SET NULL;

-- Kişi "bir daha arama" tuşladığında işaretlenir
ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS no_calls boolean NOT NULL DEFAULT false;
