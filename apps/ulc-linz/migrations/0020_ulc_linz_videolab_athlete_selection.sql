-- VL-06: app-owned, explicit athlete opt-in. No module schema mutation.
-- Absent preference means disabled. The existing deletion fences are extended.
CREATE TABLE ulc_linz_video_athlete_selection (
  organization_id text NOT NULL,
  athlete_id text NOT NULL REFERENCES appbasis_athlete(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (organization_id, athlete_id)
);
--> statement-breakpoint
CREATE FUNCTION ulc_linz_video_athlete_selection_fence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $selection$
BEGIN
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'VideoLab selection requires READ COMMITTED.' USING ERRCODE='25001';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.athlete_id IS DISTINCT FROM OLD.athlete_id) THEN
    RAISE EXCEPTION 'VideoLab selection ownership is immutable.' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM public.appbasis_athlete WHERE id=NEW.athlete_id
    AND organization_id=NEW.organization_id AND is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VideoLab selection athlete not active in organization.' USING ERRCODE='23514';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    NEW.organization_id || pg_catalog.chr(31) || NEW.athlete_id,0));
  IF EXISTS (SELECT 1 FROM public.appbasis_athletes_deletion
    WHERE organization_id=NEW.organization_id AND entity_type='athlete' AND entity_id=NEW.athlete_id)
    OR EXISTS (SELECT 1 FROM public.ulc_linz_training_subject_deletion
    WHERE organization_id=NEW.organization_id AND athlete_id=NEW.athlete_id) THEN
    RAISE EXCEPTION 'VideoLab selection blocked by deletion marker.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$selection$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION ulc_linz_video_athlete_selection_fence() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_linz_video_selection_subject_fence
BEFORE INSERT OR UPDATE ON ulc_linz_video_athlete_selection
FOR EACH ROW EXECUTE FUNCTION ulc_linz_video_athlete_selection_fence();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION ulc_linz_video_measurement_write_fence()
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
  IF NOT EXISTS (SELECT 1 FROM public.ulc_linz_video_athlete_selection v
    WHERE v.organization_id=NEW.organization_id AND v.athlete_id=NEW.athlete_id AND v.enabled) THEN
    RAISE EXCEPTION 'VideoLab athlete not enabled.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fence$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION ulc_linz_video_erase_marked_athlete()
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
  DELETE FROM public.ulc_linz_video_athlete_selection
  WHERE organization_id=target_organization AND athlete_id=target_athlete;
  RETURN NEW;
END;
$erase$;
--> statement-breakpoint
DO $vl06_acl$
BEGIN
  IF current_database()='neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_application'
  ) THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.ulc_linz_video_athlete_selection TO ulc_linz_application;
  END IF;
END;
$vl06_acl$;
