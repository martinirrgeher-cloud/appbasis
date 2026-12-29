import {candidateV28Inventory,V28_INTEGRITY_SQL} from "./ulc-linz-v28-admission-candidate.mjs";
import {ulcV28CatalogShapeSql,ulcV28FingerprintPinned,V28_CATALOG_SQL,V28_TENANT_FENCE_SQL} from "../apps/ulc-linz/worker/v28-schema-contract.ts";
import {readUlcSchemaCatalog,ULC_SCHEMA_REGISTRY_PATH,reviewedUlcInventoryIdentity} from "./ulc-linz-production-only-schema-catalog.mjs";
import {ULC_PUBLIC_TABLE_INVENTORY_SQL,ulcSchemaInventoryProfiles} from "../apps/ulc-linz/worker/schema-inventory-contract.ts";
import { ULC_V27_RESTORE_STRUCTURE_SQL } from "./ulc-linz-v27-restore-shape.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ULC_AP15_RESTORE_STRUCTURE_SQL } from "./ulc-linz-ap15-restore-shape.mjs";
import { ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL } from "../apps/ulc-linz/worker/role-profile-schema-readiness.ts";

const schemaProfiles=ulcSchemaInventoryProfiles(JSON.parse(readFileSync(new URL("../"+ULC_SCHEMA_REGISTRY_PATH,import.meta.url),"utf8")));
function exactInventorySql(catalog,version){
  const profile=schemaProfiles.find(p=>p.version===version);
  const identity=reviewedUlcInventoryIdentity(catalog,version);
  if(!profile||profile.tableCount!==identity.tableCount||profile.inventorySha256!==identity.inventorySha256)
    throw Error("K2 missing or mismatched reviewed schema profile "+version);
  return ULC_PUBLIC_TABLE_INVENTORY_SQL+"='"+identity.inventorySha256+"'";
}

export const ULC_BACKUP_PREFIX = "appbasis/ulc-linz/pilot/db/";
export const ULC_BACKUP_APP_ID = "ulc-linz";

export const ULC_REQUIRED_OWNER_TABLES = Object.freeze([
  "user",                           // Identity
  "appbasis_permission_principal",  // Permissions
  "appbasis_athlete",               // Athletes
  "appbasis_exercise_catalog_item", // Exercise catalog
  "appbasis_training_block",        // Training blocks
  "appbasis_training_documentation",// Training documentation
  "appbasis_training_plan",         // Training plans
  "ulc_linz_membership",            // ULC-owned attendance and lifecycle
]);

/**
 * Lightweight minimum installed-schema gate for all eight declared owners.
 * This is deliberately NOT a complete migration or restore fingerprint proof.
 */
export function ulcRequiredOwnerSchemaSql() {
  return "SELECT " + ULC_REQUIRED_OWNER_TABLES.map((table) =>
    "to_regclass('public.\"" + table + "\"') IS NOT NULL"
  ).join(" AND ");
}


/** Production backup and restore minimum presence gate: V26 may only be
 * present as the complete reviewed pair. No runtime ACL proof is claimed.
 * The actual encrypted dump requires SELECT access to all tables; the
 * isolated restore additionally requires the entire integrity contract.
 */
export function ulcK2OwnerSchemaSql(databaseName) {
  const minimum=ulcRequiredOwnerSchemaSql();
  if (databaseName !== "neondb") return minimum;
  const catalog=readUlcSchemaCatalog();
  const count="(SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public')";
  const probe="("+ULC_AP15_RESTORE_STRUCTURE_SQL+")";
  const v27="("+ULC_V27_RESTORE_STRUCTURE_SQL+")";
  return minimum+" AND (("+v27+" IS NULL AND (("+count+"<="+catalog[24].tableCount+" AND "+probe+" IS NULL) OR ("+count+"="+catalog[26].tableCount+" AND "+exactInventorySql(catalog,26)+" AND "+probe+" IS TRUE))) OR ("+count+"="+catalog[27].tableCount+" AND "+exactInventorySql(catalog,27)+" AND "+probe+" IS TRUE AND "+v27+" IS TRUE))";
}

/** Explicit V28-only source path. Historical workflows continue to call the
 * legacy functions. This mode cannot generate an executable query until the
 * independent catalog fingerprint has been pinned in reviewed source. */
function v28K2Predicate(shape) {
  const inventory=candidateV28Inventory(readUlcSchemaCatalog(27)[27]);
  const names=inventory.tables.map(t=>"'"+t.replaceAll("'","''")+"'").join(",");
  const identity=reviewedUlcInventoryIdentity({28:inventory},28);
  return "((SELECT array_agg(tablename::text ORDER BY tablename::text COLLATE \"C\") FROM pg_catalog.pg_tables WHERE schemaname='public')=ARRAY["+names+"]::text[] AND "+ULC_PUBLIC_TABLE_INVENTORY_SQL+"='"+identity.inventorySha256+"' AND ("+shape+") AND (SELECT v.tenant_bound AND v.revisions_valid FROM ("+V28_INTEGRITY_SQL+") v))";
}
function v28BackupOwnerSql(extra) {
  return ulcRequiredOwnerSchemaSql()+" AND ("+ULC_AP15_RESTORE_STRUCTURE_SQL+") IS TRUE AND ("+ULC_V27_RESTORE_STRUCTURE_SQL+") IS TRUE AND "+extra;
}
export function ulcV28BackupOwnerSchemaSql(databaseName) {
  if(databaseName!=="neondb")throw Error("K2 V28 STOP: production database binding required.");
  if(!ulcV28FingerprintPinned())throw Error("K2 V28 STOP: independently reproduced catalog fingerprint missing.");
  return v28BackupOwnerSql(v28K2Predicate(ulcV28CatalogShapeSql()));
}
export function ulcV28RestoreIntegritySql(databaseName) {
  if(databaseName!=="neondb")throw Error("K2 V28 STOP: production database binding required.");
  if(!ulcV28FingerprintPinned())throw Error("K2 V28 STOP: independently reproduced catalog fingerprint missing.");
  return restoreIntegritySql(databaseName,v28K2Predicate(ulcV28CatalogShapeSql()));
}

