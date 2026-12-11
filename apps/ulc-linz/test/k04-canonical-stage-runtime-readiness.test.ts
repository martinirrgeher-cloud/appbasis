import {describe,expect,it} from "vitest";
import {
  assertUlcTrainingDocumentationProductionReadiness,
  assertUlcTrainingDocumentationT54StageReadiness,
  assertUlcTrainingDocumentationT54ProductionReadiness,
  type UlcTrainingDocumentationProductionReadinessClient,
} from "../worker/training-documentation-production-readiness";

const good={
  public_tables:70,
  t29_option_schema_ready:true,
  documentation_exists:true,
  revision_exists:true,
  marker_exists:true,
  enabled_documentation_guards:2,
  documentation_guard_function_count:2,
  exposed_guard_functions:0,
  application_documentation_permissions:true,
  application_revision_permissions:true,
  deletion_marker_permissions:true,
  app_can_access_training_subject_deletion:false,
};
const stage={
  ...good,
  database_name:"appbasis_ulc_linz_preview",
  principal_name:"appbasis_ulc_linz_preview_application",
};
const production={
  ...good,
  database_name:"neondb",
  principal_name:"ulc_linz_application",
};

function client(row:Record<string,unknown>,captured:string[]):UlcTrainingDocumentationProductionReadinessClient {
  return {
    async begin<T>(callback:(tx:{
      unsafe(query:string,parameters?:(string|number|boolean|null)[]):
        PromiseLike<readonly Record<string,unknown>[]>
    })=>Promise<T>):Promise<T> {
      return callback({
        async unsafe(query:string):Promise<readonly Record<string,unknown>[]> {
          captured.push(query);
          return query.startsWith("SET TRANSACTION")?[]:[row];
        },
      });
    },
  };
}

describe("K04 shared Worker – isolated documented runtime admission",()=>{
  it("accepts only exact T54 Stage role/70-table contract with DELETE not TRUNCATE",async()=>{
    const statements:string[]=[];
    await expect(assertUlcTrainingDocumentationT54StageReadiness(
      client(stage,statements),
    )).resolves.toBeUndefined();
    expect(statements[0]).toContain("READ ONLY");
    expect(statements[1]).toContain("has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')");
    expect(statements[1]).toContain("NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')");
    for(const damaged of [
      {...stage,database_name:"neondb"},
      {...stage,principal_name:"ulc_linz_application"},
      {...stage,t29_option_schema_ready:false},
      {...stage,public_tables:69},
      {...stage,exposed_guard_functions:1},
      {...stage,application_documentation_permissions:false},
      {...stage,app_can_access_training_subject_deletion:true},
    ]){
      await expect(assertUlcTrainingDocumentationT54StageReadiness(
        client(damaged,[]),
      )).rejects.toThrow("ULC production documentation writer is not authorized");
    }
  });

  it("retains unchanged original Production admission and denies cross-target roles",async()=>{
    const statements:string[]=[];
    await expect(assertUlcTrainingDocumentationProductionReadiness(
      client(production,statements),
    )).resolves.toBeUndefined();
    expect(statements[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
    );
    await expect(assertUlcTrainingDocumentationProductionReadiness(
      client(stage,[]),
    )).rejects.toThrow("ULC production documentation writer is not authorized");
    await expect(assertUlcTrainingDocumentationT54StageReadiness(
      client(production,[]),
    )).rejects.toThrow("ULC production documentation writer is not authorized");
  });

  it("requires 70-table exact T54 Production DELETE-but-no-TRUNCATE admission",async()=>{
    const statements:string[]=[];
    await expect(assertUlcTrainingDocumentationT54ProductionReadiness(
      client(production,statements),
    )).resolves.toBeUndefined();
    expect(statements[0]).toContain("READ ONLY");
    expect(statements[1]).toContain(
      "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')",
    );
    expect(statements[1]).toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')",
    );
    expect(statements[1]).not.toContain(
      "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')",
    );
    for(const damaged of [
      {...production,public_tables:69},
      {...production,t29_option_schema_ready:false},
      {...production,database_name:"appbasis_ulc_linz_preview"},
      {...production,principal_name:"appbasis_ulc_linz_preview_application"},
      {...production,enabled_documentation_guards:1},
      {...production,exposed_guard_functions:1},
      {...production,app_can_access_training_subject_deletion:true},
    ]){
      await expect(assertUlcTrainingDocumentationT54ProductionReadiness(
        client(damaged,[]),
      )).rejects.toThrow("ULC production documentation writer is not authorized");
    }
  });
});
