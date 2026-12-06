-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 10_migration_v1_1_to_v1_2.sql
--
-- Upgrades an existing v1.1 database to the v1.2 baseline (M01 - M07).
-- Safe to re-run: every step is guarded. A fresh v1.2 installation does not
-- need this file (database/01..04 already contain the final schema).
--
-- Policy for legacy reviews: v1.1 reviews have no purchase verification.
-- They are kept for audit but set to REJECTED and unpublished. verification_id
-- stays NULL until support re-verifies them. The NOT NULL constraint is only
-- applied automatically when no legacy rows remain.
-- ============================================================================

BEGIN;

-- M01 -----------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- M02 -----------------------------------------------------------------------
-- Separate internet subscription / billing.
CREATE TABLE IF NOT EXISTS internet_service_packages (
    internet_package_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_name        VARCHAR(120) NOT NULL,
    bandwidth_down_mbps NUMERIC(10,2) NOT NULL CHECK (bandwidth_down_mbps > 0),
    bandwidth_up_mbps   NUMERIC(10,2) NOT NULL CHECK (bandwidth_up_mbps > 0),
    price               NUMERIC(18,2) NOT NULL CHECK (price >= 0),
    billing_period      VARCHAR(20) NOT NULL
                        CHECK (billing_period IN ('MONTHLY', 'QUARTERLY', 'YEARLY')),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS store_internet_subscriptions (
    internet_subscription_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id                 UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    internet_package_id      UUID NOT NULL REFERENCES internet_service_packages (internet_package_id) ON DELETE RESTRICT,
    status                   VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                             CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')),
    start_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_at                   TIMESTAMPTZ,
    next_billing_at          TIMESTAMPTZ,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE SEQUENCE IF NOT EXISTS seq_internet_invoice;

CREATE TABLE IF NOT EXISTS internet_subscription_invoices (
    internet_invoice_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    internet_subscription_id UUID NOT NULL REFERENCES store_internet_subscriptions (internet_subscription_id) ON DELETE RESTRICT,
    invoice_number           VARCHAR(40) NOT NULL UNIQUE
                             DEFAULT ('INV-NET-' || to_char(now(), 'YYYYMM') || '-' ||
                                      lpad(nextval('seq_internet_invoice')::text, 6, '0')),
    amount                   NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    tax_amount               NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount             NUMERIC(18,2) NOT NULL CHECK (total_amount >= 0),
    status                   VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
                             CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'VOID', 'OVERDUE')),
    issued_at                TIMESTAMPTZ,
    due_at                   TIMESTAMPTZ,
    paid_at                  TIMESTAMPTZ,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (total_amount = amount + tax_amount)
);

-- M03 -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS market_unit_geometries (
    unit_geometry_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id          UUID NOT NULL REFERENCES market_units (unit_id) ON DELETE RESTRICT,
    map_id           UUID NOT NULL REFERENCES market_maps (map_id) ON DELETE RESTRICT,
    boundary_geom    GEOMETRY(POLYGON, 0) NOT NULL,
    valid_from       TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_to         TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);

-- M04 -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_verifications (
    verification_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    store_id            UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    product_id          UUID REFERENCES products (product_id) ON DELETE RESTRICT,
    channel_id          UUID NOT NULL REFERENCES ordering_channels (channel_id) ON DELETE RESTRICT,
    external_order_ref  VARCHAR(120),
    verification_method VARCHAR(30) NOT NULL DEFAULT 'MANUAL_ADMIN'
                        CHECK (verification_method IN ('API', 'OPERATOR_CONFIRMATION', 'MANUAL_ADMIN')),
    proof_reference     TEXT,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                        CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    verified_by         UUID REFERENCES users (user_id) ON DELETE RESTRICT,
    verified_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (verified_by IS NULL OR verified_at IS NOT NULL)
);

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS verification_id UUID;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS moderated_by   UUID;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS moderated_at   TIMESTAMPTZ;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS moderation_notes TEXT;

-- Legacy reviews are unverifiable: reject and unpublish, keep for audit.
UPDATE reviews
SET moderation_status = 'REJECTED',
    published_at      = NULL
WHERE verification_id IS NULL
  AND moderation_status <> 'REJECTED';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'reviews_verification_id_fkey'
          AND conrelid = 'reviews'::regclass
    ) THEN
        ALTER TABLE reviews
            ADD CONSTRAINT reviews_verification_id_fkey
            FOREIGN KEY (verification_id) REFERENCES purchase_verifications (verification_id)
            ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'reviews_moderated_by_fkey'
          AND conrelid = 'reviews'::regclass
    ) THEN
        ALTER TABLE reviews
            ADD CONSTRAINT reviews_moderated_by_fkey
            FOREIGN KEY (moderated_by) REFERENCES users (user_id)
            ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM reviews WHERE verification_id IS NULL) THEN
        ALTER TABLE reviews ALTER COLUMN verification_id SET NOT NULL;
    ELSE
        RAISE NOTICE 'Legacy reviews without verification remain; verification_id stays nullable until resolved.';
    END IF;
