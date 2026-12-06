-- ============================================================================
-- DIGIXNUSA - notification outbox (operational table)
--
-- Bukan bagian dari 34 tabel inti v1.2. Dipakai worker untuk mengirim email /
-- WhatsApp secara asynchronous dan retry-able.
-- ============================================================================

CREATE TABLE IF NOT EXISTS notification_outbox (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel         VARCHAR(20) NOT NULL CHECK (channel IN ('EMAIL', 'WHATSAPP')),
    recipient       VARCHAR(255) NOT NULL,
    template        VARCHAR(50) NOT NULL,
    subject         VARCHAR(255),
    body            TEXT NOT NULL,
    payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'CANCELLED')),
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    scheduled_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_notification_outbox_status
    ON notification_outbox (status, scheduled_at);

CREATE INDEX IF NOT EXISTS ix_notification_outbox_recipient
    ON notification_outbox (recipient, created_at DESC);

COMMENT ON TABLE notification_outbox IS 'Async email/WhatsApp delivery queue with retry support.';

-- Reuse the updated_at trigger helper when available.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'fn_set_updated_at') THEN
        DROP TRIGGER IF EXISTS trg_notification_outbox_updated_at ON notification_outbox;
        CREATE TRIGGER trg_notification_outbox_updated_at
            BEFORE UPDATE ON notification_outbox
            FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
    END IF;
END $$;