/**
 * Read-only CI rehearsal of the exact V28 K2 predicates, not an admission,
 * backup execution, production schema pin or restore-promotion path.
 * Both the requested and actual database must be in the existing disposable
 * K2 namespace, using the local rehearsal owner and a read-only transaction.
 * The reference is test evidence only; live V28 entrypoints still require
 * the independently reviewed immutable source seal above.
 */
export function ulcV28IsolatedK2EvidenceSql({databaseName,phase,referenceSha256}={}) {
  if(typeof databaseName!=="string"||!/^ulc_k2_integrity_[0-9a-f]{12}$/.test(databaseName)
    ||typeof referenceSha256!=="string"||! /^[0-9a-f]{64}$/.test(referenceSha256)
    ||!["backup","restore"].includes(phase))throw Error("K2 V28 isolated evidence input denied.");
  const shape="("+V28_TENANT_FENCE_SQL+") AND COALESCE((SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='"+referenceSha256+"' FROM ("+V28_CATALOG_SQL+") v),FALSE)";
  const extra=v28K2Predicate(shape);
  const proof=phase==="backup"
    ? v28BackupOwnerSql(extra)
    : restoreIntegritySql("neondb",extra);
  return "SELECT CASE WHEN current_database()='"+databaseName+"' AND current_user='postgres' AND session_user='postgres' AND current_setting('transaction_read_only')='on' THEN COALESCE((SELECT proof.ready FROM ("+proof+") AS proof(ready)),FALSE) ELSE FALSE END AS isolated_integrity_ok";
}

/**
 * The K2 archive and isolated restore deliberately omit source ACLs. PostgreSQL
 * therefore assigns default PUBLIC EXECUTE to restored functions. Reconstruct
 * ONLY the fixed reviewed deny-EXECUTE fence permissions in the disposable DB,
 * before the unchanged structural attestation. This is not a source ACL proof,
 * not a role restoration, and not a production/quarantine promotion operation.
 * Historical schemas may lack later functions; the structure gate independently
 * rejects any missing required function, altered definition or disabled trigger.
 */
export const ULC_OFFLINE_RESTORE_FENCE_FUNCTIONS=Object.freeze([
  "public.ulc_linz_video_measurement_write_fence()",
  "public.ulc_linz_video_erase_marked_athlete()",
  "public.ulc_video_distance_fence()",
  "public.ulc_video_distance_catalog_fence()",
  "public.ulc_linz_video_athlete_selection_fence()",
  "public.ulc_linz_video_statistic_delete(text,text)",
  "public.ulc_linz_video_statistic_write_fence()"
]);
export function ulcOfflineRestoreFenceAclSql(){
  const signatures=[...ULC_OFFLINE_RESTORE_FENCE_FUNCTIONS,"public.ulc_linz_reserve_athlete_identity()"].map(x=>"'"+x+"'").join(",");
  return "DO $k2_offline_acl$ DECLARE signature text; BEGIN " +
    "IF current_database()<>'ulc_k2_recovered' AND current_database() !~ '^ulc_k2_integrity_[0-9a-f]{12}$' THEN " +
    "RAISE EXCEPTION 'K2 offline ACL reconstruction requires a disposable restore database'; END IF; " +
    "FOREACH signature IN ARRAY ARRAY["+signatures+"] LOOP " +
    "IF pg_catalog.to_regprocedure(signature) IS NOT NULL THEN " +
    "EXECUTE 'REVOKE EXECUTE ON FUNCTION ' || signature || ' FROM PUBLIC'; END IF; " +
    "END LOOP; END; $k2_offline_acl$;";
}

/**
 * Read-only structural integrity attestation for an isolated K2 restore.
 * It never scans or returns personal rows. For both the historical 69-table and current 70-table neondb
 * production layout, require all eight app owners, all five published write
 * fences and no NOT VALID constraints. Any future intentional schema change
 * must be reviewed here explicitly. Historical preview archives retain the
 * existing minimal owner-presence check; they must not be represented as a
 * production-quality 69-table restore.
 *
 * This query is exclusively for the disconnected quarantine destination.
 * It is NOT a row-by-row/source snapshot, media, ACL or privacy proof.
 */
