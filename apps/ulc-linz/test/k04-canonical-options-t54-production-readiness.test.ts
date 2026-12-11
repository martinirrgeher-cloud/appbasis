import {describe,expect,it} from "vitest";
import {
  assertUlcProtectedCatalogT54ProductionReadiness,
  assertUlcProtectedCatalogProductionReadiness,
  type UlcProtectedCatalogPreviewReadinessClient,
} from "../worker/exercise-catalog-protected-runtime-readiness";
import {
  assertUlcVerifiedBlockUsageT54ProductionReadiness,
  assertUlcVerifiedBlockUsageProductionReadiness,
  type UlcVerifiedBlockUsagePreviewReadinessClient,
} from "../worker/training-block-verified-runtime-readiness";

/**
 * All fake database rows contain permission booleans and catalog metadata
 * ONLY. Runtime SQL is captured and asserted read-only; no provider I/O.
 */
const shared={
  database_name:"neondb",
  principal_name:"ulc_linz_application",
  public_tables:70,
  t29_option_schema_ready:true,
  training_subject_marker_exists:true,
  training_subject_fence_triggers:3,
  may_access_training_subject_marker:false,
};
const catalog={
  ...shared,
  item_exists:true,
  favorite_exists:true,
  marker_exists:true,
  usage_subject_exists:true,
  may_write_item:true,
  may_write_favorite:true,
  may_write_children:true,
  may_read_marker:true,
  may_mutate_marker:false,
};
const block={
  ...shared,
  catalog_favorite_guard_exists:true,
  catalog_subject_guard_exists:true,
  plan_table_exists:true,
  plan_revision_exists:true,
  plan_item_exists:true,
  usage_table_exists:true,
  subject_table_exists:true,
  deletion_table_exists:true,
  may_insert_subject:true,
  may_read_subject:true,
  may_mutate_attributed_subject_usage:false,
  may_read_deletion:true,
  may_mutate_deletion_marker:false,
  may_insert_usage:true,
  may_read_plan:true,
  may_read_plan_revision:true,
  may_read_plan_item:true,
};

function sqlClient(row:Record<string,unknown>,queries:string[]):
  UlcProtectedCatalogPreviewReadinessClient & UlcVerifiedBlockUsagePreviewReadinessClient {
  return {
    async begin<T>(callback:(tx:{
      unsafe(query:string,params?:(string|number|boolean|null)[]):
        PromiseLike<readonly Record<string,unknown>[]>
    })=>Promise<T>):Promise<T> {
      return callback({
        async unsafe(query:string):Promise<readonly Record<string,unknown>[]> {
          queries.push(query);
          return query.startsWith("SET TRANSACTION")?[]:[row];
        },
      });
    },
  };
}

describe("K04 independently protected T54 Production 70-table option role",()=>{
  for(const [name,readiness,legacy,row] of [
    ["exercise catalog",assertUlcProtectedCatalogT54ProductionReadiness,
      assertUlcProtectedCatalogProductionReadiness,catalog],
    ["verified block usage",assertUlcVerifiedBlockUsageT54ProductionReadiness,
      assertUlcVerifiedBlockUsageProductionReadiness,block],
  ] as const){
    it(name+": admits only reviewed 70-table Production with option DELETE, never TRUNCATE",async()=>{
      const sql:string[]=[];
      await expect(readiness(sqlClient(row,sql))).resolves.toBeUndefined();
      expect(sql[0]).toContain("READ ONLY");
      expect(sql[1]).toContain(
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')",
      );
      expect(sql[1]).toContain(
        "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')",
      );
      expect(sql[1]).not.toContain(
        "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
      );
      for(const rowBad of [
        {...row,public_tables:69},
        {...row,public_tables:71},
        {...row,database_name:"appbasis_ulc_linz_preview"},
        {...row,principal_name:"appbasis_ulc_linz_preview_application"},
        {...row,t29_option_schema_ready:false},
        {...row,training_subject_marker_exists:false},
        {...row,training_subject_fence_triggers:2},
        {...row,may_access_training_subject_marker:true},
      ]){
        await expect(readiness(sqlClient(rowBad,[]))).rejects.toThrow();
      }
      const originalSql:string[]=[];
      await expect(legacy(sqlClient({...row,public_tables:69,t29_option_schema_ready:false},originalSql))).resolves.toBeUndefined();
      expect(originalSql[1]).toContain(
        "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
      );
    });
  }
});
