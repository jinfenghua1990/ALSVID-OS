BEGIN READ ONLY;
SELECT (
  current_database() = :'database_name'
  AND current_user = :'owner_user'
  AND EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database() AND datdba = (:'owner_user'::regrole)::oid)
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'owner_user' AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls)
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user' AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls)
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'backup_user' AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
              AND NOT rolreplication AND NOT rolbypassrls AND rolconfig @> ARRAY['default_transaction_read_only=on'])
  AND NOT EXISTS (
    SELECT 1 FROM pg_auth_members
    WHERE roleid IN (:'owner_user'::regrole, :'app_user'::regrole, :'backup_user'::regrole)
       OR member IN (:'owner_user'::regrole, :'app_user'::regrole, :'backup_user'::regrole)
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_namespace n
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'public')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND n.nspowner <> (:'owner_user'::regrole)::oid
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND c.relowner <> (:'owner_user'::regrole)::oid
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND p.proowner <> (:'owner_user'::regrole)::oid
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND t.typowner <> (:'owner_user'::regrole)::oid
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_largeobject_metadata
    WHERE lomowner <> (:'owner_user'::regrole)::oid
  )
  AND has_database_privilege(:'app_user', current_database(), 'CONNECT')
  AND has_database_privilege(:'backup_user', current_database(), 'CONNECT')
  AND NOT has_database_privilege(:'app_user', current_database(), 'CREATE')
  AND NOT has_database_privilege(:'backup_user', current_database(), 'CREATE')
  AND NOT EXISTS (
    SELECT 1 FROM pg_namespace n
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND (NOT has_schema_privilege(:'app_user', n.oid, 'USAGE')
           OR has_schema_privilege(:'app_user', n.oid, 'CREATE')
           OR NOT has_schema_privilege(:'backup_user', n.oid, 'USAGE')
           OR has_schema_privilege(:'backup_user', n.oid, 'CREATE'))
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
      AND (NOT has_table_privilege(:'app_user', c.oid, 'SELECT')
           OR NOT has_table_privilege(:'app_user', c.oid, 'INSERT')
           OR NOT has_table_privilege(:'app_user', c.oid, 'UPDATE')
           OR NOT has_table_privilege(:'app_user', c.oid, 'DELETE')
           OR has_table_privilege(:'app_user', c.oid, 'TRUNCATE')
           OR has_table_privilege(:'app_user', c.oid, 'REFERENCES')
           OR has_table_privilege(:'app_user', c.oid, 'TRIGGER')
           OR NOT has_table_privilege(:'backup_user', c.oid, 'SELECT')
           OR has_table_privilege(:'backup_user', c.oid, 'INSERT')
           OR has_table_privilege(:'backup_user', c.oid, 'UPDATE')
           OR has_table_privilege(:'backup_user', c.oid, 'DELETE')
           OR has_table_privilege(:'backup_user', c.oid, 'TRUNCATE')
           OR has_table_privilege(:'backup_user', c.oid, 'REFERENCES')
           OR has_table_privilege(:'backup_user', c.oid, 'TRIGGER'))
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND c.relkind = 'S'
      AND (NOT has_sequence_privilege(:'app_user', c.oid, 'USAGE')
           OR NOT has_sequence_privilege(:'app_user', c.oid, 'SELECT')
           OR has_sequence_privilege(:'app_user', c.oid, 'UPDATE')
           OR NOT has_sequence_privilege(:'backup_user', c.oid, 'SELECT')
           OR has_sequence_privilege(:'backup_user', c.oid, 'USAGE')
           OR has_sequence_privilege(:'backup_user', c.oid, 'UPDATE'))
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
      AND n.nspname NOT LIKE 'pg_temp_%'
      AND (NOT has_function_privilege(:'app_user', p.oid, 'EXECUTE')
           OR has_function_privilege(:'backup_user', p.oid, 'EXECUTE'))
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_largeobject_metadata lo
    WHERE NOT has_largeobject_privilege(:'app_user', lo.oid, 'SELECT')
       OR NOT has_largeobject_privilege(:'app_user', lo.oid, 'UPDATE')
       OR NOT has_largeobject_privilege(:'backup_user', lo.oid, 'SELECT')
       OR has_largeobject_privilege(:'backup_user', lo.oid, 'UPDATE')
  )
  AND NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
    WHERE grantee = :'backup_user'
      AND table_schema NOT IN ('pg_catalog', 'information_schema')
      AND privilege_type <> 'SELECT'
  )
  AND NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
    WHERE grantee = :'app_user'
      AND table_schema NOT IN ('pg_catalog', 'information_schema')
      AND privilege_type = 'REFERENCES'
  )
  AND NOT EXISTS (
    WITH required_defaults(object_type, grantee, privilege_type) AS (
      VALUES
        ('r', :'app_user'::regrole, 'SELECT'),
        ('r', :'app_user'::regrole, 'INSERT'),
        ('r', :'app_user'::regrole, 'UPDATE'),
        ('r', :'app_user'::regrole, 'DELETE'),
        ('r', :'backup_user'::regrole, 'SELECT'),
        ('S', :'app_user'::regrole, 'USAGE'),
        ('S', :'app_user'::regrole, 'SELECT'),
        ('S', :'backup_user'::regrole, 'SELECT'),
        ('L', :'app_user'::regrole, 'SELECT'),
        ('L', :'app_user'::regrole, 'UPDATE'),
        ('L', :'backup_user'::regrole, 'SELECT'),
        ('f', :'app_user'::regrole, 'EXECUTE')
    )
    SELECT 1 FROM required_defaults q
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_default_acl d
      CROSS JOIN LATERAL aclexplode(d.defaclacl) a
      WHERE d.defaclrole = (:'owner_user'::regrole)::oid
        AND d.defaclnamespace = 0
        AND d.defaclobjtype::text = q.object_type
        AND a.grantee = q.grantee::oid
        AND a.privilege_type = q.privilege_type
    )
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = (:'owner_user'::regrole)::oid
      AND d.defaclnamespace = 0
      AND a.grantee = (:'backup_user'::regrole)::oid
      AND a.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'USAGE', 'EXECUTE')
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = (:'owner_user'::regrole)::oid
      AND d.defaclnamespace = 0
      AND d.defaclobjtype = 'f'
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = (:'owner_user'::regrole)::oid
      AND d.defaclnamespace = 0
      AND a.grantee = (:'app_user'::regrole)::oid
      AND a.privilege_type IN ('TRUNCATE', 'REFERENCES', 'TRIGGER')
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = (:'owner_user'::regrole)::oid
      AND d.defaclnamespace = 0
      AND d.defaclobjtype = 'L'
      AND a.grantee = 0
      AND a.privilege_type IN ('SELECT', 'UPDATE')
  )
) AS restore_roles_ok;
ROLLBACK;