export function ulcRestoreIntegritySql(databaseName) {
  return restoreIntegritySql(databaseName);
}
function restoreIntegritySql(databaseName,v28Predicate) {
  const name = assertUlcDatabaseName(databaseName);
  const owners = "(" + ulcRequiredOwnerSchemaSql().replace(/^SELECT\s+/, "") + ")";
  if (name !== "neondb") return "SELECT " + owners + " AS restored_integrity_ok";

  const catalog=readUlcSchemaCatalog();
  const expected = [
    ["ulc_linz_training_attendance", "ulc_linz_training_attendance_subject_fence", "ulc_linz_training_subject_write_fence"],
    ["ulc_linz_training_registration", "ulc_linz_training_registration_subject_fence", "ulc_linz_training_subject_write_fence"],
    ["ulc_linz_training_registration_change", "ulc_linz_training_registration_change_subject_fence", "ulc_linz_training_subject_write_fence"],
    ["appbasis_training_documentation", "appbasis_training_documentation_guard_root", "appbasis_training_documentation_guard_root_insert"],
    ["appbasis_training_documentation_revision", "appbasis_training_documentation_guard_revision", "appbasis_training_documentation_guard_revision_write"],
  ];
  const values = expected.map(row => "(" + row.map(value => "'" + value + "'").join(",") + ")").join(",\n      ");
  // The canonical v2 manifest produces 69 public tables. T29 expanded
  // Production to 70 with a separately approved dynamic catalog-option table.
  // Both historic v2 backups and current T29 backups remain recoverable.
  // Never accept a 70th arbitrary table in place of that exact object.
  const optionalTable = "public.ulc_linz_exercise_option";
  const optionReg = "to_regclass('" + optionalTable + "')";
  const publicTables = "(SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public')";
  // Exact PostgreSQL-18 catalog signatures of the reviewed T29 CREATE TABLE
  // and CREATE INDEX definitions (tooling/ulc-linz-t29-exercise-options-migration.sql).
  // Names or a matching table count alone must never attest an altered contract.
  const optionColumns = [["created_at","timestamp with time zone",true,"now()"],["input_type","text",false,null],["is_active","boolean",true,"true"],["key","text",true,null],["kind","text",true,null],["label","text",true,null],["organization_id","text",true,null],["parent_key","text",false,null],["revision","integer",true,"1"],["sort_order","integer",true,"10"],["unit","text",true,"''::text"],["updated_at","timestamp with time zone",true,"now()"]];
  const optionConstraints = [["ulc_linz_exercise_option_check","c","CHECK ((kind = 'subcategory'::text) = (parent_key IS NOT NULL))"],["ulc_linz_exercise_option_check1","c","CHECK ((kind = 'parameter'::text) = (input_type IS NOT NULL))"],["ulc_linz_exercise_option_check2","c","CHECK (kind = 'parameter'::text OR unit = ''::text)"],["ulc_linz_exercise_option_input_type_check","c","CHECK (input_type IS NULL OR (input_type = ANY (ARRAY['number'::text, 'text'::text])))"],["ulc_linz_exercise_option_key_check","c","CHECK (key ~ '^[a-z][a-z0-9_]{0,79}$'::text)"],["ulc_linz_exercise_option_kind_check","c","CHECK (kind = ANY (ARRAY['category'::text, 'subcategory'::text, 'material'::text, 'parameter'::text]))"],["ulc_linz_exercise_option_label_check","c","CHECK (char_length(label) >= 1 AND char_length(label) <= 100 AND label = btrim(label) AND label !~ '[[:cntrl:]]'::text)"],["ulc_linz_exercise_option_organization_id_check","c","CHECK (char_length(organization_id) >= 1 AND char_length(organization_id) <= 200 AND organization_id = btrim(organization_id))"],["ulc_linz_exercise_option_parent_key_check","c","CHECK (parent_key IS NULL OR parent_key ~ '^[a-z][a-z0-9_]{0,79}$'::text)"],["ulc_linz_exercise_option_pkey","p","PRIMARY KEY (organization_id, kind, key)"],["ulc_linz_exercise_option_revision_check","c","CHECK (revision >= 1)"],["ulc_linz_exercise_option_sort_order_check","c","CHECK (sort_order >= 0 AND sort_order <= 100000)"],["ulc_linz_exercise_option_unit_check","c","CHECK (char_length(unit) <= 20 AND unit = btrim(unit))"]];
  const optionIndexes = [["ulc_linz_exercise_option_active_label_uq",true,true,false,"CREATE UNIQUE INDEX ulc_linz_exercise_option_active_label_uq ON public.ulc_linz_exercise_option USING btree (organization_id, kind, COALESCE(parent_key, ''::text), lower(label)) WHERE is_active"],["ulc_linz_exercise_option_pkey",true,true,true,"CREATE UNIQUE INDEX ulc_linz_exercise_option_pkey ON public.ulc_linz_exercise_option USING btree (organization_id, kind, key)"]];
  const jsonLiteral = value => "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";
  const optionShape = [
    optionReg + " IS NOT NULL",
    "(SELECT count(*) FROM pg_catalog.pg_class WHERE oid=" + optionReg + " AND relkind='r')=1",
    "(SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod)," +
      "a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attname)" +
      " FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d" +
      " ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=" + optionReg +
      " AND a.attnum>0 AND NOT a.attisdropped)=" + jsonLiteral(optionColumns),
    "(SELECT jsonb_agg(jsonb_build_array(conname,contype,pg_catalog.pg_get_constraintdef(oid,true))" +
      " ORDER BY conname) FROM pg_catalog.pg_constraint WHERE conrelid=" + optionReg +
      " AND contype IN ('c','p'))=" + jsonLiteral(optionConstraints),
    "(SELECT jsonb_agg(jsonb_build_array(idx.relname,i.indisunique,i.indisvalid,i.indisprimary," +
      "pg_catalog.pg_get_indexdef(i.indexrelid)) ORDER BY idx.relname)" +
      " FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class idx ON idx.oid=i.indexrelid" +
      " WHERE i.indrelid=" + optionReg + ")=" + jsonLiteral(optionIndexes),
  ];
  const videoCatalog = "to_regclass('public.ulc_linz_video_catalog')";
  const videoMeasurement = "to_regclass('public.ulc_linz_video_measurement')";
  const videoGrant = "to_regclass('public.ulc_linz_video_sync_grant')";
  const videoColumns = {
    catalog: [["catalog","jsonb",true],["created_at","timestamp with time zone",true],["organization_id","text",true],["revision","integer",true]],
    measurement: [["athlete_id","text",true],["catalog_revision","integer",true],["client_revision_ms","bigint",true],["created_at","timestamp with time zone",true],["discipline","text",true],["discipline_id","text",true],["duration_ms","integer",true],["id","text",true],["note","text",true],["organization_id","text",true],["recorded_at","timestamp with time zone",true],["recorded_source","text",true],["schema_id","text",true],["schema_name","text",true],["split_marks","jsonb",true],["updated_at","timestamp with time zone",true]],
    grant: [["created_at","timestamp with time zone",true],["expires_at","timestamp with time zone",true],["identity_id","text",true],["organization_id","text",true],["token_hash","text",true]],
  };
  const columnsMatch = (reg, expectedColumns) =>
    "(SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull) ORDER BY a.attname)" +
    " FROM pg_catalog.pg_attribute a WHERE a.attrelid="+reg+" AND a.attnum>0 AND NOT a.attisdropped)="+jsonLiteral(expectedColumns);
  const indexesMatch = (reg, definitions) =>
    "(SELECT jsonb_agg(pg_catalog.pg_get_indexdef(i.indexrelid) ORDER BY idx.relname)" +
    " FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class idx ON idx.oid=i.indexrelid WHERE i.indrelid="+reg+
    " AND i.indisvalid AND i.indisready)="+jsonLiteral(definitions);
  const videoFenceRows = [
    ["ulc_linz_video_measurement","ulc_linz_video_measurement_subject_fence","ulc_linz_video_measurement_write_fence",23],
    ["appbasis_athletes_deletion","ulc_linz_video_delete_on_athlete_marker","ulc_linz_video_erase_marked_athlete",5],
    ["ulc_linz_training_subject_deletion","ulc_linz_video_delete_on_training_subject_marker","ulc_linz_video_erase_marked_athlete",5],
  ];
  const videoFenceSql = videoFenceRows.map(([relation,trigger,fn,type]) =>
    "(SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid"+
    " JOIN pg_catalog.pg_namespace n ON n.oid=f.pronamespace WHERE t.tgrelid=to_regclass('public."+relation+"')"+
    " AND t.tgname='"+trigger+"' AND t.tgtype="+type+" AND NOT t.tgisinternal AND t.tgenabled IN ('O','A')"+
    " AND n.nspname='public' AND f.proname='"+fn+"' AND f.pronargs=0 AND f.prosecdef"+
    " AND NOT has_function_privilege('public',f.oid,'EXECUTE'))=1").join(" AND ");
  const videoCommon = [
    videoCatalog+" IS NOT NULL", videoMeasurement+" IS NOT NULL", videoGrant+" IS NOT NULL",
    columnsMatch(videoCatalog,videoColumns.catalog),
    indexesMatch(videoCatalog,["CREATE UNIQUE INDEX ulc_linz_video_catalog_pkey ON public.ulc_linz_video_catalog USING btree (organization_id, revision)"]),
    "(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+videoMeasurement+" AND confrelid="+videoCatalog+" AND contype='f' AND convalidated AND conname='ulc_video_measurement_catalog_fk')=1",
    columnsMatch(videoGrant,videoColumns.grant),
    indexesMatch(videoMeasurement,[
      "CREATE UNIQUE INDEX ulc_linz_video_measurement_pkey ON public.ulc_linz_video_measurement USING btree (id)",
      "CREATE INDEX ulc_video_measurement_org_athlete_idx ON public.ulc_linz_video_measurement USING btree (organization_id, athlete_id, recorded_at DESC)",
      "CREATE INDEX ulc_video_measurement_org_date_idx ON public.ulc_linz_video_measurement USING btree (organization_id, recorded_at DESC)",
    ]),
    indexesMatch(videoGrant,[
      "CREATE UNIQUE INDEX ulc_linz_video_sync_grant_pkey ON public.ulc_linz_video_sync_grant USING btree (token_hash)",
      "CREATE INDEX ulc_video_sync_grant_expiry_idx ON public.ulc_linz_video_sync_grant USING btree (expires_at)",
    ]),
    "(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+videoGrant+" AND contype='c' AND convalidated)=1",
    "(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+videoMeasurement+" AND contype='f' AND confrelid=to_regclass('public.appbasis_athlete') AND confdeltype='c')=1",
    videoFenceSql,
  ].join(" AND ");

  // V23 shares the table count with v22. Never use count alone to attest it.
  const distanceColumn = "EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid="+videoMeasurement+" AND a.attname='distance_result' AND a.attnum>0 AND NOT a.attisdropped)";
  const distanceConstraints = "(SELECT count(*) FROM pg_catalog.pg_constraint c WHERE (c.conrelid="+videoMeasurement+" AND c.conname='ulc_video_distance_shape') OR (c.conrelid="+videoCatalog+" AND c.conname='ulc_video_distance_catalog_shape'))";
  const distanceFns = ["ulc_video_distance_fence","ulc_video_distance_catalog_fence"];
  const distanceFunctionPresent = distanceFns.map(fn=>"to_regprocedure('public."+fn+"()') IS NOT NULL").join(" OR ");
  const distanceTriggerCount = "(SELECT count(*) FROM pg_catalog.pg_trigger t WHERE NOT t.tgisinternal AND ((t.tgrelid="+videoMeasurement+" AND t.tgname='ulc_video_distance_fence') OR (t.tgrelid="+videoCatalog+" AND t.tgname='ulc_video_distance_catalog_fence')))";
  const noDistance = "(NOT "+distanceColumn+" AND "+distanceConstraints+"=0 AND NOT ("+distanceFunctionPresent+") AND "+distanceTriggerCount+"=0)";
  const checksCount = (reg,n)=>"(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+reg+" AND contype='c' AND convalidated)="+n;
  // Exact PostgreSQL deparse of migration 0022; whitespace only is ignored.
  const measurementDistanceDefinition = "CHECK (distance_result IS NULL OR (jsonb_typeof(distance_result) = 'object'::text AND distance_result ?& ARRAY['schemaId'::text, 'schemaName'::text, 'meters'::text] AND (distance_result - ARRAY['schemaId'::text, 'schemaName'::text, 'meters'::text]) = '{}'::jsonb AND jsonb_typeof(distance_result -> 'schemaId'::text) = 'string'::text AND (distance_result ->> 'schemaId'::text) ~ '^[a-zA-Z0-9_-]{1,120}$'::text AND jsonb_typeof(distance_result -> 'schemaName'::text) = 'string'::text AND length(btrim(distance_result ->> 'schemaName'::text)) >= 1 AND length(btrim(distance_result ->> 'schemaName'::text)) <= 100 AND\nCASE\n    WHEN jsonb_typeof(distance_result -> 'meters'::text) = 'number'::text THEN ((distance_result ->> 'meters'::text)::numeric) > 0::numeric AND ((distance_result ->> 'meters'::text)::numeric) <= 100000::numeric\n    ELSE false\nEND) IS TRUE)";
  const catalogDistanceDefinition = "CHECK (NOT catalog ? 'distanceSchemas'::text OR (jsonb_typeof(catalog -> 'distanceSchemas'::text) = 'array'::text AND jsonb_array_length(catalog -> 'distanceSchemas'::text) <= 250) IS TRUE)";
  const hasCheck = (reg,name,definition)=>"EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid="+reg+" AND c.conname='"+name+"' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='"+definition.replace(/\s+/g,"").replaceAll("'","''")+"')";
  const videoShape = [videoCommon,columnsMatch(videoMeasurement,videoColumns.measurement),checksCount(videoCatalog,2),checksCount(videoMeasurement,7),noDistance].join(" AND ");
  // Pin exact PL/pgSQL bodies of both reviewed 0022 functions; no reliance on trigger names alone.
  const distanceFences = [
    [videoMeasurement,"ulc_video_distance_fence",23,"1c16cd1c8c354f75c0cdf12038b9f47e7e8f8bcf1e5f995ffe82cdb6393b26b7"],
    [videoCatalog,"ulc_video_distance_catalog_fence",7,"7e3b5913d0c4112b3761393b2018ddd789aa1b5a2474325d05d58a033fd62dd2"],
  ].map(([reg,fn,type,digest])=>"(SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid WHERE t.tgrelid="+reg+" AND NOT t.tgisinternal AND t.tgname='"+fn+"' AND t.tgtype="+type+" AND t.tgenabled IN ('O','A') AND f.oid=to_regprocedure('public."+fn+"()') AND NOT f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'] AND NOT has_function_privilege('public',f.oid,'EXECUTE') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='"+digest+"')=1").join(" AND ");
  const videoDistanceShape = [
    videoCommon,
    columnsMatch(videoMeasurement,[...videoColumns.measurement,["distance_result","jsonb",false]].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)),
    checksCount(videoCatalog,3),checksCount(videoMeasurement,8),
    hasCheck(videoMeasurement,"ulc_video_distance_shape",measurementDistanceDefinition),
    hasCheck(videoCatalog,"ulc_video_distance_catalog_shape",catalogDistanceDefinition),
    distanceFences,
  ].join(" AND ");
  const selection = "to_regclass('public.ulc_linz_video_athlete_selection')";
  const selectionShape = [
    selection+" IS NOT NULL",
    columnsMatch(selection,[["athlete_id","text",true],["enabled","boolean",true],["organization_id","text",true]]),
    indexesMatch(selection,["CREATE UNIQUE INDEX ulc_linz_video_athlete_selection_pkey ON public.ulc_linz_video_athlete_selection USING btree (organization_id, athlete_id)"]),
    "(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+selection+" AND confrelid=to_regclass('public.appbasis_athlete') AND contype='f' AND confdeltype='c' AND convalidated)=1",
    "(SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid WHERE t.tgrelid="+selection+" AND NOT t.tgisinternal AND t.tgname='ulc_linz_video_selection_subject_fence' AND t.tgtype=23 AND t.tgenabled IN ('O','A') AND f.oid=to_regprocedure('public.ulc_linz_video_athlete_selection_fence()') AND f.prosecdef AND NOT has_function_privilege('public',f.oid,'EXECUTE'))=1",
    "position('ulc_linz_video_athlete_selection' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_measurement_write_fence()')))>0",
    "position('ulc_linz_video_athlete_selection' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_erase_marked_athlete()')))>0",
  ].join(" AND ");
  const statistics = "to_regclass('public.ulc_linz_video_statistic_deleted')";
  const statDelete = "to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)')";
  const statFence = "to_regprocedure('public.ulc_linz_video_statistic_write_fence()')";
  const noStatistics = statistics+" IS NULL AND "+statDelete+" IS NULL AND "+statFence+" IS NULL";
  const statisticsShape = [
    statistics+" IS NOT NULL",statDelete+" IS NOT NULL",statFence+" IS NOT NULL",
    columnsMatch(statistics,[["measurement_key","bytea",true]]),
    indexesMatch(statistics,["CREATE UNIQUE INDEX ulc_linz_video_statistic_deleted_pkey ON public.ulc_linz_video_statistic_deleted USING btree (measurement_key)"]),
    "(SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid="+statistics+" AND contype='c' AND convalidated AND position('octet_length(measurement_key)' in pg_get_constraintdef(oid))>0)=1",
    "(SELECT count(*) FROM pg_catalog.pg_proc f WHERE f.oid IN ("+statDelete+","+statFence+") AND f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'] AND NOT has_function_privilege('public',f.oid,'EXECUTE'))=2",
    "(SELECT count(*) FROM pg_catalog.pg_trigger t WHERE t.tgrelid="+videoMeasurement+" AND NOT t.tgisinternal AND t.tgname='ulc_linz_video_measurement_z_statistics_fence' AND t.tgtype=23 AND t.tgenabled IN ('O','A') AND t.tgfoid="+statFence+")=1",
    "position('ulc_linz_video_statistic_deleted' in pg_get_functiondef("+statFence+"))>0",
    "position('pg_advisory_xact_lock' in pg_get_functiondef("+statDelete+"))>0",
  ].join(" AND ");
  const noSelection = selection+" IS NULL AND "+noStatistics;
  const noVideo = videoCatalog+" IS NULL AND "+videoMeasurement+" IS NULL AND "+videoGrant+" IS NULL AND "+noSelection+" AND "+noDistance;
  const historicalTableShape = `((
    ${publicTables}=69 AND ${optionReg} IS NULL AND ${noVideo}) OR (
    ${publicTables}=70 AND k2_option_shape AND ${noVideo}) OR (
    ${publicTables}=72 AND ${optionReg} IS NULL AND k2_video_shape AND ${noSelection}) OR (
    ${publicTables}=73 AND k2_option_shape AND k2_video_shape AND ${noSelection}) OR (
    ${publicTables}=73 AND ${optionReg} IS NULL AND k2_video_shape AND k2_selection_shape AND ${noStatistics}) OR (
    ${publicTables}=74 AND k2_option_shape AND k2_video_shape AND k2_selection_shape AND ${noStatistics}) OR (
    ${publicTables}=74 AND ${optionReg} IS NULL AND k2_video_shape AND k2_selection_shape AND k2_statistics_shape) OR (
    ${publicTables}=75 AND k2_option_shape AND k2_video_shape AND k2_selection_shape AND k2_statistics_shape) OR (
    ${publicTables}=74 AND ${optionReg} IS NULL AND k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape) OR (
    ${publicTables}=75 AND k2_option_shape AND k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape))`;
  // V24 adds the exact AP5.1 table only on the complete V23 distance schema.
  const historicalAndV26=`((k2_ap15_shape IS NULL AND ((k2_profile_shape IS NULL AND ${historicalTableShape}) OR (
    k2_profile_shape IS TRUE AND ((${publicTables}=75 AND ${optionReg} IS NULL) OR (
    ${publicTables}=${catalog[24].tableCount} AND k2_option_shape)) AND k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape))) OR (
    k2_ap15_shape IS TRUE AND ${publicTables}=${catalog[26].tableCount} AND ${exactInventorySql(catalog,26)} AND k2_profile_shape IS TRUE AND k2_option_shape AND
    k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape))`;
  const tableShape=v28Predicate===undefined?`((k2_v27_shape IS NULL AND ${historicalAndV26}) OR (
    k2_v27_shape IS TRUE AND k2_ap15_shape IS TRUE AND ${publicTables}=${catalog[27].tableCount} AND ${exactInventorySql(catalog,27)} AND k2_profile_shape IS TRUE AND k2_option_shape AND
    k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape))`:`(k2_v27_shape IS TRUE AND k2_ap15_shape IS TRUE AND ${publicTables}=82 AND k2_profile_shape IS TRUE AND k2_option_shape AND k2_video_distance_shape AND k2_selection_shape AND k2_statistics_shape AND ${v28Predicate})`;
  // One-row named expressions preserve SQL three-valued predicates and the
  // exact historical truth table without repeating their long catalog text.
  // NOT MATERIALIZED keeps the prior planner evaluation semantics. The query
  // crosses both a Docker environment entry and psql --command argument.
  const shapes = [
    ["k2_option_shape",optionShape.join(" AND ")],
    ["k2_video_shape",videoShape],
    ["k2_video_distance_shape",videoDistanceShape],
    ["k2_selection_shape",selectionShape],
    ["k2_statistics_shape",statisticsShape],
    ["k2_profile_shape",ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL],
    ["k2_ap15_shape",ULC_AP15_RESTORE_STRUCTURE_SQL],
    ["k2_v27_shape",ULC_V27_RESTORE_STRUCTURE_SQL],
  ].map(([name,expr])=>"("+expr+") AS "+name).join(",\n");
  const sql = [
    "WITH expected_fences(relation_name,trigger_name,function_name) AS (",
    "  VALUES " + values,
    "), k2_shapes AS NOT MATERIALIZED (SELECT " + shapes + ") SELECT ",
    "  " + tableShape,
    "  AND " + owners,
    "  AND (SELECT count(*) FROM pg_catalog.pg_constraint x",
    "    JOIN pg_catalog.pg_class r ON r.oid=x.conrelid",
    "    JOIN pg_catalog.pg_namespace n ON n.oid=r.relnamespace",
    "    WHERE n.nspname='public' AND NOT x.convalidated)=0",
    "  AND (SELECT count(*) FROM expected_fences e",
    "    JOIN pg_catalog.pg_trigger t ON t.tgname=e.trigger_name",
    "      AND NOT t.tgisinternal AND t.tgenabled IN ('O','A')",
    "      AND (t.tgtype::integer & 23)=23",
    "    JOIN pg_catalog.pg_class r ON r.oid=t.tgrelid AND r.relname=e.relation_name",
    "    JOIN pg_catalog.pg_namespace n ON n.oid=r.relnamespace AND n.nspname='public'",
    "    JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid AND p.proname=e.function_name",
    "      AND p.pronargs=0",
    "    JOIN pg_catalog.pg_namespace pn ON pn.oid=p.pronamespace AND pn.nspname='public')=5 AS restored_integrity_ok",
    "FROM k2_shapes",
  ].join("\n");
  // Linux MAX_ARG_STRLEN is 128 KiB including the environment name/NUL.
  // Keep headroom for wrappers and fail before Docker/psql process creation.
  if (Buffer.byteLength(sql,"utf8")>96*1024) throw Error("K2 restore SQL exceeds the safe process transport budget.");
  return sql;
}

