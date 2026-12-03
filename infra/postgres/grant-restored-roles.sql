GRANT CONNECT ON DATABASE :"database_name" TO :"app_user", :"backup_user";
SELECT format('GRANT USAGE ON SCHEMA %I TO %I, %I;', nspname, :'app_user', :'backup_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO %I;', nspname, :'app_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO %I;', nspname, :'backup_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO %I;', nspname, :'app_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('GRANT SELECT ON ALL SEQUENCES IN SCHEMA %I TO %I;', nspname, :'backup_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('GRANT SELECT, UPDATE ON LARGE OBJECT %s TO %I;', oid, :'app_user')
FROM pg_largeobject_metadata
ORDER BY oid
\gexec
SELECT format('GRANT SELECT ON LARGE OBJECT %s TO %I;', oid, :'backup_user')
FROM pg_largeobject_metadata
ORDER BY oid
\gexec
SELECT format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %I TO %I;', nspname, :'app_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
SELECT format('REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC, %I;', nspname, :'backup_user')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%'
  AND nspname NOT LIKE 'pg_toast_temp_%'
\gexec
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT SELECT ON TABLES TO :"backup_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT USAGE, SELECT ON SEQUENCES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT SELECT ON SEQUENCES TO :"backup_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT SELECT, UPDATE ON LARGE OBJECTS TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT SELECT ON LARGE OBJECTS TO :"backup_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" REVOKE EXECUTE ON FUNCTIONS FROM :"backup_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" GRANT EXECUTE ON FUNCTIONS TO :"app_user";
