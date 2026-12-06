-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 04_seed.sql : master data + one end-to-end demo dataset
--
-- Demo credentials (CHANGE BEFORE PRODUCTION):
--   admin@digixnusa.id    / Admin#12345
--   merchant@digixnusa.id / Merchant#12345
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Ordering channels
-- ----------------------------------------------------------------------------
INSERT INTO ordering_channels (channel_id, channel_code, channel_name, channel_type) VALUES
    ('0b0e0000-0000-4000-8000-000000000001', 'WA_BOT',    'WhatsApp DIGIXNUSA', 'WHATSAPP_BOT'),
    ('0b0e0000-0000-4000-8000-000000000002', 'MARKETARA', 'MARKETARA',          'MARKETARA'),
    ('0b0e0000-0000-4000-8000-000000000003', 'SHOPEE',    'Shopee',             'MARKETPLACE'),
    ('0b0e0000-0000-4000-8000-000000000004', 'TOKOPEDIA', 'Tokopedia',          'MARKETPLACE'),
    ('0b0e0000-0000-4000-8000-000000000005', 'DIRECT',    'Direct Contact',     'DIRECT')
ON CONFLICT (channel_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Catalog subscription packages
-- ----------------------------------------------------------------------------
INSERT INTO service_packages
    (package_id, package_name, billing_period, price, product_limit, image_limit, features, setup_fee, is_active) VALUES
    ('0b0e1000-0000-4000-8000-000000000001', 'Starter', 'MONTHLY', 99000,  50,  150,
        '{"analytics":"basic","whatsapp_routing":true,"marketplace_links":true}'::jsonb, 0, TRUE),
    ('0b0e1000-0000-4000-8000-000000000002', 'Growth',  'MONTHLY', 199000, 300, 1000,
        '{"analytics":"standard","whatsapp_routing":true,"marketplace_links":true,"promo_prices":true}'::jsonb, 150000, TRUE),
    ('0b0e1000-0000-4000-8000-000000000003', 'Pro',     'MONTHLY', 399000, NULL, NULL,
        '{"analytics":"advanced","whatsapp_routing":true,"marketplace_links":true,"promo_prices":true,"priority_support":true}'::jsonb, 250000, TRUE)
ON CONFLICT (package_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Internet service packages
-- ----------------------------------------------------------------------------
INSERT INTO internet_service_packages
    (internet_package_id, package_name, bandwidth_down_mbps, bandwidth_up_mbps, price, billing_period, is_active) VALUES
    ('0b0e2000-0000-4000-8000-000000000001', 'Internet Basic',    10, 10, 250000, 'MONTHLY', TRUE),
    ('0b0e2000-0000-4000-8000-000000000002', 'Internet Standard', 20, 20, 400000, 'MONTHLY', TRUE),
    ('0b0e2000-0000-4000-8000-000000000003', 'Internet Premium',  50, 50, 750000, 'MONTHLY', TRUE)
ON CONFLICT (internet_package_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Users
-- ----------------------------------------------------------------------------
INSERT INTO users (user_id, email, password_hash, full_name, role, status) VALUES
    ('0b0e3000-0000-4000-8000-000000000001', 'admin@digixnusa.id',
        crypt('Admin#12345', gen_salt('bf')), 'DIGIXNUSA Admin', 'ADMIN', 'ACTIVE'),
    ('0b0e3000-0000-4000-8000-000000000002', 'merchant@digixnusa.id',
        crypt('Merchant#12345', gen_salt('bf')), 'Sari Wulandari', 'MERCHANT', 'ACTIVE'),
    ('0b0e3000-0000-4000-8000-000000000003', 'visitor@digixnusa.id',
        crypt('Visitor#12345', gen_salt('bf')), 'Budi Santoso', 'VISITOR', 'ACTIVE')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO visitor_profiles (visitor_id, user_id, phone_number, display_name) VALUES
    ('0b0e3100-0000-4000-8000-000000000003', '0b0e3000-0000-4000-8000-000000000003', '+6281200000003', 'Budi')
ON CONFLICT (visitor_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Market, floor, map, unit, polygon
-- ----------------------------------------------------------------------------
INSERT INTO markets (market_id, name, slug, address, city, province, status) VALUES
    ('0b0e4000-0000-4000-8000-000000000001', 'Pasar Digital Nusantara', 'pasar-digital-nusantara',
     'Jl. Merdeka No. 10', 'Bandung', 'Jawa Barat', 'ACTIVE')
ON CONFLICT (market_id) DO NOTHING;

INSERT INTO market_floors (floor_id, market_id, floor_name, level_no, sort_order) VALUES
    ('0b0e4100-0000-4000-8000-000000000001', '0b0e4000-0000-4000-8000-000000000001', 'Lantai Dasar', 0, 0)
ON CONFLICT (floor_id) DO NOTHING;

INSERT INTO market_maps (map_id, floor_id, map_name, map_version, map_asset_url, coordinate_system, is_active) VALUES
    ('0b0e4200-0000-4000-8000-000000000001', '0b0e4100-0000-4000-8000-000000000001',
     'Denah Lantai Dasar', 'v1', '/maps/pasar-digital-nusantara/lt-dasar-v1.svg', 'CARTESIAN_PIXEL', TRUE)
ON CONFLICT (map_id) DO NOTHING;

INSERT INTO market_units (unit_id, floor_id, unit_code, unit_name, unit_type, area_sqm, status) VALUES
    ('0b0e4300-0000-4000-8000-000000000001', '0b0e4100-0000-4000-8000-000000000001', 'A-01', 'Kios A-01', 'KIOS', 12.5, 'OCCUPIED'),
    ('0b0e4300-0000-4000-8000-000000000002', '0b0e4100-0000-4000-8000-000000000001', 'A-02', 'Kios A-02', 'KIOS', 10.0, 'AVAILABLE')
ON CONFLICT (unit_id) DO NOTHING;

INSERT INTO market_unit_geometries (unit_geometry_id, unit_id, map_id, boundary_geom) VALUES
    ('0b0e4400-0000-4000-8000-000000000001', '0b0e4300-0000-4000-8000-000000000001',
     '0b0e4200-0000-4000-8000-000000000001',
     ST_GeomFromText('POLYGON((10 10, 110 10, 110 60, 10 60, 10 10))', 0)),
    ('0b0e4400-0000-4000-8000-000000000002', '0b0e4300-0000-4000-8000-000000000002',
     '0b0e4200-0000-4000-8000-000000000001',
     ST_GeomFromText('POLYGON((120 10, 210 10, 210 60, 120 60, 120 10))', 0))
ON CONFLICT (unit_geometry_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Merchant & store
-- ----------------------------------------------------------------------------
INSERT INTO merchants (merchant_id, user_id, merchant_name, phone_number, identity_status, status) VALUES
    ('0b0e5000-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000002',
     'Dapur Bu Sari', '+6281200000002', 'VERIFIED', 'ACTIVE')
ON CONFLICT (merchant_id) DO NOTHING;

INSERT INTO stores (store_id, market_id, unit_id, store_name, slug, description, status, published_at) VALUES
    ('0b0e5100-0000-4000-8000-000000000001', '0b0e4000-0000-4000-8000-000000000001',
     '0b0e4300-0000-4000-8000-000000000001', 'Dapur Bu Sari', 'dapur-bu-sari',
     'Masakan rumahan khas Sunda.', 'ACTIVE', now())
ON CONFLICT (store_id) DO NOTHING;

INSERT INTO store_merchants (store_merchant_id, store_id, merchant_id, role, is_primary) VALUES
    ('0b0e5200-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e5000-0000-4000-8000-000000000001', 'OWNER', TRUE)
ON CONFLICT (store_merchant_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Categories, products, prices
-- ----------------------------------------------------------------------------
INSERT INTO product_categories (category_id, category_name, slug, status, sort_order) VALUES
    ('0b0e6000-0000-4000-8000-000000000001', 'Makanan', 'makanan', 'ACTIVE', 1),
    ('0b0e6000-0000-4000-8000-000000000002', 'Minuman', 'minuman', 'ACTIVE', 2)
ON CONFLICT (category_id) DO NOTHING;

INSERT INTO products (product_id, store_id, category_id, sku, product_name, description, unit, status) VALUES
    ('0b0e6100-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e6000-0000-4000-8000-000000000001', 'NGS-001', 'Nasi Goreng Spesial',
     'Nasi goreng dengan telur, ayam, dan kerupuk.', 'porsi', 'ACTIVE'),
    ('0b0e6100-0000-4000-8000-000000000002', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e6000-0000-4000-8000-000000000002', 'EST-001', 'Es Teh Manis',
     'Es teh manis segar.', 'gelas', 'ACTIVE')
ON CONFLICT (product_id) DO NOTHING;

INSERT INTO product_images (image_id, product_id, image_url, alt_text, sort_order, is_primary) VALUES
    ('0b0e6200-0000-4000-8000-000000000001', '0b0e6100-0000-4000-8000-000000000001',
     '/images/products/nasi-goreng-spesial.jpg', 'Nasi Goreng Spesial', 0, TRUE)
ON CONFLICT (image_id) DO NOTHING;

INSERT INTO product_prices (price_id, product_id, price_type, amount, currency, minimum_quantity, is_active) VALUES
    ('0b0e6300-0000-4000-8000-000000000001', '0b0e6100-0000-4000-8000-000000000001',
     'RETAIL', 25000, 'IDR', 1, TRUE),
    ('0b0e6300-0000-4000-8000-000000000002', '0b0e6100-0000-4000-8000-000000000001',
     'PROMO', 22000, 'IDR', 1, TRUE),
    ('0b0e6300-0000-4000-8000-000000000003', '0b0e6100-0000-4000-8000-000000000002',
     'RETAIL', 8000, 'IDR', 1, TRUE)
ON CONFLICT (price_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Ordering channels & operator routing
-- ----------------------------------------------------------------------------
INSERT INTO service_operators (operator_id, operator_name, operator_type, contact_name, contact_phone, status) VALUES
    ('0b0e7000-0000-4000-8000-000000000001', 'Jastip Nusantara', 'JASTIP', 'Rina', '+6281200000009', 'ACTIVE')
ON CONFLICT (operator_id) DO NOTHING;

INSERT INTO market_service_operators (market_operator_id, market_id, operator_id, is_active) VALUES
    ('0b0e7100-0000-4000-8000-000000000001', '0b0e4000-0000-4000-8000-000000000001',
     '0b0e7000-0000-4000-8000-000000000001', TRUE)
ON CONFLICT (market_operator_id) DO NOTHING;

INSERT INTO store_ordering_channels
    (store_channel_id, store_id, channel_id, operator_id, route_type, bot_flow_code, destination_number, is_active, priority) VALUES
    ('0b0e7200-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e0000-0000-4000-8000-000000000001', NULL, 'DIRECT_TO_STORE',
     'STORE_DIRECT', '+6281200000001', TRUE, 1),
    ('0b0e7200-0000-4000-8000-000000000002', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e0000-0000-4000-8000-000000000001', '0b0e7000-0000-4000-8000-000000000001', 'OPERATOR_JASTIP',
     'JASTIP_OPERATOR', '+6281200000009', TRUE, 2)
ON CONFLICT (store_channel_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Demo purchase verification, review, consent, analytics
-- ----------------------------------------------------------------------------
INSERT INTO purchase_verifications
    (verification_id, user_id, store_id, product_id, channel_id, external_order_ref,
     verification_method, proof_reference, verification_status, verified_by, verified_at) VALUES
    ('0b0e8000-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', '0b0e6100-0000-4000-8000-000000000001',
     '0b0e0000-0000-4000-8000-000000000003', 'SHP-2026-000123', 'MANUAL_ADMIN',
     'receipts/shp-2026-000123.jpg', 'VERIFIED', '0b0e3000-0000-4000-8000-000000000001', now()),
    ('0b0e8000-0000-4000-8000-000000000002', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', NULL,
     '0b0e0000-0000-4000-8000-000000000002', 'MKT-2026-000789', 'OPERATOR_CONFIRMATION',
     'receipts/marketara-000789.jpg', 'VERIFIED', '0b0e3000-0000-4000-8000-000000000001', now()),
    ('0b0e8000-0000-4000-8000-000000000003', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', '0b0e6100-0000-4000-8000-000000000001',
     '0b0e0000-0000-4000-8000-000000000003', 'SHP-2026-000456', 'MANUAL_ADMIN',
     'receipts/shp-2026-000456.jpg', 'PENDING', NULL, NULL)
ON CONFLICT (verification_id) DO NOTHING;

INSERT INTO reviews
    (review_id, user_id, store_id, product_id, verification_id, rating, review_text,
     moderation_status, moderated_by, moderated_at) VALUES
    ('0b0e8100-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000003',
     NULL, '0b0e6100-0000-4000-8000-000000000001', '0b0e8000-0000-4000-8000-000000000001',
     5, 'Porsi besar dan rasanya enak.', 'APPROVED',
     '0b0e3000-0000-4000-8000-000000000001', now()),
    ('0b0e8100-0000-4000-8000-000000000002', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', NULL, '0b0e8000-0000-4000-8000-000000000002',
     4, 'Pelayanan cepat, pesanan sesuai. Akan pesan lagi.', 'PENDING', NULL, NULL)
ON CONFLICT (review_id) DO NOTHING;

INSERT INTO marketing_consents (consent_id, user_id, channel, consent_status, consent_text_version, source) VALUES
    ('0b0e8200-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000003',
     'WHATSAPP', 'GRANTED', '2026-12-v1', 'catalog-signup')
ON CONFLICT (consent_id) DO NOTHING;

INSERT INTO catalog_visits (visit_id, user_id, store_id, session_id, source) VALUES
    ('0b0e8300-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e5100-0000-4000-8000-000000000001', 'demo-session-1', 'DIRECT')
ON CONFLICT (visit_id) DO NOTHING;

INSERT INTO product_views (view_id, user_id, product_id, session_id) VALUES
    ('0b0e8400-0000-4000-8000-000000000001', '0b0e3000-0000-4000-8000-000000000003',
     '0b0e6100-0000-4000-8000-000000000001', 'demo-session-1')
ON CONFLICT (view_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Catalog + internet subscriptions and invoices
-- ----------------------------------------------------------------------------
INSERT INTO store_subscriptions
    (subscription_id, store_id, package_id, status, start_at, end_at, next_billing_at) VALUES
    ('0b0e9000-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e1000-0000-4000-8000-000000000002', 'ACTIVE', now(), now() + INTERVAL '1 year', now() + INTERVAL '1 month')
ON CONFLICT (subscription_id) DO NOTHING;

INSERT INTO subscription_invoices
    (invoice_id, subscription_id, amount, tax_amount, total_amount, status, issued_at, due_at) VALUES
    ('0b0e9100-0000-4000-8000-000000000001', '0b0e9000-0000-4000-8000-000000000001',
     199000, 21890, 220890, 'ISSUED', now(), now() + INTERVAL '14 days')
ON CONFLICT (invoice_id) DO NOTHING;

INSERT INTO store_internet_subscriptions
    (internet_subscription_id, store_id, internet_package_id, status, start_at, end_at, next_billing_at) VALUES
    ('0b0e9200-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e2000-0000-4000-8000-000000000002', 'ACTIVE', now(), now() + INTERVAL '1 year', now() + INTERVAL '1 month')
ON CONFLICT (internet_subscription_id) DO NOTHING;

INSERT INTO internet_subscription_invoices
    (internet_invoice_id, internet_subscription_id, amount, tax_amount, total_amount, status, issued_at, due_at) VALUES
    ('0b0e9300-0000-4000-8000-000000000001', '0b0e9200-0000-4000-8000-000000000001',
     400000, 44000, 444000, 'PAID', now(), now() + INTERVAL '14 days')
ON CONFLICT (internet_invoice_id) DO NOTHING;

INSERT INTO store_internet_services
    (internet_service_id, store_id, internet_subscription_id, service_ref, installation_address,
     installed_at, activated_at, service_status) VALUES
    ('0b0e9400-0000-4000-8000-000000000001', '0b0e5100-0000-4000-8000-000000000001',
     '0b0e9200-0000-4000-8000-000000000001', 'ISP-CUST-000123', 'Pasar Digital Nusantara, Kios A-01',
     now(), now(), 'ACTIVE')
ON CONFLICT (internet_service_id) DO NOTHING;

COMMIT;