export function ulcBackupPlan(now = new Date(), databaseName) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new Error("Backup timestamp is invalid.");
  }
  const sourceDatabase = assertUlcDatabaseName(databaseName);
  const createdAt = now.toISOString();
  const date = createdAt.slice(0, 10);
  return Object.freeze({
    schemaVersion: 1,
    appId: ULC_BACKUP_APP_ID,
    kind: "daily",
    createdAt,
    date,
    databaseName: sourceDatabase,
    key: ULC_BACKUP_PREFIX + sourceDatabase + "/daily/" + date + ".tar.aesgcm",
  });
}

/**
 * On-demand release checkpoint under the EXISTING 30-day EU-R2 daily prefix.
 * GitHub run ID makes the key unique without overwriting the immutable daily
 * snapshot. All dump, origin attestation, encryption and retention logic stays
 * identical to the existing approved K2 daily workflow.
 * NOTE: backupKind remains "daily": this is a daily-retention checkpoint,
 * not a new unreviewed archive format.
 */
export function ulcReleaseBackupPlan(now, databaseName, sourceCommit, githubRunId) {
  if(typeof sourceCommit!=="string"||!/^[a-f0-9]{40}$/.test(sourceCommit)||
     typeof githubRunId!=="string"||!/^[1-9][0-9]{5,14}$/.test(githubRunId))
    throw new Error("Release checkpoint requires exact immutable main SHA and GitHub run ID.");
  const baseline=ulcBackupPlan(now,databaseName);
  const key=ULC_BACKUP_PREFIX+baseline.databaseName+"/daily/"+baseline.date+
    "-release-"+sourceCommit+"-"+githubRunId+".tar.aesgcm";
  assertUlcBackupKey(key,baseline.databaseName);
  return Object.freeze({...baseline,key,releaseCheckpoint:true});
}

