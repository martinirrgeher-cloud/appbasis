-- DELIBERATELY NON-DEPLOYABLE: disposable PG18 synthetic proof only.
-- Installed as ap106_fixture_owner; the test creates separate LOGIN roles.
DO $guard$
BEGIN
  IF current_database() !~ '^ulc_ap106_[a-f0-9]{12}$'
     OR current_user <> 'ap106_fixture_owner'
     OR current_setting('server_version_num')::integer / 10000 <> 18 THEN
    RAISE EXCEPTION 'AP10.6 fixture requires isolated PostgreSQL 18';
  END IF;
END $guard$;
CREATE SCHEMA ap106_fixture AUTHORIZATION ap106_fixture_owner;
REVOKE ALL ON SCHEMA ap106_fixture FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE TABLE public.ulc_linz_ap106_sample(id integer PRIMARY KEY, label text);
INSERT INTO public.ulc_linz_ap106_sample VALUES (1,'synthetic');
CREATE TABLE public.ulc_linz_ap106_audit(id integer PRIMARY KEY);
CREATE TABLE ap106_fixture.state(
  singleton boolean PRIMARY KEY CHECK(singleton), generation uuid NOT NULL,
  target_tag text NOT NULL, schema_version integer NOT NULL,
  schema_source text NOT NULL, previous_source text NOT NULL
);
CREATE TABLE ap106_fixture.approval(
  nonce uuid PRIMARY KEY, envelope jsonb NOT NULL,
  expires_at timestamptz NOT NULL, consumed_at timestamptz,
  receipt jsonb
);
REVOKE ALL ON ALL TABLES IN SCHEMA ap106_fixture FROM PUBLIC;

-- Data-free fingerprint of the fixture's public object inventory. Production
-- inventory, global roles, provider binding and restore evidence remain external
-- checks; do not mistake this limited fixture fingerprint for live completeness.
CREATE FUNCTION ap106_fixture.inventory() RETURNS text LANGUAGE sql
  SET search_path=pg_catalog,pg_temp AS $$
  SELECT encode(sha256(convert_to(jsonb_build_object(
    'relations', (SELECT coalesce(jsonb_agg(jsonb_build_array(c.relname,c.relkind,c.relowner,
      c.relacl,c.relrowsecurity,c.relforcerowsecurity,c.relispartition) ORDER BY c.relname),'[]')
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'columns', (SELECT coalesce(jsonb_agg(jsonb_build_array(c.relname,a.attnum,a.attname,a.atttypid,
      a.atttypmod,a.attnotnull,a.atthasdef,a.attidentity,a.attgenerated,a.attisdropped,a.attacl,
      pg_get_expr(d.adbin,d.adrelid)) ORDER BY c.relname,a.attnum),'[]')
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
      WHERE n.nspname='public' AND a.attnum>0),
    'constraints',(SELECT coalesce(jsonb_agg(jsonb_build_array(c.relname,k.conname,pg_get_constraintdef(k.oid)) ORDER BY c.relname,k.conname),'[]')
      FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'triggers',(SELECT coalesce(jsonb_agg(jsonb_build_array(c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid)) ORDER BY c.relname,t.tgname),'[]')
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'policies',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.tablename,p.policyname),'[]') FROM pg_policies p WHERE p.schemaname='public'),
    'routines',(SELECT coalesce(jsonb_agg(jsonb_build_array(p.oid,p.proname,p.proowner,p.prosecdef,p.proacl,p.proconfig,p.prosrc) ORDER BY p.oid),'[]')
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public')
  )::text,'UTF8')),'hex')
$$;

-- Exactly the typed AST and explicit synthetic allowlist, not arbitrary SQL.
CREATE FUNCTION ap106_fixture.canonical(e jsonb) RETURNS text LANGUAGE plpgsql
  SET search_path=pg_catalog,pg_temp AS $$
