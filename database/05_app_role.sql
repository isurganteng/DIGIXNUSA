-- ============================================================================
-- DIGIXNUSA - application database role (least privilege)
--
-- Run AFTER the schema is created:
--   psql -d digixnusa -v app_password='strong-password' -f database/05_app_role.sql
--
-- Or use scripts/create-app-role.ps1 which handles the variable.
-- The API connects with this role instead of the postgres superuser.
-- ============================================================================

\if :{?app_password}
\else
\set app_password 'change-me'
\endif

SELECT format('CREATE ROLE digixnusa_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'digixnusa_app')
\gexec

SELECT format('ALTER ROLE digixnusa_app PASSWORD %L', :'app_password')
WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'digixnusa_app')
\gexec

DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO digixnusa_app', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO digixnusa_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO digixnusa_app;
GRANT SELECT, USAGE ON ALL SEQUENCES IN SCHEMA public TO digixnusa_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO digixnusa_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, USAGE ON SEQUENCES TO digixnusa_app;

-- PostGIS reference data is read-only for the application.
REVOKE INSERT, UPDATE, DELETE ON spatial_ref_sys FROM digixnusa_app;

\echo 'Application role digixnusa_app ready.'