export function assertUlcNeonDatabaseUrl(value) {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) {
    throw new Error("ULC database URL is missing or invalid.");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("ULC database URL is invalid.");
  }
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.hostname.endsWith(".neon.tech") ||
    !url.username ||
    url.pathname.length <= 1 ||
    !["require", "verify-full"].includes(url.searchParams.get("sslmode"))
  ) {
    throw new Error("ULC database URL must be a Neon PostgreSQL URL with TLS.");
  }
  return true;
}

/**
 * Pin the intended logical DB as well as the Neon endpoint. The default
 * Neon `neondb` may be empty even when the ULC app DB is correctly installed
 * next to it (as currently seen in the Preview project).
 */
export function assertUlcDatabaseName(value) {
  if (typeof value !== "string" || !/^[a-z][a-z0-9_]{2,62}$/.test(value)) {
    throw new Error("ULC expected source database name is missing or invalid.");
  }
  return value;
}

export function assertUlcBackupSourceDatabase(value, expectedDatabaseName) {
  assertUlcNeonDatabaseUrl(value);
  assertUlcDatabaseName(expectedDatabaseName);
  const databaseName = decodeURIComponent(new URL(value).pathname.slice(1));
  if (databaseName !== expectedDatabaseName) {
    throw new Error("ULC source database does not match the operator-approved app DB.");
  }
  return true;
}

