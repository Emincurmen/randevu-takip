-- İptali istenen ama santrale henüz iletilemeyen aramalar. Santral ulaşılır olunca yeniden denenir.
ALTER TABLE call_jobs
  ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz;

CREATE INDEX IF NOT EXISTS call_jobs_cancel ON call_jobs (cancel_requested_at)
  WHERE status = 'sent' AND cancel_requested_at IS NOT NULL;
