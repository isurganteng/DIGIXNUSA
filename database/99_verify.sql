-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 99_verify.sql : installation verification
-- Exit code 1 (via RAISE EXCEPTION) when the 34 core tables are incomplete.
-- ============================================================================

\echo '== Extensions =='
SELECT e.extname, e.extversion
FROM pg_extension e
WHERE e.extname IN ('postgis', 'pgcrypto')
ORDER BY e.extname;

\echo '== Core tables =='
WITH expected (name) AS (
    VALUES
        ('markets'), ('market_floors'), ('market_maps'), ('market_units'),
        ('market_unit_geometries'),
        ('stores'), ('merchants'), ('store_merchants'),
        ('product_categories'), ('products'), ('product_images'),
        ('product_prices'), ('product_price_history'),
        ('users'), ('visitor_profiles'), ('user_auth_providers'),
        ('catalog_visits'), ('product_views'), ('marketing_consents'),
        ('purchase_verifications'), ('reviews'), ('review_images'),
        ('ordering_channels'), ('service_operators'),
        ('market_service_operators'), ('store_ordering_channels'), ('channel_clicks'),
        ('service_packages'), ('store_subscriptions'), ('subscription_invoices'),
        ('internet_service_packages'), ('store_internet_subscriptions'),
        ('internet_subscription_invoices'), ('store_internet_services')
)
SELECT
    (SELECT count(*) FROM expected)                       AS expected_tables,
    (SELECT count(*) FROM expected e
       JOIN information_schema.tables t
         ON t.table_schema = 'public' AND t.table_name = e.name) AS found_tables,
    (SELECT count(*) FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS public_tables;

\echo '== Missing tables (should be empty) =='
WITH expected (name) AS (
    VALUES
        ('markets'), ('market_floors'), ('market_maps'), ('market_units'),
        ('market_unit_geometries'),
        ('stores'), ('merchants'), ('store_merchants'),
        ('product_categories'), ('products'), ('product_images'),
        ('product_prices'), ('product_price_history'),
        ('users'), ('visitor_profiles'), ('user_auth_providers'),
        ('catalog_visits'), ('product_views'), ('marketing_consents'),
        ('purchase_verifications'), ('reviews'), ('review_images'),
        ('ordering_channels'), ('service_operators'),
        ('market_service_operators'), ('store_ordering_channels'), ('channel_clicks'),
        ('service_packages'), ('store_subscriptions'), ('subscription_invoices'),
        ('internet_service_packages'), ('store_internet_subscriptions'),
        ('internet_subscription_invoices'), ('store_internet_services')
)
SELECT e.name AS missing_table
FROM expected e
WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.tables t
    WHERE t.table_schema = 'public' AND t.table_name = e.name
);

\echo '== Object counts =='
SELECT
    (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public')        AS indexes,
    (SELECT count(*) FROM information_schema.table_constraints
      WHERE constraint_schema = 'public' AND constraint_type = 'CHECK')  AS check_constraints,
    (SELECT count(*) FROM information_schema.table_constraints
      WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY') AS foreign_keys,
    (SELECT count(*) FROM pg_trigger
      WHERE NOT tgisinternal)                                            AS triggers,
    (SELECT count(*) FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public')                                        AS functions;

\echo '== Spatial objects =='
SELECT f_table_name, f_geometry_column, srid, type
FROM geometry_columns
WHERE f_table_schema = 'public';

\echo '== Business-rule spot checks =='
SELECT
    (SELECT count(*) FROM product_price_history)                          AS price_history_rows,
    (SELECT count(*) FROM reviews WHERE moderation_status = 'APPROVED'
                                   AND published_at IS NOT NULL)          AS published_reviews,
    (SELECT count(*) FROM store_ordering_channels
      WHERE route_type = 'OPERATOR_JASTIP' AND operator_id IS NOT NULL)   AS jastip_routes,
    (SELECT count(*) FROM store_ordering_channels
      WHERE route_type = 'DIRECT_TO_STORE' AND operator_id IS NULL)       AS direct_routes;

\echo '== Result =='
DO $$
DECLARE
    v_missing TEXT;
BEGIN
    SELECT string_agg(e.name, ', ' ORDER BY e.name) INTO v_missing
    FROM (VALUES
        ('markets'), ('market_floors'), ('market_maps'), ('market_units'),
        ('market_unit_geometries'),
        ('stores'), ('merchants'), ('store_merchants'),
        ('product_categories'), ('products'), ('product_images'),
        ('product_prices'), ('product_price_history'),
        ('users'), ('visitor_profiles'), ('user_auth_providers'),
        ('catalog_visits'), ('product_views'), ('marketing_consents'),
        ('purchase_verifications'), ('reviews'), ('review_images'),
        ('ordering_channels'), ('service_operators'),
        ('market_service_operators'), ('store_ordering_channels'), ('channel_clicks'),
        ('service_packages'), ('store_subscriptions'), ('subscription_invoices'),
        ('internet_service_packages'), ('store_internet_subscriptions'),
        ('internet_subscription_invoices'), ('store_internet_services')
    ) AS e(name)
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.tables t
        WHERE t.table_schema = 'public' AND t.table_name = e.name
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Schema verification failed, missing tables: %', v_missing;
    END IF;
END $$;

\echo 'Schema verification OK: 34 core tables present.'
