-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 01_tables.sql : 34 core tables
--
-- Conventions
--   * Primary keys        : UUID, default gen_random_uuid()
--   * Money               : NUMERIC(18,2)
--   * Timestamps          : TIMESTAMPTZ (stored in UTC)
--   * Soft delete         : deleted_at on referenced master data
--   * Enumerations        : VARCHAR + CHECK (extensible without ALTER TYPE)
--   * Spatial             : GEOMETRY(POLYGON, 0) cartesian floor-plan space
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Invoice number sequences (used by invoice tables)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS seq_catalog_invoice;
CREATE SEQUENCE IF NOT EXISTS seq_internet_invoice;

-- ============================================================================
-- DB-04  USER & VISITOR
-- ============================================================================

CREATE TABLE users (
    user_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             VARCHAR(255) NOT NULL,
    password_hash     TEXT,
    full_name         VARCHAR(150),
    role              VARCHAR(20)  NOT NULL DEFAULT 'VISITOR'
                      CHECK (role IN ('ADMIN', 'MERCHANT', 'VISITOR', 'OPERATOR')),
    status            VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE'
                      CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    email_verified_at TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    deleted_at        TIMESTAMPTZ
);

CREATE UNIQUE INDEX ux_users_email_lower ON users (lower(email));

CREATE TABLE visitor_profiles (
    visitor_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL UNIQUE REFERENCES users (user_id) ON DELETE RESTRICT,
    phone_number       VARCHAR(20),
    phone_verified_at  TIMESTAMPTZ,
    display_name       VARCHAR(120),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_auth_providers (
    auth_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    provider         VARCHAR(30)  NOT NULL,
    provider_subject VARCHAR(255) NOT NULL,
    linked_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_subject),
    UNIQUE (user_id, provider)
);

