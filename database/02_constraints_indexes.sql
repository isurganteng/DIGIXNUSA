-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 02_constraints_indexes.sql : business uniqueness + performance indexes
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Business uniqueness that cannot be expressed as a plain UNIQUE constraint
-- ----------------------------------------------------------------------------

-- One active merchant relation per (store, merchant); only one primary owner.
CREATE UNIQUE INDEX ux_store_merchants_active
    ON store_merchants (store_id, merchant_id)
    WHERE end_at IS NULL;

CREATE UNIQUE INDEX ux_store_merchants_primary
    ON store_merchants (store_id)
    WHERE is_primary AND end_at IS NULL;

-- Only one primary image per product.
CREATE UNIQUE INDEX ux_product_images_primary
    ON product_images (product_id)
    WHERE is_primary;

-- One active price row per (product, price type).
CREATE UNIQUE INDEX ux_product_prices_active_type
    ON product_prices (product_id, price_type)
    WHERE is_active;

-- External order reference is unique per channel when present.
CREATE UNIQUE INDEX ux_purchase_verifications_channel_ref
    ON purchase_verifications (channel_id, external_order_ref)
    WHERE external_order_ref IS NOT NULL;

-- Active operator assignment is unique per market.
CREATE UNIQUE INDEX ux_market_service_operators_active
    ON market_service_operators (market_id, operator_id)
    WHERE is_active;

-- One active route per (store, channel, operator). NULL operator is normalised
-- through the sentinel UUID so DIRECT_TO_STORE rows do not duplicate.
CREATE UNIQUE INDEX ux_store_ordering_channels_route
    ON store_ordering_channels (
        store_id,
        channel_id,
        route_type,
        COALESCE(operator_id, '00000000-0000-0000-0000-000000000000'::uuid)
    )
    WHERE is_active;

-- ----------------------------------------------------------------------------
-- Foreign-key indexes
-- ----------------------------------------------------------------------------
CREATE INDEX ix_market_floors_market             ON market_floors (market_id);
CREATE INDEX ix_market_maps_floor                ON market_maps (floor_id);
CREATE INDEX ix_market_units_floor               ON market_units (floor_id);
CREATE INDEX ix_market_unit_geometries_unit      ON market_unit_geometries (unit_id);
CREATE INDEX ix_market_unit_geometries_map       ON market_unit_geometries (map_id);

CREATE INDEX ix_stores_market_status             ON stores (market_id, status);
CREATE INDEX ix_stores_unit                      ON stores (unit_id) WHERE unit_id IS NOT NULL;
CREATE INDEX ix_store_merchants_store            ON store_merchants (store_id);
CREATE INDEX ix_store_merchants_merchant         ON store_merchants (merchant_id);

CREATE INDEX ix_product_categories_parent        ON product_categories (parent_category_id);
CREATE INDEX ix_products_store_status            ON products (store_id, status);
CREATE INDEX ix_products_category_status         ON products (category_id, status);
CREATE INDEX ix_product_images_product           ON product_images (product_id);
CREATE INDEX ix_product_prices_lookup            ON product_prices (product_id, price_type, is_active);
CREATE INDEX ix_product_prices_validity          ON product_prices (valid_from, valid_to);
CREATE INDEX ix_product_price_history_product    ON product_price_history (product_id, changed_at DESC);
CREATE INDEX ix_product_price_history_price      ON product_price_history (price_id);

-- Catalog search (simple dictionary keeps Indonesian terms intact).
CREATE INDEX ix_products_search
    ON products USING GIN (
        to_tsvector('simple',
            coalesce(product_name, '') || ' ' || coalesce(description, ''))
    );

CREATE INDEX ix_visitor_profiles_user            ON visitor_profiles (user_id);
CREATE INDEX ix_user_auth_providers_user         ON user_auth_providers (user_id);
CREATE INDEX ix_marketing_consents_user          ON marketing_consents (user_id, channel, consent_status);
CREATE INDEX ix_catalog_visits_store_time        ON catalog_visits (store_id, visited_at DESC);
CREATE INDEX ix_catalog_visits_user_time         ON catalog_visits (user_id, visited_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX ix_product_views_product_time       ON product_views (product_id, viewed_at DESC);
CREATE INDEX ix_product_views_user_time          ON product_views (user_id, viewed_at DESC) WHERE user_id IS NOT NULL;

CREATE INDEX ix_purchase_verifications_user      ON purchase_verifications (user_id, verification_status);
CREATE INDEX ix_purchase_verifications_store     ON purchase_verifications (store_id, verification_status);
CREATE INDEX ix_purchase_verifications_product   ON purchase_verifications (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX ix_purchase_verifications_channel   ON purchase_verifications (channel_id);
CREATE INDEX ix_reviews_store_status             ON reviews (store_id, moderation_status) WHERE store_id IS NOT NULL;
CREATE INDEX ix_reviews_product_status           ON reviews (product_id, moderation_status) WHERE product_id IS NOT NULL;
CREATE INDEX ix_reviews_user                     ON reviews (user_id);
CREATE INDEX ix_reviews_verification             ON reviews (verification_id);
CREATE INDEX ix_review_images_review             ON review_images (review_id);

CREATE INDEX ix_market_service_operators_market  ON market_service_operators (market_id);
CREATE INDEX ix_market_service_operators_operator ON market_service_operators (operator_id);
CREATE INDEX ix_store_ordering_channels_store    ON store_ordering_channels (store_id, is_active, priority);
CREATE INDEX ix_store_ordering_channels_channel  ON store_ordering_channels (channel_id);
CREATE INDEX ix_store_ordering_channels_operator ON store_ordering_channels (operator_id) WHERE operator_id IS NOT NULL;
CREATE INDEX ix_channel_clicks_store_channel     ON channel_clicks (store_channel_id, clicked_at DESC);
CREATE INDEX ix_channel_clicks_user              ON channel_clicks (user_id, clicked_at DESC) WHERE user_id IS NOT NULL;

CREATE INDEX ix_store_subscriptions_store        ON store_subscriptions (store_id, status);
CREATE INDEX ix_store_subscriptions_next_billing ON store_subscriptions (next_billing_at);
CREATE INDEX ix_store_subscriptions_package      ON store_subscriptions (package_id);
CREATE INDEX ix_subscription_invoices_status_due ON subscription_invoices (status, due_at);
CREATE INDEX ix_subscription_invoices_subscription ON subscription_invoices (subscription_id);

CREATE INDEX ix_store_internet_subscriptions_store ON store_internet_subscriptions (store_id, status);
CREATE INDEX ix_store_internet_subscriptions_next  ON store_internet_subscriptions (next_billing_at);
CREATE INDEX ix_store_internet_subscriptions_pkg   ON store_internet_subscriptions (internet_package_id);
CREATE INDEX ix_internet_subscription_invoices_sub ON internet_subscription_invoices (internet_subscription_id);
CREATE INDEX ix_internet_subscription_invoices_due ON internet_subscription_invoices (status, due_at);
CREATE INDEX ix_store_internet_services_store      ON store_internet_services (store_id);
CREATE INDEX ix_store_internet_services_sub        ON store_internet_services (internet_subscription_id);

-- Spatial index for kiosk polygons.
CREATE INDEX ix_market_unit_geometries_geom
    ON market_unit_geometries USING GIST (boundary_geom);

COMMIT;
