-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- tests/constraint_tests.sql : business-rule regression tests
--
-- Runs inside a transaction and rolls back, so it is safe on a seeded DB.
-- Usage: psql -v ON_ERROR_STOP=1 -f tests/constraint_tests.sql
-- Any FAIL raises an exception and stops the run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Test helpers (session-local, removed by ROLLBACK)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.expect_error(
    p_name     TEXT,
    p_sql      TEXT,
    p_sqlstate TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE
    v_state TEXT;
    v_msg   TEXT;
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN others THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
        IF p_sqlstate IS NOT NULL AND v_state <> p_sqlstate THEN
            RAISE EXCEPTION 'FAIL [%] expected SQLSTATE %, got %: %',
                p_name, p_sqlstate, v_state, v_msg;
        END IF;
        RAISE NOTICE 'PASS [%] rejected with % (%)', p_name, v_state, v_msg;
        RETURN;
    END;

    RAISE EXCEPTION 'FAIL [%] statement was accepted, expected an error', p_name;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.expect_true(
    p_name      TEXT,
    p_condition BOOLEAN,
    p_detail    TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    IF p_condition IS NOT TRUE THEN
        RAISE EXCEPTION 'FAIL [%] %', p_name, COALESCE(p_detail, 'condition is not true');
    END IF;
    RAISE NOTICE 'PASS [%]', p_name;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Price rules
-- ----------------------------------------------------------------------------
SELECT pg_temp.expect_error(
    'negative price',
    $sql$ INSERT INTO product_prices (product_id, price_type, amount)
          SELECT product_id, 'SPECIAL', -1 FROM products LIMIT 1 $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'second active price of the same type',
    $sql$ INSERT INTO product_prices (product_id, price_type, amount)
          SELECT product_id, 'RETAIL', 1000 FROM products
          WHERE product_id = '0b0e6100-0000-4000-8000-000000000001' $sql$,
    '23505');

SELECT pg_temp.expect_error(
    'valid_to before valid_from',
    $sql$ INSERT INTO product_prices (product_id, price_type, amount, valid_from, valid_to)
          SELECT product_id, 'SPECIAL', 1000, now(), now() - INTERVAL '1 day'
          FROM products LIMIT 1 $sql$,
    '23514');

-- Price history is written automatically and is append-only.
DO $$
DECLARE
    v_before BIGINT;
    v_after  BIGINT;
BEGIN
    SELECT count(*) INTO v_before FROM product_price_history;
    UPDATE product_prices SET amount = amount + 1000
    WHERE price_id = '0b0e6300-0000-4000-8000-000000000003';
    SELECT count(*) INTO v_after FROM product_price_history;

    PERFORM pg_temp.expect_true(
        'price update writes history',
        v_after = v_before + 1,
        format('history rows: before=%s after=%s', v_before, v_after));
END $$;

SELECT pg_temp.expect_error(
    'price history update is blocked',
    $sql$ UPDATE product_price_history SET new_amount = 1 $sql$,
    'P0001');

SELECT pg_temp.expect_error(
    'price history delete is blocked',
    $sql$ DELETE FROM product_price_history $sql$,
    'P0001');

-- ----------------------------------------------------------------------------
-- 2. Review rules
-- ----------------------------------------------------------------------------
SELECT pg_temp.expect_error(
    'review with both targets',
    $sql$ INSERT INTO reviews (user_id, store_id, product_id, verification_id, rating)
          SELECT user_id, store_id, product_id, verification_id, 5
          FROM purchase_verifications
          WHERE verification_status = 'VERIFIED' LIMIT 1 $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'review with no target',
    $sql$ INSERT INTO reviews (user_id, verification_id, rating)
          SELECT user_id, verification_id, 5
          FROM purchase_verifications
          WHERE verification_status = 'VERIFIED' LIMIT 1 $sql$,
    '23514');

INSERT INTO purchase_verifications
    (verification_id, user_id, store_id, channel_id, verification_method,
     verification_status, external_order_ref)
VALUES
    ('0b0e8000-0000-4000-8000-0000000000ff', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', '0b0e0000-0000-4000-8000-000000000003',
     'MANUAL_ADMIN', 'PENDING', 'TEST-PENDING-01');

SELECT pg_temp.expect_error(
    'review of a pending verification',
    $sql$ INSERT INTO reviews (user_id, store_id, verification_id, rating)
          VALUES ('0b0e3000-0000-4000-8000-000000000003',
                  '0b0e5100-0000-4000-8000-000000000001',
                  '0b0e8000-0000-4000-8000-0000000000ff', 5) $sql$,
    'P0001');

SELECT pg_temp.expect_error(
    'review of another user''s verification',
    $sql$ INSERT INTO reviews (user_id, store_id, verification_id, rating)
          VALUES ('0b0e3000-0000-4000-8000-000000000002',
                  '0b0e5100-0000-4000-8000-000000000001',
                  '0b0e8000-0000-4000-8000-000000000001', 5) $sql$,
    'P0001');

SELECT pg_temp.expect_error(
    'review target does not match verification',
    $sql$ INSERT INTO reviews (user_id, product_id, verification_id, rating)
          VALUES ('0b0e3000-0000-4000-8000-000000000003',
                  '0b0e6100-0000-4000-8000-000000000002',
                  '0b0e8000-0000-4000-8000-000000000001', 5) $sql$,
    'P0001');

-- Moderation timestamp is managed by the trigger.
UPDATE reviews SET moderation_status = 'APPROVED'
WHERE review_id = '0b0e8100-0000-4000-8000-000000000001';

SELECT pg_temp.expect_true(
    'approved review gets published_at',
    (SELECT published_at IS NOT NULL FROM reviews
      WHERE review_id = '0b0e8100-0000-4000-8000-000000000001'));

-- ----------------------------------------------------------------------------
-- 3. WhatsApp routing rules
-- ----------------------------------------------------------------------------
SELECT pg_temp.expect_error(
    'DIRECT_TO_STORE with operator',
    $sql$ INSERT INTO store_ordering_channels
              (store_id, channel_id, operator_id, route_type, destination_number)
          VALUES ('0b0e5100-0000-4000-8000-000000000001',
                  '0b0e0000-0000-4000-8000-000000000001',
                  '0b0e7000-0000-4000-8000-000000000001',
                  'DIRECT_TO_STORE', '+6281200000001') $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'OPERATOR_JASTIP without operator',
    $sql$ INSERT INTO store_ordering_channels
              (store_id, channel_id, route_type, destination_number)
          VALUES ('0b0e5100-0000-4000-8000-000000000001',
                  '0b0e0000-0000-4000-8000-000000000001',
                  'OPERATOR_JASTIP', '+6281200000001') $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'invalid E.164 destination',
    $sql$ INSERT INTO store_ordering_channels
              (store_id, channel_id, route_type, destination_number)
          VALUES ('0b0e5100-0000-4000-8000-000000000001',
                  '0b0e0000-0000-4000-8000-000000000001',
                  'DIRECT_TO_STORE', '0812-0000-0001') $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'route_type on a non-WhatsApp channel',
    $sql$ INSERT INTO store_ordering_channels
              (store_id, channel_id, route_type, external_url)
          VALUES ('0b0e5100-0000-4000-8000-000000000001',
                  '0b0e0000-0000-4000-8000-000000000003',
                  'DIRECT_TO_STORE', 'https://shopee.co.id/dapur-bu-sari') $sql$,
    'P0001');

-- ----------------------------------------------------------------------------
-- 4. Spatial rules
-- ----------------------------------------------------------------------------
SELECT pg_temp.expect_error(
    'invalid (self-intersecting) polygon',
    $sql$ INSERT INTO market_unit_geometries (unit_id, map_id, boundary_geom)
          VALUES ('0b0e4300-0000-4000-8000-000000000002',
                  '0b0e4200-0000-4000-8000-000000000001',
                  ST_GeomFromText('POLYGON((0 0, 10 10, 10 0, 0 10, 0 0))', 0)) $sql$,
    'P0001');

SELECT pg_temp.expect_error(
    'geographic SRID on an indoor map',
    $sql$ INSERT INTO market_unit_geometries (unit_id, map_id, boundary_geom)
          VALUES ('0b0e4300-0000-4000-8000-000000000002',
                  '0b0e4200-0000-4000-8000-000000000001',
                  ST_GeomFromText('POLYGON((0 0, 1 0, 1 1, 0 0))', 4326)) $sql$,
    'P0001');

-- ----------------------------------------------------------------------------
-- 5. Cross-entity consistency
-- ----------------------------------------------------------------------------
INSERT INTO stores (store_id, market_id, store_name, slug, status)
VALUES ('0b0e5100-0000-4000-8000-0000000000ff',
        '0b0e4000-0000-4000-8000-000000000001', 'Test Store B', 'test-store-b', 'ACTIVE');

INSERT INTO products (product_id, store_id, product_name, status)
VALUES ('0b0e6100-0000-4000-8000-0000000000ff',
        '0b0e5100-0000-4000-8000-0000000000ff', 'Produk Toko B', 'ACTIVE');

SELECT pg_temp.expect_error(
    'verification product from another store',
    $sql$ INSERT INTO purchase_verifications
              (user_id, store_id, product_id, channel_id, verification_method)
          VALUES ('0b0e3000-0000-4000-8000-000000000003',
                  '0b0e5100-0000-4000-8000-000000000001',
                  '0b0e6100-0000-4000-8000-0000000000ff',
                  '0b0e0000-0000-4000-8000-000000000003',
                  'MANUAL_ADMIN') $sql$,
    'P0001');

INSERT INTO markets (market_id, name, slug, status)
VALUES ('0b0e4000-0000-4000-8000-0000000000ff', 'Market B', 'market-b', 'ACTIVE');
INSERT INTO market_floors (floor_id, market_id, floor_name)
VALUES ('0b0e4100-0000-4000-8000-0000000000ff',
        '0b0e4000-0000-4000-8000-0000000000ff', 'Lantai B');
INSERT INTO market_units (unit_id, floor_id, unit_code)
VALUES ('0b0e4300-0000-4000-8000-0000000000ff',
        '0b0e4100-0000-4000-8000-0000000000ff', 'B-01');

SELECT pg_temp.expect_error(
    'store unit from another market',
    $sql$ INSERT INTO stores (market_id, unit_id, store_name, slug)
          VALUES ('0b0e4000-0000-4000-8000-000000000001',
                  '0b0e4300-0000-4000-8000-0000000000ff',
                  'Wrong Market Store', 'wrong-market-store') $sql$,
    'P0001');

-- ----------------------------------------------------------------------------
-- 6. Billing rules
-- ----------------------------------------------------------------------------
SELECT pg_temp.expect_error(
    'invoice total mismatch',
    $sql$ INSERT INTO subscription_invoices
              (subscription_id, amount, tax_amount, total_amount, status)
          VALUES ('0b0e9000-0000-4000-8000-000000000001', 100000, 11000, 999999, 'DRAFT') $sql$,
    '23514');

SELECT pg_temp.expect_error(
    'internet service linked to catalog subscription',
    $sql$ INSERT INTO store_internet_services
              (store_id, internet_subscription_id, service_ref)
          VALUES ('0b0e5100-0000-4000-8000-000000000001',
                  '0b0e9000-0000-4000-8000-000000000001', 'BROKEN-REF-1') $sql$,
    '23503');

\echo '== All constraint tests passed =='
ROLLBACK;