CREATE TABLE marketing_consents (
    consent_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    channel              VARCHAR(20) NOT NULL
                         CHECK (channel IN ('WHATSAPP', 'EMAIL', 'SMS')),
    consent_status       VARCHAR(20) NOT NULL DEFAULT 'GRANTED'
                         CHECK (consent_status IN ('GRANTED', 'REVOKED')),
    consent_text_version VARCHAR(30),
    consented_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at           TIMESTAMPTZ,
    source               VARCHAR(50),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- DB-01  MARKET & SPATIAL
-- ============================================================================

CREATE TABLE markets (
    market_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(150) NOT NULL,
    slug       VARCHAR(160) NOT NULL UNIQUE,
    address    TEXT,
    city       VARCHAR(100),
    province   VARCHAR(100),
    status     VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
               CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE market_floors (
    floor_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id   UUID NOT NULL REFERENCES markets (market_id) ON DELETE RESTRICT,
    floor_name  VARCHAR(100) NOT NULL,
    level_no    INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (market_id, floor_name)
);

CREATE TABLE market_maps (
    map_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_id          UUID NOT NULL REFERENCES market_floors (floor_id) ON DELETE RESTRICT,
    map_name          VARCHAR(150),
    map_version       VARCHAR(50)  NOT NULL,
    map_asset_url     TEXT,
    coordinate_system VARCHAR(50)  NOT NULL DEFAULT 'CARTESIAN_PIXEL',
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (floor_id, map_version)
);

CREATE TABLE market_units (
    unit_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_id   UUID NOT NULL REFERENCES market_floors (floor_id) ON DELETE RESTRICT,
    unit_code  VARCHAR(50) NOT NULL,
    unit_name  VARCHAR(150),
    unit_type  VARCHAR(30) NOT NULL DEFAULT 'KIOS'
               CHECK (unit_type IN ('KIOS', 'LOS', 'COUNTER', 'BOOTH', 'OTHER')),
    area_sqm   NUMERIC(10,2) CHECK (area_sqm IS NULL OR area_sqm >= 0),
    status     VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
               CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'INACTIVE')),
    -- Legacy optional rectangular coordinates, kept for non-polygon maps.
    x          NUMERIC(12,2),
    y          NUMERIC(12,2),
    width      NUMERIC(12,2),
    height     NUMERIC(12,2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (floor_id, unit_code)
);

CREATE TABLE market_unit_geometries (
    unit_geometry_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id          UUID NOT NULL REFERENCES market_units (unit_id) ON DELETE RESTRICT,
    map_id           UUID NOT NULL REFERENCES market_maps (map_id) ON DELETE RESTRICT,
    -- SRID 0 = cartesian (pixel/floor-plan) space, not a geographic CRS.
    boundary_geom    GEOMETRY(POLYGON, 0) NOT NULL,
    valid_from       TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_to         TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);

-- ============================================================================
-- DB-02  STORE & MERCHANT
-- ============================================================================

CREATE TABLE merchants (
    merchant_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL UNIQUE REFERENCES users (user_id) ON DELETE RESTRICT,
    merchant_name   VARCHAR(150) NOT NULL,
    phone_number    VARCHAR(20),
    identity_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (identity_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stores (
    store_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id    UUID NOT NULL REFERENCES markets (market_id) ON DELETE RESTRICT,
    unit_id      UUID REFERENCES market_units (unit_id) ON DELETE RESTRICT,
    store_name   VARCHAR(150) NOT NULL,
    slug         VARCHAR(180) NOT NULL UNIQUE,
    description  TEXT,
    logo_url     TEXT,
    status       VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
                 CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED')),
    published_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at   TIMESTAMPTZ
);

CREATE TABLE store_merchants (
    store_merchant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id          UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    merchant_id       UUID NOT NULL REFERENCES merchants (merchant_id) ON DELETE RESTRICT,
    role              VARCHAR(20) NOT NULL DEFAULT 'OWNER'
                      CHECK (role IN ('OWNER', 'MANAGER', 'STAFF')),
    is_primary        BOOLEAN NOT NULL DEFAULT FALSE,
    start_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_at            TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at IS NULL OR end_at > start_at)
);

-- ============================================================================
-- DB-03  PRODUCT CATALOG
-- ============================================================================

CREATE TABLE product_categories (
    category_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_category_id UUID REFERENCES product_categories (category_id) ON DELETE RESTRICT,
    category_name      VARCHAR(150) NOT NULL,
    slug               VARCHAR(160) NOT NULL UNIQUE,
    status             VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                       CHECK (status IN ('ACTIVE', 'INACTIVE')),
    sort_order         INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at         TIMESTAMPTZ,
    CHECK (parent_category_id IS NULL OR parent_category_id <> category_id)
);

CREATE TABLE products (
    product_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id     UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    category_id  UUID REFERENCES product_categories (category_id) ON DELETE RESTRICT,
    sku          VARCHAR(64),
    product_name VARCHAR(200) NOT NULL,
    description  TEXT,
    unit         VARCHAR(30),
    status       VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
                 CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at   TIMESTAMPTZ,
    UNIQUE (store_id, sku)
);

CREATE TABLE product_images (
    image_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products (product_id) ON DELETE CASCADE,
    image_url  TEXT NOT NULL,
    alt_text   VARCHAR(255),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE product_prices (
    price_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id       UUID NOT NULL REFERENCES products (product_id) ON DELETE RESTRICT,
    price_type       VARCHAR(20) NOT NULL
                     CHECK (price_type IN ('RETAIL', 'WHOLESALE', 'PROMO', 'SPECIAL')),
    amount           NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    currency         CHAR(3) NOT NULL DEFAULT 'IDR',
    minimum_quantity NUMERIC(12,2) NOT NULL DEFAULT 1 CHECK (minimum_quantity > 0),
    valid_from       TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_to         TIMESTAMPTZ,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);

CREATE TABLE product_price_history (
    history_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products (product_id) ON DELETE RESTRICT,
    price_id   UUID REFERENCES product_prices (price_id) ON DELETE RESTRICT,
    price_type VARCHAR(20) NOT NULL
               CHECK (price_type IN ('RETAIL', 'WHOLESALE', 'PROMO', 'SPECIAL')),
    old_amount NUMERIC(18,2) CHECK (old_amount IS NULL OR old_amount >= 0),
    new_amount NUMERIC(18,2) NOT NULL CHECK (new_amount >= 0),
    changed_by UUID REFERENCES users (user_id) ON DELETE RESTRICT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- DB-06  ORDERING CHANNELS
-- ============================================================================

CREATE TABLE ordering_channels (
    channel_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_code VARCHAR(50) NOT NULL UNIQUE,
    channel_name VARCHAR(100) NOT NULL,
    channel_type VARCHAR(30) NOT NULL
                 CHECK (channel_type IN ('WHATSAPP_BOT', 'MARKETPLACE', 'MARKETARA', 'DIRECT', 'OTHER')),
    status       VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                 CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE service_operators (
    operator_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_name VARCHAR(150) NOT NULL,
    operator_type VARCHAR(30) NOT NULL DEFAULT 'JASTIP'
                  CHECK (operator_type IN ('JASTIP', 'MARKET', 'THIRD_PARTY', 'OTHER')),
    contact_name  VARCHAR(120),
    contact_phone VARCHAR(20),
    status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE market_service_operators (
    market_operator_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id          UUID NOT NULL REFERENCES markets (market_id) ON DELETE RESTRICT,
    operator_id        UUID NOT NULL REFERENCES service_operators (operator_id) ON DELETE RESTRICT,
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    start_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_at             TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE TABLE store_ordering_channels (
    store_channel_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id           UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    channel_id         UUID NOT NULL REFERENCES ordering_channels (channel_id) ON DELETE RESTRICT,
    operator_id        UUID REFERENCES service_operators (operator_id) ON DELETE RESTRICT,
    route_type         VARCHAR(30)
                       CHECK (route_type IS NULL OR route_type IN ('DIRECT_TO_STORE', 'OPERATOR_JASTIP')),
    bot_flow_code      VARCHAR(50),
    destination_number VARCHAR(20)
                       CHECK (destination_number IS NULL OR destination_number ~ '^\+[1-9][0-9]{7,14}$'),
    external_url       TEXT,
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    priority           INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- OPERATOR_JASTIP requires an operator; DIRECT_TO_STORE must not.
    CHECK (route_type IS DISTINCT FROM 'OPERATOR_JASTIP' OR operator_id IS NOT NULL),
    CHECK (route_type IS DISTINCT FROM 'DIRECT_TO_STORE' OR operator_id IS NULL)
);

-- ============================================================================
-- DB-05  PURCHASE VERIFICATION & REVIEW
-- ============================================================================

CREATE TABLE purchase_verifications (
    verification_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    store_id             UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    product_id           UUID REFERENCES products (product_id) ON DELETE RESTRICT,
    channel_id           UUID NOT NULL REFERENCES ordering_channels (channel_id) ON DELETE RESTRICT,
    external_order_ref   VARCHAR(120),
    verification_method  VARCHAR(30) NOT NULL DEFAULT 'MANUAL_ADMIN'
                         CHECK (verification_method IN ('API', 'OPERATOR_CONFIRMATION', 'MANUAL_ADMIN')),
    proof_reference      TEXT,
    verification_status  VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                         CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    verified_by          UUID REFERENCES users (user_id) ON DELETE RESTRICT,
    verified_at          TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (verified_by IS NULL OR verified_at IS NOT NULL)
);

CREATE TABLE reviews (
    review_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    store_id          UUID REFERENCES stores (store_id) ON DELETE RESTRICT,
    product_id        UUID REFERENCES products (product_id) ON DELETE RESTRICT,
    verification_id   UUID NOT NULL REFERENCES purchase_verifications (verification_id) ON DELETE RESTRICT,
    rating            SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text       TEXT,
    moderation_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                      CHECK (moderation_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    moderated_by      UUID REFERENCES users (user_id) ON DELETE RESTRICT,
    moderated_at      TIMESTAMPTZ,
    moderation_notes  TEXT,
    published_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Exactly one target: store XOR product.
    CHECK ((store_id IS NOT NULL)::int + (product_id IS NOT NULL)::int = 1),
    CHECK (moderated_by IS NULL OR moderated_at IS NOT NULL)
);

CREATE TABLE review_images (
    review_image_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id       UUID NOT NULL REFERENCES reviews (review_id) ON DELETE CASCADE,
    image_url       TEXT NOT NULL,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- ANALYTICS (visitor events)
-- ============================================================================

CREATE TABLE catalog_visits (
    visit_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID REFERENCES users (user_id) ON DELETE SET NULL,
    store_id   UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    session_id VARCHAR(100),
    source     VARCHAR(50),
    visited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE product_views (
    view_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID REFERENCES users (user_id) ON DELETE SET NULL,
    product_id UUID NOT NULL REFERENCES products (product_id) ON DELETE RESTRICT,
    session_id VARCHAR(100),
    viewed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE channel_clicks (
    click_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_channel_id UUID NOT NULL REFERENCES store_ordering_channels (store_channel_id) ON DELETE RESTRICT,
    user_id          UUID REFERENCES users (user_id) ON DELETE SET NULL,
    session_id       VARCHAR(100),
    clicked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    referrer         TEXT
);

-- ============================================================================
-- DB-07  CATALOG SUBSCRIPTION
-- ============================================================================

CREATE TABLE service_packages (
    package_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_name  VARCHAR(120) NOT NULL,
    billing_period VARCHAR(20) NOT NULL
                   CHECK (billing_period IN ('MONTHLY', 'QUARTERLY', 'YEARLY')),
    price         NUMERIC(18,2) NOT NULL CHECK (price >= 0),
    product_limit INTEGER CHECK (product_limit IS NULL OR product_limit >= 0),
    image_limit   INTEGER CHECK (image_limit IS NULL OR image_limit >= 0),
    features      JSONB NOT NULL DEFAULT '{}'::jsonb,
    setup_fee     NUMERIC(18,2) CHECK (setup_fee IS NULL OR setup_fee >= 0),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at    TIMESTAMPTZ
);

CREATE TABLE store_subscriptions (
    subscription_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id        UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    package_id      UUID NOT NULL REFERENCES service_packages (package_id) ON DELETE RESTRICT,
    status          VARCHAR(20) NOT NULL DEFAULT 'TRIAL'
                    CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')),
    start_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_at          TIMESTAMPTZ,
    next_billing_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE TABLE subscription_invoices (
    invoice_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID NOT NULL REFERENCES store_subscriptions (subscription_id) ON DELETE RESTRICT,
    invoice_number VARCHAR(40) NOT NULL UNIQUE
                   DEFAULT ('INV-CAT-' || to_char(now(), 'YYYYMM') || '-' ||
                            lpad(nextval('seq_catalog_invoice')::text, 6, '0')),
    amount         NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    tax_amount     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount   NUMERIC(18,2) NOT NULL CHECK (total_amount >= 0),
    status         VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
                   CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'VOID', 'OVERDUE')),
    issued_at      TIMESTAMPTZ,
    due_at         TIMESTAMPTZ,
    paid_at        TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (total_amount = amount + tax_amount)
);

-- ============================================================================
-- DB-08  INTERNET SUBSCRIPTION
-- ============================================================================

CREATE TABLE internet_service_packages (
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

CREATE TABLE store_internet_subscriptions (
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

CREATE TABLE internet_subscription_invoices (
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

CREATE TABLE store_internet_services (
    internet_service_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id                 UUID NOT NULL REFERENCES stores (store_id) ON DELETE RESTRICT,
    internet_subscription_id UUID NOT NULL REFERENCES store_internet_subscriptions (internet_subscription_id) ON DELETE RESTRICT,
    service_ref              VARCHAR(100) NOT NULL UNIQUE,
    installation_address     TEXT,
    installed_at             TIMESTAMPTZ,
    activated_at             TIMESTAMPTZ,
    service_status           VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                             CHECK (service_status IN ('PENDING', 'INSTALLED', 'ACTIVE', 'SUSPENDED', 'TERMINATED')),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- Documentation comments
-- ============================================================================
COMMENT ON TABLE market_unit_geometries IS 'Kiosk boundary polygons bound to a unit and a map version. SRID 0 = cartesian floor-plan coordinates.';
COMMENT ON COLUMN product_prices.price_type IS 'RETAIL | WHOLESALE | PROMO | SPECIAL';
COMMENT ON TABLE product_price_history IS 'Append-only audit trail for product price changes (section 7 of the v1.2 design).';
COMMENT ON TABLE purchase_verifications IS 'External purchase proof. Only VERIFIED rows may back a review.';
COMMENT ON TABLE reviews IS 'Verified-buyer reviews. Requires verification_status = VERIFIED and moderation_status = APPROVED to be public.';
COMMENT ON TABLE store_ordering_channels IS 'Store-level ordering routes. OPERATOR_JASTIP requires operator_id; DIRECT_TO_STORE forbids it.';
COMMENT ON COLUMN store_internet_services.internet_subscription_id IS 'Points to store_internet_subscriptions (never to catalog store_subscriptions).';

COMMIT;
