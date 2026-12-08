-- T54 proposed narrow privilege: PREPARE ONLY, NOT RUN.
-- Separate operator approval and isolated Stage first, then Production.
-- No schema/table/secret/role creation or other permission broadening.
BEGIN;
DO $$
DECLARE app_role text;
BEGIN
  app_role := CASE current_database()
    WHEN 'appbasis_ulc_linz_preview' THEN 'appbasis_ulc_linz_preview_application'
    WHEN 'neondb' THEN 'ulc_linz_application'
    ELSE NULL END;
  IF app_role IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=app_role AND NOT rolsuper)
     OR to_regclass('public.ulc_linz_exercise_option') IS NULL
     OR NOT has_table_privilege(app_role,'public.ulc_linz_exercise_option','SELECT')
     OR NOT has_table_privilege(app_role,'public.ulc_linz_exercise_option','UPDATE')
     OR NOT has_table_privilege(app_role,'public.ulc_linz_exercise_option','INSERT')
  THEN
    RAISE EXCEPTION 'T54 STOP: target DB/role/previous privileges mismatch';
  END IF;
  IF has_table_privilege(app_role,'public.ulc_linz_exercise_option','DELETE') THEN
    RAISE EXCEPTION 'T54 STOP: DELETE privilege already exists; investigate before rerun';
  END IF;
  EXECUTE format('GRANT DELETE ON TABLE public.ulc_linz_exercise_option TO %I',app_role);
END $$;
COMMIT;
