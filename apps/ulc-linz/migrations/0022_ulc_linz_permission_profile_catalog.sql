-- AP5.1: versioned organization TEMPLATE configuration, not technical roles.
-- Source only; separate database operator approval required. No account mutation.
CREATE TABLE public.ulc_linz_permission_profile_catalog (
  organization_id text NOT NULL CHECK (length(organization_id) BETWEEN 1 AND 200 AND organization_id=btrim(organization_id)),
  revision integer NOT NULL CHECK (revision > 0),
  profiles jsonb NOT NULL CHECK (
    CASE WHEN jsonb_typeof(profiles)='array' THEN jsonb_array_length(profiles) BETWEEN 6 AND 500 ELSE false END
  ),
  actor_principal_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, revision)
);
--> statement-breakpoint
REVOKE ALL ON TABLE public.ulc_linz_permission_profile_catalog FROM PUBLIC;
--> statement-breakpoint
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
