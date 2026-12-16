-- AP5.1: versioned organization-owned templates, NOT technical roles or grants.
-- SOURCE ONLY. Execute only through a separately approved schema-v23 operator.
CREATE TABLE public.ulc_linz_permission_profile_catalog (
  organization_id text NOT NULL CONSTRAINT ulc_role_profile_org_check CHECK (length(organization_id) BETWEEN 1 AND 200 AND organization_id=btrim(organization_id)),
  revision integer NOT NULL CONSTRAINT ulc_role_profile_revision_check CHECK (revision > 0),
  profiles jsonb NOT NULL CONSTRAINT ulc_role_profile_array_check CHECK (jsonb_typeof(profiles)='array')
    CONSTRAINT ulc_role_profile_array_size_check CHECK (jsonb_array_length(profiles) BETWEEN 6 AND 500),
  actor_principal_id text NOT NULL CONSTRAINT ulc_role_profile_actor_check CHECK (length(actor_principal_id) BETWEEN 1 AND 200 AND actor_principal_id=btrim(actor_principal_id)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, revision)
);
--> statement-breakpoint
REVOKE ALL ON TABLE public.ulc_linz_permission_profile_catalog FROM PUBLIC;
--> statement-breakpoint
-- Preserve the exact AP5 defaults for every existing organization. New
-- organizations receive the same defaults on read and their first save.
INSERT INTO public.ulc_linz_permission_profile_catalog(organization_id,revision,profiles,actor_principal_id)
SELECT DISTINCT organization_id,1,$ap51$[{"id":"administrator","name":"Administrator","description":"Alle App-Module, technische Administratorrolle bleibt separat","sourceRole":"admin","modules":[{"key":"kindertraining","level":"edit"},{"key":"u12","level":"edit"},{"key":"u14","level":"edit"},{"key":"athletes","level":"none"},{"key":"exercise_catalog","level":"edit"},{"key":"training_blocks","level":"edit"},{"key":"training_planning","level":"edit"},{"key":"training_documentation","level":"edit"},{"key":"countdown","level":"edit"},{"key":"videolab_statistics","level":"edit"}],"active":true},{"id":"kindertrainer","name":"Kindertrainer","description":"Kindertraining, U12 und U14 betreuen","sourceRole":"trainer","modules":[{"key":"kindertraining","level":"edit"},{"key":"u12","level":"edit"},{"key":"u14","level":"edit"},{"key":"athletes","level":"none"},{"key":"exercise_catalog","level":"none"},{"key":"training_blocks","level":"none"},{"key":"training_planning","level":"none"},{"key":"training_documentation","level":"none"},{"key":"countdown","level":"edit"},{"key":"videolab_statistics","level":"none"}],"active":true},{"id":"leistungstrainer","name":"Leistungstrainer","description":"Planung, Katalog und Training","sourceRole":"trainer","modules":[{"key":"kindertraining","level":"view"},{"key":"u12","level":"none"},{"key":"u14","level":"none"},{"key":"athletes","level":"edit"},{"key":"exercise_catalog","level":"edit"},{"key":"training_blocks","level":"edit"},{"key":"training_planning","level":"edit"},{"key":"training_documentation","level":"edit"},{"key":"countdown","level":"edit"},{"key":"videolab_statistics","level":"edit"}],"active":true},{"id":"funktionaer","name":"Funktionär","description":"Vereinsorganisation und Einsicht – ohne Systemadministration","sourceRole":"functionary","modules":[{"key":"kindertraining","level":"none"},{"key":"u12","level":"none"},{"key":"u14","level":"none"},{"key":"athletes","level":"view"},{"key":"exercise_catalog","level":"view"},{"key":"training_blocks","level":"view"},{"key":"training_planning","level":"view"},{"key":"training_documentation","level":"view"},{"key":"countdown","level":"view"},{"key":"videolab_statistics","level":"view"}],"active":true},{"id":"athlet","name":"Athlet","description":"Persönliche Trainingsdokumentation und Countdown","sourceRole":"athlete","modules":[{"key":"kindertraining","level":"none"},{"key":"u12","level":"none"},{"key":"u14","level":"none"},{"key":"athletes","level":"none"},{"key":"exercise_catalog","level":"none"},{"key":"training_blocks","level":"none"},{"key":"training_planning","level":"none"},{"key":"training_documentation","level":"view"},{"key":"countdown","level":"edit"},{"key":"videolab_statistics","level":"none"}],"active":true},{"id":"eltern","name":"Eltern","description":"Countdown lesen; Eltern-Doku derzeit nicht verfügbar","sourceRole":"parent","modules":[{"key":"kindertraining","level":"none"},{"key":"u12","level":"none"},{"key":"u14","level":"none"},{"key":"athletes","level":"none"},{"key":"exercise_catalog","level":"none"},{"key":"training_blocks","level":"none"},{"key":"training_planning","level":"none"},{"key":"training_documentation","level":"none"},{"key":"countdown","level":"view"},{"key":"videolab_statistics","level":"none"}],"active":true}]$ap51$::jsonb,'system:ap5.1-initial'
FROM public.ulc_linz_membership;
--> statement-breakpoint
-- No UPDATE, DELETE, TRUNCATE, role or grant administration privileges.
DO $profiles_acl$
BEGIN
  IF current_database()='neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_application'
  ) THEN
    GRANT SELECT, INSERT ON TABLE public.ulc_linz_permission_profile_catalog TO ulc_linz_application;
  END IF;
  IF current_database()='neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_backup'
  ) THEN
    GRANT SELECT ON TABLE public.ulc_linz_permission_profile_catalog TO ulc_linz_backup;
  END IF;
END;
$profiles_acl$;