export function assertIsolatedUlcRestoreTarget(source, restore) {
  assertUlcNeonDatabaseUrl(source);
  assertUlcNeonDatabaseUrl(restore);
  const a = new URL(source);
  const b = new URL(restore);
  // Never restore to a different database in the SAME Neon endpoint:
  // that can still share a role or a production project.
  if (a.hostname === b.hostname || a.href === b.href) {
    throw new Error("ULC restore target must be a separate Neon branch endpoint.");
  }
  return true;
}

export function ulcR2Endpoint(accountId, jurisdiction) {
  if (typeof accountId !== "string" || !/^[a-f0-9]{32}$/.test(accountId)) {
    throw new Error("Cloudflare account identifier is invalid.");
  }
  if (jurisdiction !== "eu") {
    throw new Error("ULC backup requires a dedicated EU-jurisdiction R2 bucket.");
  }
  return "https://" + accountId + ".eu.r2.cloudflarestorage.com";
}

export function assertUlcBackupBucket(value) {
  if (
    typeof value !== "string" ||
    value.length < 3 ||
    value.length > 63 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(value)
  ) {
    throw new Error("ULC backup bucket name is invalid.");
  }
  return value;
}

/**
 * A backup upload is allowed only if Cloudflare R2 already has exactly
 * one enabled, prefix-scoped 30-day expiration. Reads an S3-compatible
 * GetBucketLifecycleConfiguration response; it never changes lifecycle
 * rules, deletes objects, or enables backups.
 *
 * Provider bucket locks are NOT visible in this S3 response and require
 * a separate operator check before the first real-data activation.
 */
