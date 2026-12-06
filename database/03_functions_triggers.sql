-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 03_functions_triggers.sql : validation & audit triggers
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Helper: actor for audit columns, supplied by the application per request
-- (SET LOCAL app.user_id = '<uuid>'). Never required, always optional.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v TEXT := current_setting('app.user_id', TRUE);
BEGIN
    IF v IS NULL OR v = '' THEN
        RETURN NULL;
    END IF;
    RETURN v::uuid;
EXCEPTION WHEN others THEN
    RETURN NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- Maintain updated_at on every table that has the column.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT c.table_name
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema
         AND t.table_name   = c.table_name
        WHERE c.table_schema = 'public'
          AND c.column_name  = 'updated_at'
          AND t.table_type   = 'BASE TABLE'
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', r.table_name, r.table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I
             FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at()',
            r.table_name, r.table_name);
    END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- Product price history: append-only audit of every price change.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_product_price_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO product_price_history
            (product_id, price_id, price_type, old_amount, new_amount, changed_by, changed_at)
        VALUES
            (NEW.product_id, NEW.price_id, NEW.price_type, NULL, NEW.amount, app_current_user_id(), now());
        RETURN NEW;
    END IF;

    IF NEW.amount IS DISTINCT FROM OLD.amount
       OR NEW.price_type IS DISTINCT FROM OLD.price_type
       OR NEW.currency IS DISTINCT FROM OLD.currency THEN
        INSERT INTO product_price_history
            (product_id, price_id, price_type, old_amount, new_amount, changed_by, changed_at)
        VALUES
            (NEW.product_id, NEW.price_id, NEW.price_type, OLD.amount, NEW.amount, app_current_user_id(), now());
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_prices_history
    AFTER INSERT OR UPDATE ON product_prices
    FOR EACH ROW EXECUTE FUNCTION fn_product_price_history();

CREATE OR REPLACE FUNCTION fn_product_price_history_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'product_price_history is append-only; % is not allowed', TG_OP;
END;
$$;

CREATE TRIGGER trg_product_price_history_immutable
    BEFORE UPDATE OR DELETE ON product_price_history
    FOR EACH ROW EXECUTE FUNCTION fn_product_price_history_immutable();

-- ----------------------------------------------------------------------------
-- A store unit must belong to the store's market.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_store_unit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_market UUID;
BEGIN
    IF NEW.unit_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT f.market_id INTO v_market
    FROM market_units u
    JOIN market_floors f ON f.floor_id = u.floor_id
    WHERE u.unit_id = NEW.unit_id;

    IF v_market IS NULL THEN
        RAISE EXCEPTION 'unit % does not exist', NEW.unit_id;
    END IF;

    IF v_market <> NEW.market_id THEN
        RAISE EXCEPTION 'unit % belongs to market %, not to store market %',
            NEW.unit_id, v_market, NEW.market_id;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_stores_validate_unit
    BEFORE INSERT OR UPDATE OF unit_id, market_id ON stores
    FOR EACH ROW EXECUTE FUNCTION fn_validate_store_unit();

-- ----------------------------------------------------------------------------
-- Kiosk geometry: valid polygon in cartesian SRID 0.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_unit_geometry()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF ST_SRID(NEW.boundary_geom) <> 0 THEN
        RAISE EXCEPTION 'boundary_geom must use SRID 0 (cartesian floor-plan space), got %',
            ST_SRID(NEW.boundary_geom);
    END IF;

    IF GeometryType(NEW.boundary_geom) <> 'POLYGON' THEN
        RAISE EXCEPTION 'boundary_geom must be a POLYGON, got %',
            GeometryType(NEW.boundary_geom);
    END IF;

    IF NOT ST_IsValid(NEW.boundary_geom) THEN
        RAISE EXCEPTION 'boundary_geom is not a valid polygon: %',
            ST_IsValidReason(NEW.boundary_geom);
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_market_unit_geometries_validate
    BEFORE INSERT OR UPDATE OF boundary_geom ON market_unit_geometries
    FOR EACH ROW EXECUTE FUNCTION fn_validate_unit_geometry();

-- ----------------------------------------------------------------------------
-- Purchase verification: a product reference must belong to the store.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_purchase_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_store UUID;
BEGIN
    IF NEW.verification_status = 'VERIFIED' AND NEW.verified_at IS NULL THEN
        NEW.verified_at := now();
    END IF;

    IF NEW.product_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT store_id INTO v_store FROM products WHERE product_id = NEW.product_id;

    IF v_store IS NULL THEN
        RAISE EXCEPTION 'product % does not exist', NEW.product_id;
    END IF;

    IF v_store <> NEW.store_id THEN
        RAISE EXCEPTION 'product % belongs to store %, not to verification store %',
            NEW.product_id, v_store, NEW.store_id;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_purchase_verifications_validate
    BEFORE INSERT OR UPDATE ON purchase_verifications
    FOR EACH ROW EXECUTE FUNCTION fn_validate_purchase_verification();

-- ----------------------------------------------------------------------------
-- Reviews: verified buyer, matching target, moderation metadata.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_review()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v purchase_verifications%ROWTYPE;
BEGIN
    SELECT * INTO v
    FROM purchase_verifications
    WHERE verification_id = NEW.verification_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'purchase verification % does not exist', NEW.verification_id;
    END IF;

    IF v.verification_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'review requires a VERIFIED purchase, verification % is %',
            v.verification_id, v.verification_status;
    END IF;

    IF v.user_id <> NEW.user_id THEN
        RAISE EXCEPTION 'verification % belongs to another user', v.verification_id;
    END IF;

    IF NEW.store_id IS NOT NULL AND v.store_id <> NEW.store_id THEN
        RAISE EXCEPTION 'verification % is for store %, not %',
            v.verification_id, v.store_id, NEW.store_id;
    END IF;

    IF NEW.product_id IS NOT NULL AND v.product_id IS DISTINCT FROM NEW.product_id THEN
        RAISE EXCEPTION 'verification % is not for product %',
            v.verification_id, NEW.product_id;
    END IF;

    -- Moderation metadata.
    IF NEW.moderation_status = 'APPROVED' THEN
        NEW.published_at := COALESCE(NEW.published_at, now());
    ELSE
        NEW.published_at := NULL;
    END IF;

    IF NEW.moderated_by IS NOT NULL AND NEW.moderated_at IS NULL THEN
        NEW.moderated_at := now();
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_reviews_validate
    BEFORE INSERT OR UPDATE ON reviews
    FOR EACH ROW EXECUTE FUNCTION fn_validate_review();

-- ----------------------------------------------------------------------------
-- WhatsApp routing: only WHATSAPP_BOT channels use route_type / bot_flow_code.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_store_channel()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_type VARCHAR(30);
BEGIN
    SELECT channel_type INTO v_type
    FROM ordering_channels
    WHERE channel_id = NEW.channel_id;

    IF v_type = 'WHATSAPP_BOT' AND NEW.route_type IS NULL THEN
        RAISE EXCEPTION 'route_type is required for a WHATSAPP_BOT channel';
    END IF;

    IF v_type <> 'WHATSAPP_BOT' AND NEW.route_type IS NOT NULL THEN
        RAISE EXCEPTION 'route_type is only valid for WHATSAPP_BOT channels, channel is %', v_type;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_store_ordering_channels_validate
    BEFORE INSERT OR UPDATE ON store_ordering_channels
    FOR EACH ROW EXECUTE FUNCTION fn_validate_store_channel();

COMMIT;
