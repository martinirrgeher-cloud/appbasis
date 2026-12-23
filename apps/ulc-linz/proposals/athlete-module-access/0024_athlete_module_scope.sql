-- Source candidate only: integrate into the versioned manifest and release/restore
-- contracts before any deployment. Never execute against a live database ad hoc.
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
