-- V28 source candidate only. Not a canonical or automatically applied migration.
-- Preserve the exact V27 predecessor (81 tables). Separate migration, ACL and release GO required.
LOCK TABLE public.ulc_linz_membership IN SHARE ROW EXCLUSIVE MODE NOWAIT;
-- Keep the global identity PK and all historical V27 constraints intact.
-- The unique pair is the target of an immediate tenant-bound FK.
CREATE UNIQUE INDEX ulc_linz_membership_identity_org_v28_uidx ON public.ulc_linz_membership (identity_id, organization_id);
CREATE TABLE public.ulc_linz_athlete_module_delegation (
  identity_id text NOT NULL,
  organization_id text NOT NULL,
  module_key text NOT NULL CHECK (module_key IN ('kindertraining','u12','u14','irrgeher','athletes','exercise_catalog','training_blocks','training_planning','training_documentation','countdown')),
  revision integer NOT NULL CHECK (revision > 0),
  role_revision integer NOT NULL CHECK (role_revision >= 0),
  state text NOT NULL CHECK (state IN ('pending','active')),
  level text NOT NULL CHECK (level IN ('none','view','edit')),
  scope jsonb,
  actor_principal_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (identity_id, module_key, revision),
  CONSTRAINT ulc_linz_delegation_identity_org_fk
    FOREIGN KEY (identity_id, organization_id) REFERENCES public.ulc_linz_membership(identity_id, organization_id)
    ON UPDATE RESTRICT ON DELETE CASCADE NOT DEFERRABLE,
  CHECK (length(organization_id) BETWEEN 1 AND 200 AND organization_id=btrim(organization_id)),
  CHECK (CASE WHEN level='none' THEN scope IS NULL
    WHEN scope IS NULL OR jsonb_typeof(scope)<>'object' THEN false
    WHEN module_key IN ('exercise_catalog','training_blocks') THEN scope='{"kind":"shared"}'::jsonb
    WHEN module_key='countdown' THEN scope='{"kind":"personal"}'::jsonb
    WHEN scope IN ('{"kind":"own"}'::jsonb,'{"kind":"organization"}'::jsonb) THEN true
    WHEN scope->>'kind'='groups' AND (scope - 'kind' - 'groupIds')='{}'::jsonb
      AND jsonb_typeof(scope->'groupIds')='array'
      THEN jsonb_array_length(scope->'groupIds') BETWEEN 1 AND 100
    ELSE false END IS TRUE)
);
REVOKE ALL ON TABLE public.ulc_linz_athlete_module_delegation FROM PUBLIC;
-- All source-candidate administrative writes use state=pending. Only a future
-- separately reviewed activation transaction may append state=active.
-- No default grants and no scope backfill. The runtime cannot self-admit V28.
-- The protected administrative service locks the same-organization membership,
-- role and current revision and validates each group before appending a row.
