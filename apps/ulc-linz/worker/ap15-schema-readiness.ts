/** AP15 additive V26 bridge: no new objects = NULL, partial/unsafe = false.
 * Keep historical admissions intact; 78 tables require this explicit probe.
 * No table data is read. Migration review additionally pins CHECK/index definitions.
 */
export const ULC_AP15_SCHEMA_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_masterdata_review') IS NULL
 AND to_regclass('public.ulc_linz_person_created_event') IS NULL THEN NULL
WHEN to_regclass('public.ulc_linz_masterdata_review') IS NULL
 OR to_regclass('public.ulc_linz_person_created_event') IS NULL THEN false
ELSE COALESCE(
  (SELECT count(*) FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_masterdata_review') AND relkind='r' AND relpersistence='p' AND NOT relrowsecurity AND NOT relforcerowsecurity AND pg_get_userbyid(relowner)=pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog'))))=1
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attname)
 FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
 WHERE a.attrelid=to_regclass('public.ulc_linz_masterdata_review') AND a.attnum>0 AND NOT a.attisdropped)='[["created_at","timestamp with time zone",true,"now()"],["created_by","text",false,null],["created_revision","integer",true,null],["organization_id","text",true,null],["reviewed_at","timestamp with time zone",false,null],["reviewed_by","text",false,null],["reviewed_revision","integer",false,null],["status","text",true,"''pending''::text"],["target_value_id","text",false,null],["value_id","text",true,null],["value_kind","text",true,null]]'::jsonb
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_masterdata_review') AND contype='c' AND convalidated)=11
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_masterdata_review') AND contype='f' AND convalidated)=2
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_masterdata_review') AND contype='p' AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (organization_id, value_kind, value_id)')
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_masterdata_review') AND NOT convalidated)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_masterdata_review') AND indexrelid=to_regclass('public.ulc_linz_masterdata_review_pending_idx') AND indisvalid AND indisready)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND c.conkey=ARRAY[a.attnum] WHERE c.conrelid=to_regclass('public.ulc_linz_masterdata_review') AND c.contype='f' AND c.convalidated AND a.attname='created_by' AND c.confrelid=to_regclass('public."user"') AND c.confdeltype='n')
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND c.conkey=ARRAY[a.attnum] WHERE c.conrelid=to_regclass('public.ulc_linz_masterdata_review') AND c.contype='f' AND c.convalidated AND a.attname='reviewed_by' AND c.confrelid=to_regclass('public."user"') AND c.confdeltype='n')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_masterdata_review'),'SELECT')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_masterdata_review'),'INSERT')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_masterdata_review'),'UPDATE')
  AND NOT has_table_privilege(current_user,to_regclass('public.ulc_linz_masterdata_review'),'DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege('public',to_regclass('public.ulc_linz_masterdata_review'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege(current_user,to_regclass('public.ulc_linz_masterdata_review'),'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION,DELETE WITH GRANT OPTION')
  AND (SELECT count(*) FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_person_created_event') AND relkind='r' AND relpersistence='p' AND NOT relrowsecurity AND NOT relforcerowsecurity AND pg_get_userbyid(relowner)=pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog'))))=1
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attname)
 FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
 WHERE a.attrelid=to_regclass('public.ulc_linz_person_created_event') AND a.attnum>0 AND NOT a.attisdropped)='[["athlete_id","text",false,null],["created_at","timestamp with time zone",true,"now()"],["created_by","text",false,null],["organization_id","text",true,null],["person_id","text",true,null],["person_kind","text",true,null],["trainer_id","text",false,null]]'::jsonb
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_person_created_event') AND contype='c' AND convalidated)=5
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_person_created_event') AND contype='f' AND convalidated)=3
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_person_created_event') AND contype='p' AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (organization_id, person_kind, person_id)')
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_person_created_event') AND NOT convalidated)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_person_created_event') AND indexrelid=to_regclass('public.ulc_linz_person_created_event_recent_idx') AND indisvalid AND indisready)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND c.conkey=ARRAY[a.attnum] WHERE c.conrelid=to_regclass('public.ulc_linz_person_created_event') AND c.contype='f' AND c.convalidated AND a.attname='athlete_id' AND c.confrelid=to_regclass('public.appbasis_athlete') AND c.confdeltype='c')
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND c.conkey=ARRAY[a.attnum] WHERE c.conrelid=to_regclass('public.ulc_linz_person_created_event') AND c.contype='f' AND c.convalidated AND a.attname='trainer_id' AND c.confrelid=to_regclass('public.appbasis_trainer') AND c.confdeltype='c')
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND c.conkey=ARRAY[a.attnum] WHERE c.conrelid=to_regclass('public.ulc_linz_person_created_event') AND c.contype='f' AND c.convalidated AND a.attname='created_by' AND c.confrelid=to_regclass('public."user"') AND c.confdeltype='n')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_person_created_event'),'SELECT')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_person_created_event'),'INSERT')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_person_created_event'),'DELETE')
  AND NOT has_table_privilege(current_user,to_regclass('public.ulc_linz_person_created_event'),'UPDATE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege('public',to_regclass('public.ulc_linz_person_created_event'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege(current_user,to_regclass('public.ulc_linz_person_created_event'),'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION,DELETE WITH GRANT OPTION'),false)
END
`;
