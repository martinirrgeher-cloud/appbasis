import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  assertUlcProtectedCatalogPreviewReadiness,
  assertUlcProtectedCatalogT54PreviewReadiness,
  UlcProtectedCatalogUnavailableError,
  type UlcProtectedCatalogPreviewReadinessClient,
} from "../worker/exercise-catalog-protected-runtime-readiness";
import {
  assertUlcVerifiedBlockUsagePreviewReadiness,
  assertUlcVerifiedBlockUsageT54PreviewReadiness,
  UlcVerifiedBlockUsageUnavailableError,
} from "../worker/training-block-verified-runtime-readiness";

const SCOPE = {
  database_name: "appbasis_ulc_linz_preview",
  principal_name: "appbasis_ulc_linz_preview_application",
  public_tables: 70,
  t29_option_schema_ready: true,
  training_subject_marker_exists: true,
  training_subject_fence_triggers: 3,
  may_access_training_subject_marker: false,
};
const CATALOG = {
  ...SCOPE,
  item_exists: true, favorite_exists: true, marker_exists: true,
  usage_subject_exists: true, may_write_item: true,
  may_write_favorite: true, may_write_children: true,
  may_read_marker: true, may_mutate_marker: false,
};
const BLOCK = {
  ...SCOPE,
  catalog_favorite_guard_exists: true,
  catalog_subject_guard_exists: true,
  plan_table_exists: true, plan_revision_exists: true,
  plan_item_exists: true, usage_table_exists: true,
  subject_table_exists: true, deletion_table_exists: true,
  may_insert_subject: true, may_read_subject: true,
  may_mutate_attributed_subject_usage: false,
  may_read_deletion: true, may_mutate_deletion_marker: false,
  may_insert_usage: true, may_read_plan: true,
  may_read_plan_revision: true, may_read_plan_item: true,
};

function fake(row: Record<string,unknown>) {
  const queries: string[] = [];
  const sql: UlcProtectedCatalogPreviewReadinessClient = {
    begin: async callback => callback({
      unsafe: async query => {
        queries.push(query);
        return query.startsWith("SET TRANSACTION") ? [] : [row];
      },
    }),
  };
  return {sql,queries};
}

describe("K03b T54 strictly isolated Preview option DELETE admission", () => {
  it("uses one existing catalog readiness pipeline, requiring exactly 70 tables", async()=>{
    const h=fake(CATALOG);
    await expect(assertUlcProtectedCatalogT54PreviewReadiness(h.sql)).resolves.toBeUndefined();
    expect(h.queries).toHaveLength(2);
    expect(h.queries[0]).toContain("REPEATABLE READ, READ ONLY");
    expect(h.queries[1]).toContain(
      "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')",
    );
    expect(h.queries[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')",
    );
    for(const changed of [
      {public_tables:69},{public_tables:71},{t29_option_schema_ready:false},
      {t29_option_schema_ready:"true"},{database_name:"neondb"},
      {principal_name:"ulc_linz_application"},
      {training_subject_fence_triggers:2},
      {may_access_training_subject_marker:true},
      {may_mutate_marker:true},
    ]) {
      await expect(assertUlcProtectedCatalogT54PreviewReadiness(
        fake({...CATALOG,...changed}).sql,
      )).rejects.toBeInstanceOf(UlcProtectedCatalogUnavailableError);
    }
  });

  it("keeps the previous no-DELETE catalog mode unchanged", async()=>{
    const h=fake(CATALOG);
    await expect(assertUlcProtectedCatalogPreviewReadiness(h.sql)).resolves.toBeUndefined();
    expect(h.queries[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
    );
    expect(h.queries[1]).not.toContain(
      "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AND",
    );
  });

  it("requires the same protected block subject, tombstone and 70-table fences", async()=>{
    const h=fake(BLOCK);
    await expect(assertUlcVerifiedBlockUsageT54PreviewReadiness(h.sql)).resolves.toBeUndefined();
    expect(h.queries[0]).toContain("REPEATABLE READ, READ ONLY");
    expect(h.queries[1]).toContain(
      "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')",
    );
    expect(h.queries[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')",
    );
    for(const changed of [
      {public_tables:69},{public_tables:71},{t29_option_schema_ready:false},
      {database_name:"neondb"},{principal_name:"ulc_linz_application"},
      {training_subject_fence_triggers:2},
      {may_access_training_subject_marker:true},
      {may_insert_usage:false},{may_mutate_deletion_marker:true},
    ]){
      await expect(assertUlcVerifiedBlockUsageT54PreviewReadiness(
        fake({...BLOCK,...changed}).sql,
      )).rejects.toBeInstanceOf(UlcVerifiedBlockUsageUnavailableError);
    }
  });

  it("preserves old no-DELETE block readiness and never activates T54 from env/default",async()=>{
    const h=fake(BLOCK);
    await expect(assertUlcVerifiedBlockUsagePreviewReadiness(h.sql)).resolves.toBeUndefined();
    expect(h.queries[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
    );
    const worker=await readFile(new URL("../worker/postgres.ts",import.meta.url),"utf8");
    expect(worker).toContain('exerciseOptionsPreviewActivation?: "t54-verified-isolated-preview"');
    expect(worker).toContain('options.trainingBlockUsageMode !== "isolated-preview-verified-subject"');
    expect(worker).toContain("assertUlcVerifiedBlockUsageT54PreviewReadiness(applicationSql)");
    expect(worker).toContain("assertUlcProtectedCatalogT54PreviewReadiness(applicationSql)");
    expect(worker).toContain("exerciseCatalogOptions===undefined?{}:{exerciseCatalogOptions}");
    expect(worker).not.toContain("process.env.APPBASIS_T54");
  });
});
