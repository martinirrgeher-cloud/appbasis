-- VL-01: independent VideoLab results; no historical import or video upload.
-- Forward-only schema v20. SOURCE ONLY until separately authorized database migration.
-- Never execute against a database based on code source admission alone.
-- VL-04: immutable, append-only organization catalog. No legacy data or seeds.
CREATE TABLE ulc_linz_video_catalog (
  organization_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  catalog jsonb NOT NULL CHECK (
    jsonb_typeof(catalog) = 'object'
    AND COALESCE(jsonb_typeof(catalog->'disciplines') = 'array',false)
    AND COALESCE(jsonb_typeof(catalog->'schemas') = 'array',false)
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, revision)
);
--> statement-breakpoint
CREATE TABLE ulc_linz_video_measurement (
  id text PRIMARY KEY NOT NULL,
  organization_id text NOT NULL,
  athlete_id text NOT NULL REFERENCES appbasis_athlete(id) ON DELETE CASCADE,
  discipline_id text NOT NULL,
  catalog_revision integer NOT NULL,
  discipline text NOT NULL,
  schema_id text NOT NULL,
  schema_name text NOT NULL,
  recorded_at timestamptz NOT NULL,
  recorded_source text NOT NULL DEFAULT 'file',
  duration_ms integer NOT NULL,
  split_marks jsonb NOT NULL,
  note text NOT NULL DEFAULT '',
  client_revision_ms bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ulc_video_measurement_catalog_fk FOREIGN KEY (organization_id, catalog_revision)
    REFERENCES ulc_linz_video_catalog(organization_id, revision),
  CONSTRAINT ulc_video_measurement_discipline_check CHECK (length(btrim(discipline)) BETWEEN 1 AND 100),
  CONSTRAINT ulc_video_measurement_schema_check CHECK (length(schema_id) BETWEEN 1 AND 100 AND length(schema_name) BETWEEN 1 AND 100),
  CONSTRAINT ulc_video_measurement_duration_check CHECK (duration_ms BETWEEN 0 AND 86400000),
  CONSTRAINT ulc_video_measurement_marks_check CHECK (jsonb_typeof(split_marks) = 'array' AND jsonb_array_length(split_marks) BETWEEN 2 AND 100),
  CONSTRAINT ulc_video_measurement_note_check CHECK (length(note) <= 1000),
  CONSTRAINT ulc_video_measurement_source_check CHECK (recorded_source IN ('metadata','manual','file','unknown')),
  CONSTRAINT ulc_video_measurement_client_revision_check CHECK (client_revision_ms > 0)
);
--> statement-breakpoint
CREATE INDEX ulc_video_measurement_org_date_idx ON ulc_linz_video_measurement(organization_id, recorded_at DESC);
--> statement-breakpoint
CREATE INDEX ulc_video_measurement_org_athlete_idx ON ulc_linz_video_measurement(organization_id, athlete_id, recorded_at DESC);
--> statement-breakpoint
-- Bearer secrets are stored ONLY as SHA-256 digests, with short lifetimes.
CREATE TABLE ulc_linz_video_sync_grant (
  token_hash text PRIMARY KEY NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  organization_id text NOT NULL,
  identity_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX ulc_video_sync_grant_expiry_idx ON ulc_linz_video_sync_grant(expires_at);
--> statement-breakpoint
-- Production has a separate non-owning ULC runtime role. New relations do not
-- inherit its historic table grants. Only these three new VideoLab tables may be
-- granted, and only inside the canonical neondb production database with the
-- expected app-specific role already present. Disposable local PostgreSQL
-- databases must never grant privileges to a shared cluster-global role;
-- their app permissions are provisioned explicitly by their own tests.
-- Other fresh-install targets require equivalent reviewed role provisioning.
DO $videolab_acl$
BEGIN
  IF current_database() = 'neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_application'
  ) THEN
    GRANT SELECT, INSERT ON TABLE public.ulc_linz_video_catalog TO ulc_linz_application;
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON TABLE public.ulc_linz_video_measurement TO ulc_linz_application;
    GRANT SELECT, INSERT, DELETE
      ON TABLE public.ulc_linz_video_sync_grant TO ulc_linz_application;
  END IF;
END;
$videolab_acl$;

