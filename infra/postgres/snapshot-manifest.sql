-- Read-only, data-free migration comparison manifest. Run independently on
-- source and restored target, then sort and compare the JSON Lines output.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path = pg_catalog, public;

SELECT json_build_object(
  'kind', 'database',
  'server_version_num', current_setting('server_version_num'),
  'encoding', pg_encoding_to_char(encoding),
  'lc_collate', datcollate,
  'lc_ctype', datctype,
  'locale_provider', datlocprovider,
  'locale', datlocale,
  'icu_rules', daticurules,
  'collation_version', datcollversion
)::text
FROM pg_database
WHERE datname = current_database();

SELECT format(
  'SELECT json_build_object(''kind'',''schema'',''name'',%L)::text;', nspname
)
FROM pg_namespace
WHERE nspname <> 'information_schema'
  AND nspname !~ '^pg_'
ORDER BY nspname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''extension'',''name'',%L,''version'',%L,''schema'',%L)::text;',
  e.extname, e.extversion, n.nspname
)
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''relation'',''schema'',%L,''name'',%L,''relkind'',c.relkind,''persistence'',c.relpersistence,''row_security'',c.relrowsecurity,''force_row_security'',c.relforcerowsecurity)::text FROM pg_class c WHERE c.oid=%L::regclass;',
  n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm', 'v', 'f')
ORDER BY n.nspname, c.relname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''view_definition'',''schema'',%L,''name'',%L,''definition'',pg_get_viewdef(%L::regclass,true))::text;',
  n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('v', 'm')
ORDER BY n.nspname, c.relname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''column'',''schema'',%L,''relation'',%L,''ordinal'',a.attnum,''name'',a.attname,''type'',format_type(a.atttypid,a.atttypmod),''collation'',CASE WHEN a.attcollation=0 THEN NULL ELSE a.attcollation::regcollation::text END,''not_null'',a.attnotnull,''default'',pg_get_expr(d.adbin,d.adrelid),''identity'',a.attidentity,''generated'',a.attgenerated)::text FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=%L::regclass AND a.attnum>0 AND NOT a.attisdropped;',
  n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm', 'v', 'f')
ORDER BY n.nspname, c.relname
\gexec

SELECT json_build_object(
  'kind', 'routine',
  'schema', n.nspname,
  'name', p.proname,
  'routine_kind', p.prokind,
  'identity_arguments', pg_get_function_identity_arguments(p.oid),
  'result', pg_get_function_result(p.oid),
  'language', l.lanname,
  'volatility', p.provolatile,
  'security_definer', p.prosecdef,
  'strict', p.proisstrict,
  'arguments_sha256', CASE WHEN p.prokind = 'a' THEN NULL ELSE encode(sha256(convert_to(pg_get_function_arguments(p.oid), 'UTF8')), 'hex') END,
  'source_sha256', encode(sha256(convert_to(jsonb_build_array(p.prosrc, p.probin)::text, 'UTF8')), 'hex'),
  'settings', p.proconfig
)::text
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
JOIN pg_language l ON l.oid = p.prolang
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
ORDER BY n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)
;

SELECT format(
  'SELECT json_build_object(''kind'',''constraint'',''schema'',%L,''relation'',%L,''name'',con.conname,''type'',con.contype,''definition'',pg_get_constraintdef(con.oid,true),''validated'',con.convalidated,''deferrable'',con.condeferrable,''initially_deferred'',con.condeferred)::text FROM pg_constraint con WHERE con.conrelid=%L::regclass;',
  n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm', 'v', 'f')
ORDER BY n.nspname, c.relname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''index'',''schema'',%L,''relation'',%L,''name'',i.indexname,''definition'',i.indexdef)::text FROM pg_indexes i WHERE i.schemaname=%L AND i.tablename=%L;',
  n.nspname, c.relname, n.nspname, c.relname
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm')
ORDER BY n.nspname, c.relname
\gexec

