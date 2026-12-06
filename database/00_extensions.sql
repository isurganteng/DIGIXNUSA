-- ============================================================================
-- DIGIXNUSA Digital Catalog - Schema v1.2
-- 00_extensions.sql : required PostgreSQL extensions
-- Target : PostgreSQL 19 + PostGIS 3.7
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sanity check: fail early when PostGIS is missing.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
        RAISE EXCEPTION 'PostGIS extension is required but could not be created.';
    END IF;
END $$;
