-- V27 lifecycle overlay (V26 predecessor). Separate release approval required.
-- Execute the entire migration in one transaction. Fence concurrent membership writes during backfill.
LOCK TABLE public.ulc_linz_membership IN SHARE ROW EXCLUSIVE MODE NOWAIT;
--> statement-breakpoint
CREATE TABLE public.ulc_linz_athlete_module_scope (
  identity_id text NOT NULL REFERENCES public.ulc_linz_membership(identity_id) ON DELETE CASCADE,
  organization_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  connection_scope jsonb,
  statistics_scope jsonb,
  statistics_level text NOT NULL CHECK (statistics_level IN ('none','view','edit')),
  actor_principal_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (identity_id, revision),
  CHECK (connection_scope IS NULL OR jsonb_typeof(connection_scope)='object'),
  CHECK ((statistics_level='none' AND statistics_scope IS NULL) OR
         (statistics_level<>'none' AND statistics_scope IS NOT NULL AND jsonb_typeof(statistics_scope)='object'))
);
--> statement-breakpoint
INSERT INTO public.appbasis_permission_capability(capability_id)
VALUES ('ulc-linz:module:videolab:view') ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Retain the original athlete-account association after a role change.
-- The FK is deferred so existing provisioning INSERT statements still work.
CREATE TABLE public.ulc_linz_athlete_identity_reservation (
  subject_id text PRIMARY KEY,
  identity_id text NOT NULL UNIQUE REFERENCES public.ulc_linz_membership(identity_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  organization_id text NOT NULL
);
--> statement-breakpoint
INSERT INTO public.ulc_linz_athlete_identity_reservation(subject_id,identity_id,organization_id)
SELECT subject_id,identity_id,organization_id FROM public.ulc_linz_membership WHERE source_role='athlete';
--> statement-breakpoint
CREATE FUNCTION public.ulc_linz_reserve_athlete_identity() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.source_role = 'athlete' THEN
    INSERT INTO public.ulc_linz_athlete_identity_reservation(subject_id,identity_id,organization_id)
    VALUES (NEW.subject_id,NEW.identity_id,NEW.organization_id)
    ON CONFLICT(subject_id) DO NOTHING;
    IF NOT EXISTS (SELECT 1 FROM public.ulc_linz_athlete_identity_reservation
      WHERE subject_id=NEW.subject_id AND identity_id=NEW.identity_id AND organization_id=NEW.organization_id) THEN
      RAISE EXCEPTION 'Athlete identity already reserved' USING ERRCODE='23505', CONSTRAINT='ulc_linz_athlete_identity_reservation_pkey';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ulc_linz_reserve_athlete_identity() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_linz_reserve_athlete_identity
AFTER INSERT OR UPDATE OF source_role,subject_id,organization_id ON public.ulc_linz_membership
FOR EACH ROW EXECUTE FUNCTION public.ulc_linz_reserve_athlete_identity();
--> statement-breakpoint
CREATE TABLE public.ulc_linz_user_role_change (
  identity_id text NOT NULL REFERENCES public.ulc_linz_membership(identity_id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision>0),
  organization_id text NOT NULL,
  previous_role text NOT NULL CHECK (previous_role IN ('athlete','trainer')),
  next_role text NOT NULL CHECK (next_role IN ('athlete','trainer') AND next_role<>previous_role),
  previous_subject_id text NOT NULL,
  next_subject_id text NOT NULL,
  actor_principal_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(identity_id,revision)
);