SELECT format(
  'SELECT json_build_object(''kind'',''trigger'',''schema'',%L,''relation'',%L,''name'',t.tgname,''enabled'',t.tgenabled,''definition'',pg_get_triggerdef(t.oid,true))::text FROM pg_trigger t WHERE t.tgrelid=%L::regclass AND NOT t.tgisinternal;',
  n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm', 'v', 'f')
ORDER BY n.nspname, c.relname
\gexec

SELECT json_build_object(
  'kind', 'row_security_policy',
  'schema', n.nspname,
  'relation', c.relname,
  'name', policy.polname,
  'command', policy.polcmd,
  'permissive', policy.polpermissive,
  'roles', ARRAY(
    SELECT CASE WHEN role_oid = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(role_oid) END
    FROM unnest(policy.polroles) AS role_ids(role_oid)
    ORDER BY 1
  ),
  'using', pg_get_expr(policy.polqual, policy.polrelid),
  'check', pg_get_expr(policy.polwithcheck, policy.polrelid)
)::text
FROM pg_policy policy
JOIN pg_class c ON c.oid = policy.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
ORDER BY n.nspname, c.relname, policy.polname;

SELECT json_build_object(
  'kind', 'large_object',
  'oid', oid
)::text
FROM pg_largeobject_metadata
ORDER BY oid;

SELECT format(
  'SELECT json_build_object(''kind'',''table_rows'',''schema'',%L,''relation'',%L,''rows'',count(*))::text FROM %I.%I;',
  n.nspname, c.relname, n.nspname, c.relname
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm')
  AND NOT c.relrowsecurity
ORDER BY n.nspname, c.relname
\gexec

SELECT json_build_object(
  'kind', 'table_rows_skipped',
  'schema', n.nspname,
  'relation', c.relname,
  'reason', 'row_security_enabled'
)::text
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind IN ('r', 'p', 'm')
  AND c.relrowsecurity
ORDER BY n.nspname, c.relname;

SELECT format(
  'SELECT json_build_object(''kind'',''sequence'',''schema'',%L,''name'',%L,''data_type'',format_type(s.seqtypid,NULL),''start'',s.seqstart,''increment'',s.seqincrement,''minimum'',s.seqmin,''maximum'',s.seqmax,''cache'',s.seqcache,''cycle'',s.seqcycle,''last_value'',q.last_value,''is_called'',q.is_called)::text FROM %I.%I q JOIN pg_sequence s ON s.seqrelid=%L::regclass;',
  n.nspname, c.relname, n.nspname, c.relname, format('%I.%I', n.nspname, c.relname)
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname <> 'information_schema'
  AND n.nspname !~ '^pg_'
  AND c.relkind = 'S'
ORDER BY n.nspname, c.relname
\gexec

SELECT json_build_object(
  'kind', 'sequence_owner',
  'sequence_schema', sequence_ns.nspname,
  'sequence', sequence_class.relname,
  'table_schema', table_ns.nspname,
  'table', table_class.relname,
  'column', table_attribute.attname,
  'dependency_type', dependency.deptype
)::text
FROM pg_class sequence_class
JOIN pg_namespace sequence_ns ON sequence_ns.oid = sequence_class.relnamespace
LEFT JOIN pg_depend dependency
  ON dependency.classid = 'pg_class'::regclass
 AND dependency.objid = sequence_class.oid
 AND dependency.refclassid = 'pg_class'::regclass
 AND dependency.deptype IN ('a', 'i')
LEFT JOIN pg_class table_class ON table_class.oid = dependency.refobjid
LEFT JOIN pg_namespace table_ns ON table_ns.oid = table_class.relnamespace
LEFT JOIN pg_attribute table_attribute
  ON table_attribute.attrelid = table_class.oid
 AND table_attribute.attnum = dependency.refobjsubid
WHERE sequence_class.relkind = 'S'
  AND sequence_ns.nspname <> 'information_schema'
  AND sequence_ns.nspname !~ '^pg_'
ORDER BY sequence_ns.nspname, sequence_class.relname;

SELECT to_regclass('alsvid_v2.schema_migrations') IS NOT NULL AS has_migrations,
       json_build_object('kind','migration_table','exists',to_regclass('alsvid_v2.schema_migrations') IS NOT NULL)::text AS migration_table_manifest
\gset
\echo :migration_table_manifest
\if :has_migrations
SELECT json_build_object(
  'kind', 'migration', 'name', name, 'sha256', sha256,
  'applied_at', to_char(applied_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
)::text
FROM alsvid_v2.schema_migrations
ORDER BY name;
\endif

ROLLBACK;