DECLARE c jsonb; ty text; seen text[] := '{}'; result text := ''; rel oid;
BEGIN
  IF jsonb_typeof(e->'columns') IS DISTINCT FROM 'array' OR
     jsonb_array_length(e->'columns') NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'AP106 invalid plan';
  END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(e->'columns') LOOP
    IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR
       NOT (c ?& ARRAY['table','column','type']) OR
       (SELECT count(*) FROM jsonb_object_keys(c))<>3 OR
       c->>'table' IS DISTINCT FROM 'ulc_linz_ap106_sample' OR
       NOT coalesce(c->>'column' ~ '^[a-z][a-z0-9_]{0,62}$',false) OR
       c->>'column' ~ '(^|_)(auth|identity|permissions?|roles?|users?|accounts?|admin|access|audit|security|logs?|tokens?|grants?|credentials?|secrets?|privacy|retention|deletions?|deleted|erase|markers?|fences?|scope|sessions?|passwords?|recovery)(_|$)' OR
       c->>'column'=ANY(seen) THEN
      RAISE EXCEPTION 'AP106 prohibited target or column';
    END IF;
    seen := array_append(seen,c->>'column');
    ty := CASE c->>'type' WHEN 'text' THEN 'text' WHEN 'uuid' THEN 'uuid'
      WHEN 'integer' THEN 'int4' WHEN 'bigint' THEN 'int8' WHEN 'boolean' THEN 'bool'
      WHEN 'date' THEN 'date' WHEN 'timestamp with time zone' THEN 'timestamptz'
      WHEN 'jsonb' THEN 'jsonb' WHEN 'numeric' THEN 'numeric' ELSE NULL END;
    IF ty IS NULL THEN RAISE EXCEPTION 'AP106 prohibited type'; END IF;
    SELECT r.oid INTO rel FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
      WHERE n.nspname='public' AND r.relname=c->>'table' AND r.relkind='r'
      AND r.relowner=(SELECT oid FROM pg_roles WHERE rolname='ap106_fixture_owner')
      AND NOT r.relispartition AND NOT r.relrowsecurity AND NOT r.relforcerowsecurity;
    IF rel IS NULL OR EXISTS (SELECT 1 FROM pg_inherits WHERE inhparent=rel OR inhrelid=rel)
       OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=rel AND NOT tgisinternal)
       OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=rel AND attname=c->>'column')
       THEN RAISE EXCEPTION 'AP106 nonordinary or existing target'; END IF;
    -- The validated ASCII identifiers cannot contain a quote; no caller SQL.
    result := result || format('ALTER TABLE ONLY public."%s" ADD COLUMN "%s" pg_catalog."%s";%s',
      c->>'table', c->>'column', ty, chr(10));
  END LOOP;
  RETURN result;
END $$;

CREATE FUNCTION ap106_fixture.validate(e jsonb) RETURNS text LANGUAGE plpgsql
  SET search_path=pg_catalog,pg_temp AS $$