END $$;

-- M05 -----------------------------------------------------------------------
-- store_internet_services must point at store_internet_subscriptions, not at
-- the catalog store_subscriptions.
ALTER TABLE store_internet_services
    ADD COLUMN IF NOT EXISTS internet_subscription_id UUID;

DO $$
DECLARE
    r RECORD;
BEGIN
    -- Drop any FK from store_internet_services to store_subscriptions.
    FOR r IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_class f ON f.oid = c.confrelid
        WHERE t.relname = 'store_internet_services'
          AND f.relname = 'store_subscriptions'
          AND c.contype = 'f'
    LOOP
        EXECUTE format('ALTER TABLE store_internet_services DROP CONSTRAINT %I', r.conname);
        RAISE NOTICE 'Dropped legacy FK % on store_internet_services', r.conname;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'store_internet_services_internet_subscription_id_fkey'
          AND conrelid = 'store_internet_services'::regclass
    ) THEN
        ALTER TABLE store_internet_services
            ADD CONSTRAINT store_internet_services_internet_subscription_id_fkey
            FOREIGN KEY (internet_subscription_id)
            REFERENCES store_internet_subscriptions (internet_subscription_id)
            ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM store_internet_services WHERE internet_subscription_id IS NULL) THEN
        ALTER TABLE store_internet_services ALTER COLUMN internet_subscription_id SET NOT NULL;
    END IF;
END $$;

-- M06 -----------------------------------------------------------------------
ALTER TABLE store_ordering_channels ADD COLUMN IF NOT EXISTS route_type         VARCHAR(30);
ALTER TABLE store_ordering_channels ADD COLUMN IF NOT EXISTS operator_id        UUID;
ALTER TABLE store_ordering_channels ADD COLUMN IF NOT EXISTS bot_flow_code      VARCHAR(50);
ALTER TABLE store_ordering_channels ADD COLUMN IF NOT EXISTS destination_number VARCHAR(20);
ALTER TABLE store_ordering_channels ADD COLUMN IF NOT EXISTS priority           INTEGER DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'store_ordering_channels_route_type_check'
          AND conrelid = 'store_ordering_channels'::regclass
    ) THEN
        ALTER TABLE store_ordering_channels
            ADD CONSTRAINT store_ordering_channels_route_type_check
            CHECK (route_type IS NULL OR route_type IN ('DIRECT_TO_STORE', 'OPERATOR_JASTIP'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'store_ordering_channels_destination_number_check'
          AND conrelid = 'store_ordering_channels'::regclass
    ) THEN
        ALTER TABLE store_ordering_channels
            ADD CONSTRAINT store_ordering_channels_destination_number_check
            CHECK (destination_number IS NULL OR destination_number ~ '^\+[1-9][0-9]{7,14}$');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'store_ordering_channels_operator_fkey'
          AND conrelid = 'store_ordering_channels'::regclass
    ) THEN
        ALTER TABLE store_ordering_channels
            ADD CONSTRAINT store_ordering_channels_operator_fkey
            FOREIGN KEY (operator_id) REFERENCES service_operators (operator_id)
            ON DELETE RESTRICT;
    END IF;
END $$;

ALTER TABLE store_ordering_channels ALTER COLUMN priority SET DEFAULT 0;

-- M07 -----------------------------------------------------------------------
-- Master data for the new channel model (demo data is not migrated).
INSERT INTO ordering_channels (channel_code, channel_name, channel_type)
VALUES
    ('WA_BOT',    'WhatsApp DIGIXNUSA', 'WHATSAPP_BOT'),
    ('MARKETARA', 'MARKETARA',          'MARKETARA'),
    ('SHOPEE',    'Shopee',             'MARKETPLACE'),
    ('TOKOPEDIA', 'Tokopedia',          'MARKETPLACE'),
    ('DIRECT',    'Direct Contact',     'DIRECT')
ON CONFLICT (channel_code) DO NOTHING;

\echo 'Migration v1.1 -> v1.2 applied. Run database/02_constraints_indexes.sql and 99_verify.sql next.'
\echo 'NOTE: legacy reviews without verification must be re-verified before verification_id can be NOT NULL.'

COMMIT;