export function assertUlcBackupR2Lifecycle(configuration, expectedDatabaseName) {
  const databaseName = assertUlcDatabaseName(expectedDatabaseName);
  const prefix = ULC_BACKUP_PREFIX + databaseName + "/daily/";
  if (!configuration || typeof configuration !== "object" ||
      !Array.isArray(configuration.Rules) || configuration.Rules.length === 0) {
    throw new Error("ULC backup retention: R2 lifecycle rules are missing.");
  }
  let matches = 0;
  for (const rule of configuration.Rules) {
    if (!rule || typeof rule !== "object" ||
        !["Enabled", "Disabled"].includes(rule.Status)) {
      throw new Error("ULC backup retention: invalid rule status.");
    }
    if (rule.Status !== "Enabled") continue;
    // Default incomplete-multipart cleanup needs no object-expiration proof.
    if (!Object.hasOwn(rule, "Expiration") &&
        !Object.hasOwn(rule, "NoncurrentVersionExpiration")) continue;
    if ((rule.Filter && typeof rule.Filter === "object" &&
         (Object.hasOwn(rule.Filter, "And") || Object.hasOwn(rule.Filter, "Tag") ||
          Object.hasOwn(rule.Filter, "ObjectSizeGreaterThan") ||
          Object.hasOwn(rule.Filter, "ObjectSizeLessThan"))) ||
        (rule.Prefix !== undefined && rule.Filter?.Prefix !== undefined &&
         rule.Prefix !== rule.Filter.Prefix)) {
      throw new Error("ULC backup retention: complex expiration rule needs review.");
    }
    const rulePrefix = rule.Filter?.Prefix ?? rule.Prefix ?? "";
    if (typeof rulePrefix !== "string") {
      throw new Error("ULC backup retention: invalid prefix.");
    }
    // Rules for an unrelated prefix must not affect our daily backup.
    if (!prefix.startsWith(rulePrefix) && !rulePrefix.startsWith(prefix)) continue;
    // Broad expiration or a more-specific exception can delete backups
    // at an unintended time; do not mistake either for the approved policy.
    if (rulePrefix !== prefix ||
        !rule.Expiration || !Number.isInteger(rule.Expiration.Days) ||
        rule.Expiration.Days !== 30 ||
        Object.keys(rule.Expiration).some(key => key !== "Days") ||
        Object.hasOwn(rule, "NoncurrentVersionExpiration")) {
      throw new Error("ULC backup retention: conflicting or broad expiration rule.");
    }
    matches++;
  }
  if (matches !== 1) {
    throw new Error("ULC backup retention: exactly one enabled 30-day daily-prefix rule is required.");
  }
  return Object.freeze({ prefix, days: 30, valid: true });
}