DECLARE s ap106_fixture.state%ROWTYPE; k text; ddl text;
BEGIN
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR
     NOT (e ?& ARRAY['protocol','nonce','generation','targetTag','inventorySha256','previousSource','candidateSource',
       'fromVersion','toVersion','receiptId','candidateRunId','migrationSha256','oldSchemaSourceSha256',
       'targetSchemaSourceSha256','readinessEvidenceSha256','backupEvidenceSha256','bindingEvidenceSha256','canonicalSha256','columns'])
     OR (SELECT count(*) FROM jsonb_object_keys(e))<>19 OR e->>'protocol' IS DISTINCT FROM 'ap106-additive-v1'
     THEN RAISE EXCEPTION 'AP106 invalid envelope'; END IF;
  FOREACH k IN ARRAY ARRAY['targetTag','inventorySha256','migrationSha256','oldSchemaSourceSha256',
      'targetSchemaSourceSha256','readinessEvidenceSha256','backupEvidenceSha256','bindingEvidenceSha256','canonicalSha256']
    LOOP IF NOT coalesce(e->>k ~ '^[a-f0-9]{64}$',false) THEN RAISE EXCEPTION 'AP106 malformed digest'; END IF; END LOOP;
  FOREACH k IN ARRAY ARRAY['previousSource','candidateSource']
    LOOP IF NOT coalesce(e->>k ~ '^[a-f0-9]{40}$',false) THEN RAISE EXCEPTION 'AP106 malformed source'; END IF; END LOOP;
  FOREACH k IN ARRAY ARRAY['fromVersion','toVersion','receiptId','candidateRunId']
    LOOP IF jsonb_typeof(e->k) IS DISTINCT FROM 'number' OR NOT coalesce(e->>k ~ '^[1-9][0-9]{0,14}$',false)
      THEN RAISE EXCEPTION 'AP106 malformed version/receipt'; END IF; END LOOP;
  FOREACH k IN ARRAY ARRAY['nonce','generation']
    LOOP IF NOT coalesce(e->>k ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$',false)
      THEN RAISE EXCEPTION 'AP106 malformed nonce/generation'; END IF; END LOOP;
  SELECT * INTO STRICT s FROM ap106_fixture.state WHERE singleton FOR UPDATE;
  IF s.generation::text IS DISTINCT FROM e->>'generation' OR s.target_tag IS DISTINCT FROM e->>'targetTag'
    OR s.previous_source IS DISTINCT FROM e->>'previousSource' OR e->>'previousSource'=e->>'candidateSource'
    OR s.schema_source IS DISTINCT FROM e->>'oldSchemaSourceSha256' OR e->>'oldSchemaSourceSha256'=e->>'targetSchemaSourceSha256'
    OR s.schema_version::text IS DISTINCT FROM e->>'fromVersion' OR (s.schema_version+1)::text IS DISTINCT FROM e->>'toVersion'
    OR ap106_fixture.inventory() IS DISTINCT FROM e->>'inventorySha256'
    THEN RAISE EXCEPTION 'AP106 source, target or inventory drift'; END IF;
  ddl := ap106_fixture.canonical(e);
  IF encode(sha256(convert_to(ddl,'UTF8')),'hex') IS DISTINCT FROM e->>'canonicalSha256' THEN
    RAISE EXCEPTION 'AP106 canonical digest mismatch';
  END IF;
  RETURN ddl;
END $$;

CREATE FUNCTION ap106_fixture.approve(e jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
  SET search_path=pg_catalog,pg_temp SET lock_timeout='2s' AS $$
BEGIN
  IF session_user <> 'ap106_fixture_approver' THEN RAISE EXCEPTION 'AP106 approver only'; END IF;
  PERFORM ap106_fixture.validate(e);
  INSERT INTO ap106_fixture.approval(nonce,envelope,expires_at)
    VALUES ((e->>'nonce')::uuid,e,clock_timestamp()+interval '5 minutes');
END $$;

CREATE FUNCTION ap106_fixture.apply(e jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
  SET search_path=pg_catalog,pg_temp SET lock_timeout='2s' AS $$
DECLARE a ap106_fixture.approval%ROWTYPE; ddl text; cmd text; result jsonb;
BEGIN
  IF session_user <> 'ap106_fixture_executor' THEN RAISE EXCEPTION 'AP106 executor only'; END IF;
  -- Same lock order as approve; hold the target lock before reading live inventory.
  PERFORM 1 FROM ap106_fixture.state WHERE singleton FOR UPDATE;
  SELECT * INTO a FROM ap106_fixture.approval WHERE nonce=(e->>'nonce')::uuid FOR UPDATE;
  IF NOT FOUND OR a.consumed_at IS NOT NULL OR a.expires_at<=clock_timestamp()
     OR a.envelope IS DISTINCT FROM e THEN RAISE EXCEPTION 'AP106 no matching fresh approval'; END IF;
  LOCK TABLE ONLY public.ulc_linz_ap106_sample IN ACCESS EXCLUSIVE MODE;
  ddl := ap106_fixture.validate(e);
  IF a.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'AP106 approval expired while waiting'; END IF;
  -- Regenerated typed statement list; each has exactly one terminal semicolon.
  FOR cmd IN SELECT value FROM regexp_split_to_table(ddl,chr(10)) AS value WHERE value<>'' LOOP
    EXECUTE cmd;
  END LOOP;
  UPDATE ap106_fixture.state SET schema_version=(e->>'toVersion')::integer,
    schema_source=e->>'targetSchemaSourceSha256',previous_source=e->>'candidateSource' WHERE singleton;
  result:=jsonb_build_object('nonce',e->>'nonce','generation',e->>'generation','candidateSource',e->>'candidateSource',
    'version',(e->>'toVersion')::integer,'afterInventorySha256',ap106_fixture.inventory());
  UPDATE ap106_fixture.approval SET consumed_at=clock_timestamp(),receipt=result WHERE nonce=a.nonce;
  RETURN result;
END $$;

-- PUBLIC never receives execution; grant exactly one entry point per LOGIN.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ap106_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA ap106_fixture TO ap106_fixture_approver,ap106_fixture_executor;
GRANT EXECUTE ON FUNCTION ap106_fixture.approve(jsonb) TO ap106_fixture_approver;
GRANT EXECUTE ON FUNCTION ap106_fixture.apply(jsonb) TO ap106_fixture_executor;
INSERT INTO ap106_fixture.state VALUES(true,gen_random_uuid(),
  encode(sha256(convert_to(current_database(),'UTF8')),'hex'),24,repeat('a',64),repeat('1',40));