--> statement-breakpoint
-- Treat VideoLab like protected training-subject history. The canonical
-- athlete ownership is immutable, including on an upsert.
CREATE FUNCTION ulc_linz_video_measurement_write_fence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fence$
BEGIN
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'VideoLab subject writes require READ COMMITTED isolation.'
      USING ERRCODE = '25001';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
    NEW.athlete_id IS DISTINCT FROM OLD.athlete_id
  ) THEN
    RAISE EXCEPTION 'VideoLab measurement subject ownership is immutable.'
      USING ERRCODE = '23514';
  END IF;

  PERFORM 1 FROM public.appbasis_athlete
   WHERE id = NEW.athlete_id
     AND organization_id = NEW.organization_id
     AND is_active = true
   FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VideoLab athlete must belong to active organization.'
      USING ERRCODE = '23514';
  END IF;

  -- Bind the measurement to its exact, immutable central catalog revision.
  IF NOT EXISTS (
    SELECT 1 FROM public.ulc_linz_video_catalog c
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(c.catalog->'disciplines') AS d(item)
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(c.catalog->'schemas') AS s(item)
    WHERE c.organization_id=NEW.organization_id AND c.revision=NEW.catalog_revision
      AND d.item->>'id'=NEW.discipline_id AND d.item->>'name'=NEW.discipline
      AND d.item->'active'='true'::jsonb
      AND s.item->>'id'=NEW.schema_id AND s.item->>'name'=NEW.schema_name
      AND s.item->'active'='true'::jsonb
      AND (pg_catalog.jsonb_array_length(s.item->'disciplineIds')=0
           OR s.item->'disciplineIds' ? NEW.discipline_id)
  ) THEN
    RAISE EXCEPTION 'VideoLab result has no authorized central catalog definition.'
      USING ERRCODE = '23514';
  END IF;

  -- Same subject lock key as ULC protected training-history writers.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      NEW.organization_id || pg_catalog.chr(31) || NEW.athlete_id, 0
    )
  );
  IF EXISTS (
    SELECT 1 FROM public.appbasis_athletes_deletion
    WHERE entity_type = 'athlete'
      AND organization_id = NEW.organization_id
      AND entity_id = NEW.athlete_id
  ) OR EXISTS (
    SELECT 1 FROM public.ulc_linz_training_subject_deletion
    WHERE organization_id = NEW.organization_id
      AND athlete_id = NEW.athlete_id
  ) THEN
    RAISE EXCEPTION 'VideoLab athlete has a deletion marker.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$fence$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION ulc_linz_video_measurement_write_fence() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_linz_video_measurement_subject_fence
BEFORE INSERT OR UPDATE ON ulc_linz_video_measurement
FOR EACH ROW EXECUTE FUNCTION ulc_linz_video_measurement_write_fence();

--> statement-breakpoint
-- Remove results when either canonical deletion marker is created. The
-- advisory lock serializes the marker+delete with in-flight measurement writes.
CREATE FUNCTION ulc_linz_video_erase_marked_athlete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $erase$
DECLARE
  target_organization text;
  target_athlete text;
BEGIN
  IF TG_TABLE_NAME = 'appbasis_athletes_deletion' THEN
    IF NEW.entity_type <> 'athlete' THEN RETURN NEW; END IF;
    target_organization := NEW.organization_id;
    target_athlete := NEW.entity_id;
  ELSE
    target_organization := NEW.organization_id;
    target_athlete := NEW.athlete_id;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      target_organization || pg_catalog.chr(31) || target_athlete, 0
    )
  );
  DELETE FROM public.ulc_linz_video_measurement
  WHERE organization_id = target_organization AND athlete_id = target_athlete;
  RETURN NEW;
END;
$erase$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION ulc_linz_video_erase_marked_athlete() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_linz_video_delete_on_athlete_marker
AFTER INSERT ON appbasis_athletes_deletion
FOR EACH ROW EXECUTE FUNCTION ulc_linz_video_erase_marked_athlete();
--> statement-breakpoint
CREATE TRIGGER ulc_linz_video_delete_on_training_subject_marker
AFTER INSERT ON ulc_linz_training_subject_deletion
FOR EACH ROW EXECUTE FUNCTION ulc_linz_video_erase_marked_athlete();