export function assertUlcBackupKey(value, expectedDatabaseName) {
  const databaseName = assertUlcDatabaseName(expectedDatabaseName);
  const prefix = ULC_BACKUP_PREFIX + databaseName + "/daily/";
  if (typeof value !== "string" || !value.startsWith(prefix) ||
      !/^\d{4}-\d{2}-\d{2}(?:-release-[0-9a-f]{40}-[1-9][0-9]{5,14})?\.tar\.aesgcm$/.test(value.slice(prefix.length))) {
    throw new Error("ULC backup object key is not in the approved database scope.");
  }
  const day = value.slice(prefix.length, prefix.length + 10);
  if (new Date(day + "T00:00:00.000Z").toISOString().slice(0, 10) !== day) {
    throw new Error("ULC backup object day is invalid.");
  }
  return value;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const command = process.argv[2];
    if (command === "plan") {
      process.stdout.write(JSON.stringify(ulcBackupPlan(new Date(), process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME)) + "\n");
    } else if (command === "plan-release") {
      process.stdout.write(JSON.stringify(ulcReleaseBackupPlan(new Date(),process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME,process.argv[3],process.argv[4]))+"\n");
    } else if (command === "endpoint") {
      process.stdout.write(ulcR2Endpoint(
        process.env.CLOUDFLARE_ACCOUNT_ID,
        process.env.APPBASIS_ULC_R2_JURISDICTION,
      ) + "\n");
    } else if (command === "bucket") {
      process.stdout.write(assertUlcBackupBucket(process.env.APPBASIS_ULC_R2_BUCKET) + "\n");
    } else if (command === "schema-sql") {
      process.stdout.write(ulcK2OwnerSchemaSql(process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME) + "\n");
    } else if (command === "schema-v28-sql") {
      process.stdout.write(ulcV28BackupOwnerSchemaSql(process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME) + "\n");
    } else if (command === "restore-v28-integrity-sql") {
      process.stdout.write(ulcV28RestoreIntegritySql(process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME) + "\n");
    } else if (command === "offline-fence-acl-sql") {
      process.stdout.write(ulcOfflineRestoreFenceAclSql() + "\n");
    } else if (command === "restore-integrity-sql") {
      process.stdout.write(ulcRestoreIntegritySql(process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME) + "\n");
    } else if (command === "source") {
      assertUlcBackupSourceDatabase(
        process.env.APPBASIS_ULC_SOURCE_DATABASE_URL,
        process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME,
      );
      process.stdout.write("ok\n");
    } else if (command === "lifecycle") {
      const policy = JSON.parse(readFileSync(process.argv[3], "utf8"));
      assertUlcBackupR2Lifecycle(policy, process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME);
      process.stdout.write("ok\n");
    } else if (command === "key") {
      process.stdout.write(assertUlcBackupKey(process.argv[3], process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME) + "\n");
    } else if (command === "targets") {
      assertUlcBackupSourceDatabase(
        process.env.APPBASIS_ULC_SOURCE_DATABASE_URL,
        process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME,
      );
      assertIsolatedUlcRestoreTarget(
        process.env.APPBASIS_ULC_SOURCE_DATABASE_URL,
        process.env.APPBASIS_ULC_RESTORE_DATABASE_URL,
      );
      process.stdout.write("ok\n");
    } else {
      throw new Error("Expected plan, endpoint, bucket, schema-sql, offline-fence-acl-sql, restore-integrity-sql, source, targets, key or lifecycle.");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "ULC backup input error.");
    process.exitCode = 1;
  }
}
