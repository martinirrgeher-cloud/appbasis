-- T25 / ULC Linz: optional ONE-TIME synthetic U14 STAGING fixture.
--
-- REVIEWED BUT NOT EXECUTED by CI or a GitHub merge.
-- Apply only after a separate operator approval explicitly naming the
-- appbasis-ulc-linz-preview / appbasis_ulc_linz_preview database.
--
-- This single DO statement is atomic. If any assertion fails, PostgreSQL
-- rolls back all group, mapping and category inserts from this statement.
-- No schema migration, account, trainer, athlete, calendar, session or
-- production data is created, modified or copied.
DO $ulc_t25_stage_u14$
DECLARE
  v_org CONSTANT text := 'ulc-linz-preview';
  v_group CONSTANT text := '6db78c15-cbee-503c-a7f4-bc4f585c96b1';
  v_existing_categories integer;
BEGIN
  IF current_database() <> 'appbasis_ulc_linz_preview'
    OR current_user <> 'appbasis_ulc_linz_preview_application'
  THEN
    RAISE EXCEPTION 'T25 STOP: wrong database or principal';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles r
    WHERE r.rolname = current_user AND r.rolcanlogin AND NOT r.rolsuper
      AND NOT r.rolcreatedb AND NOT r.rolcreaterole
      AND NOT r.rolreplication AND NOT r.rolbypassrls
  ) THEN
    RAISE EXCEPTION 'T25 STOP: not the restricted Preview application principal';
  END IF;

  IF NOT (
    has_table_privilege(current_user, 'public.appbasis_training_group', 'SELECT')
    AND has_table_privilege(current_user, 'public.appbasis_training_group', 'INSERT')
    AND has_table_privilege(current_user, 'public.ulc_linz_training_module_group', 'SELECT')
    AND has_table_privilege(current_user, 'public.ulc_linz_training_module_group', 'INSERT')
    AND has_table_privilege(current_user, 'public.ulc_linz_youth_group_category', 'SELECT')
    AND has_table_privilege(current_user, 'public.ulc_linz_youth_group_category', 'INSERT')
  ) THEN
    RAISE EXCEPTION 'T25 STOP: Preview app role lacks necessary table privileges';
  END IF;

  -- Verify the expected existing Preview-only baseline before any INSERT.
  IF EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE organization_id = 'ulc-linz'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE organization_id = v_org
      AND id = '31845325-5617-47f4-86e2-26e6c8fc269d'
      AND name = 'Kindertraining'
      AND attendance_mode = 'trainer_roll_call'
      AND is_active
  ) OR NOT EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE organization_id = v_org
      AND id = '6d474a2e-c551-43c4-83cd-2800b661c679'
      AND name = 'Test U12 Montag'
      AND attendance_mode = 'trainer_roll_call'
      AND is_active
  ) OR NOT EXISTS (
    SELECT 1 FROM public.ulc_linz_training_module_group
    WHERE organization_id = v_org
      AND module_id = 'u12'
      AND group_id = '6d474a2e-c551-43c4-83cd-2800b661c679'
  ) THEN
    RAISE EXCEPTION 'T25 STOP: Preview organization, groups or U12 mapping changed';
  END IF;

  -- Reject collisions and a half-configured existing U14 fixture.
  IF EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE id = v_group AND (
      organization_id <> v_org OR name <> 'Test U14'
      OR short_name IS DISTINCT FROM 'U14'
      OR description IS DISTINCT FROM 'Synthetische U14-Testgruppe ohne Echtdaten'
      OR attendance_mode <> 'trainer_roll_call'
      OR NOT is_active OR sort_order <> 30
    )
  ) OR EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE organization_id = v_org AND name = 'Test U14'
      AND id <> v_group
  ) OR EXISTS (
    SELECT 1 FROM public.ulc_linz_training_module_group
    WHERE organization_id = v_org
      AND (module_id = 'u14' OR group_id = v_group)
      AND NOT (module_id = 'u14' AND group_id = v_group)
  ) THEN
    RAISE EXCEPTION 'T25 STOP: conflicting group ID, name or module mapping';
  END IF;

  SELECT count(*) INTO v_existing_categories
  FROM public.ulc_linz_youth_group_category
  WHERE organization_id = v_org AND training_area = 'u14';

  IF v_existing_categories NOT IN (0, 9) THEN
    RAISE EXCEPTION 'T25 STOP: incomplete/unknown Preview U14 category catalog';
  END IF;

  -- Only non-personal generic category taxonomy, same as the current
  -- protected production U14 catalog. Never copy users, groups or sessions.
  INSERT INTO public.appbasis_training_group
    (id, organization_id, name, short_name, description,
     is_active, sort_order, attendance_mode)
  VALUES
    (v_group, v_org, 'Test U14', 'U14',
     'Synthetische U14-Testgruppe ohne Echtdaten',
     true, 30, 'trainer_roll_call')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ulc_linz_training_module_group
    (organization_id, module_id, group_id)
  VALUES (v_org, 'u14', v_group)
  ON CONFLICT (organization_id, module_id) DO NOTHING;

  INSERT INTO public.ulc_linz_youth_group_category
    (organization_id, training_area, code, label, is_active, revision)
  SELECT v_org, 'u14', e.code, e.label, true, 1
  FROM (VALUES
    ('endurance', 'Ausdauer'),
    ('hurdles', 'Hürden'),
    ('jump', 'Sprung'),
    ('other', 'Sonstiges'),
    ('sprint', 'Sprint / Schnelligkeit'),
    ('strength', 'Kraft'),
    ('technique', 'Technik'),
    ('throw', 'Wurf / Stoß'),
    ('warmup', 'Aufwärmen')
  ) AS e(code, label)
  ON CONFLICT (organization_id, training_area, code) DO NOTHING;

  -- Verify every result, including that no extra/renamed category slipped in.
  -- Any failure automatically rolls back *all* changes from this DO.
  IF NOT EXISTS (
    SELECT 1 FROM public.appbasis_training_group
    WHERE id = v_group AND organization_id = v_org
      AND name = 'Test U14' AND short_name = 'U14'
      AND description = 'Synthetische U14-Testgruppe ohne Echtdaten'
      AND attendance_mode = 'trainer_roll_call'
      AND is_active AND sort_order = 30
  ) OR NOT EXISTS (
    SELECT 1 FROM public.ulc_linz_training_module_group
    WHERE organization_id = v_org
      AND module_id = 'u14' AND group_id = v_group
  ) THEN
    RAISE EXCEPTION 'T25 STOP: U14 group/module invariant failed';
  END IF;

  IF (SELECT count(*) FROM public.ulc_linz_youth_group_category
      WHERE organization_id = v_org AND training_area = 'u14') <> 9
     OR (SELECT count(*) FROM public.ulc_linz_youth_group_category c
         JOIN (VALUES
           ('endurance', 'Ausdauer'),
           ('hurdles', 'Hürden'),
           ('jump', 'Sprung'),
           ('other', 'Sonstiges'),
           ('sprint', 'Sprint / Schnelligkeit'),
           ('strength', 'Kraft'),
           ('technique', 'Technik'),
           ('throw', 'Wurf / Stoß'),
           ('warmup', 'Aufwärmen')
         ) AS e(code, label)
           ON c.code = e.code AND c.label = e.label
         WHERE c.organization_id = v_org AND c.training_area = 'u14'
           AND c.is_active AND c.revision = 1) <> 9
  THEN
    RAISE EXCEPTION 'T25 STOP: unexpected U14 category set or metadata';
  END IF;

  RAISE NOTICE 'T25 Preview U14 fixture complete: group+mapping+9 categories';
END;
$ulc_t25_stage_u14$;
