import { describe,expect,it } from "vitest";
import {
  parseUlcExerciseOptionMutation,
  PostgresUlcExerciseOptionRepository,
  UlcExerciseOptionConflictError,
  ULC_EXERCISE_DEFAULT_OPTIONS,
  assertUlcExerciseItemVocabulary,
  type UlcExerciseOption,
  type UlcExerciseOptionSqlClient,
} from "../worker/exercise-catalog-options";
import type { CreateUlcExerciseCatalogItemInput } from "../worker/exercise-catalog-domain";

const category:UlcExerciseOption={kind:"category",key:"x_custom",label:"Koordination",
  parentKey:null,inputType:null,unit:"",sortOrder:140,revision:1,isActive:true};
const sub:UlcExerciseOption={kind:"subcategory",key:"x_sub",label:"Einbein",
  parentKey:"x_custom",inputType:null,unit:"",sortOrder:10,revision:1,isActive:true};
const material:UlcExerciseOption={kind:"material",key:"x_mat",label:"Miniband",
  parentKey:null,inputType:null,unit:"",sortOrder:10,revision:1,isActive:true};
const parameter:UlcExerciseOption={kind:"parameter",key:"x_reps",label:"Rhythmus",
  parentKey:null,inputType:"number",unit:"Takte",sortOrder:190,revision:1,isActive:true};
const vocabulary=[...ULC_EXERCISE_DEFAULT_OPTIONS,category,sub,material,parameter];
const input={
  name:"Koordination über Minihürden",categoryKey:"x_custom",subcategory:"Einbein",
  equipment:["Miniband"],parameters:[{key:"x_reps",label:"Rhythmus",inputType:"number" as const,
    unit:"Takte",defaultValue:"4",minValue:1,maxValue:10,stepValue:1}],
};
// The historical T23 source still has static category/parameter unions.
// This test deliberately sends untrusted JSON with future custom keys;
// the runtime allowlist, not the historical compile-time union, must decide.
function assertDynamicVocabulary(value:unknown, options:readonly UlcExerciseOption[]) {
  return assertUlcExerciseItemVocabulary(value as CreateUlcExerciseCatalogItemInput, options);
}
const fakeRow={
  kind:category.kind,key:category.key,label:category.label,parent_key:null,input_type:null,
  unit:"",sort_order:category.sortOrder,revision:1,is_active:true,
};

describe("ULC T29 standalone option repository and validation",()=>{
  it("uses organization-scoped option validation and rejects foreign or unlisted values",()=>{
    expect(()=>assertDynamicVocabulary(input,vocabulary)).not.toThrow();
    expect(()=>assertDynamicVocabulary({...input,subcategory:"Andere"},vocabulary)).toThrow();
    expect(()=>assertDynamicVocabulary({...input,equipment:["Fremdmaterial"]},vocabulary)).toThrow();
    expect(()=>assertDynamicVocabulary({...input,parameters:[
      {...input.parameters[0]!,inputType:"text" as const}]},vocabulary)).toThrow();
    expect(()=>assertDynamicVocabulary({...input,categoryKey:"x_nope"},vocabulary)).toThrow();
    expect(()=>assertDynamicVocabulary(input,ULC_EXERCISE_DEFAULT_OPTIONS)).toThrow();
  });

  it("requires the same transaction advisory lock for option create/rename and catalog writes",async()=>{
    const seen:Array<{sql:string,params:unknown}>=[],fake:UlcExerciseOptionSqlClient={
      unsafe:async(sql,params)=>{
        seen.push({sql,params});return [fakeRow];
      },
      begin:async(callback)=>callback({unsafe:async(sql,params)=>{
        seen.push({sql,params});return sql.includes("pg_advisory_xact_lock")?
          [{pg_advisory_xact_lock:null}]:[fakeRow];
      }}),
    };
    const repository=new PostgresUlcExerciseOptionRepository(fake);
    await repository.list("ulc-linz-preview");
    expect(seen[0]?.params).toEqual(["ulc-linz-preview"]);
    seen.length=0;
    await repository.save("ulc-linz-preview",{
      action:"create",kind:"material",label:"Miniband",
    });
    expect(seen[0]?.sql).toContain("pg_advisory_xact_lock");
    // T54 reserves labels of active AND inactive options within the same
    // organization and subcategory parent; the historical SQL also required
    // the parent category to be active for a new subcategory.
    expect(seen[1]?.sql).toContain("WHERE ($2 <> 'subcategory' OR EXISTS");
    expect(seen[1]?.sql).toContain("lower(reserved.label)=lower($4)");
    expect(seen[1]?.sql).toContain("reserved.parent_key IS NOT DISTINCT FROM $5");
    expect(seen[1]?.sql).not.toContain("reserved.is_active=true");
    expect((seen[1]?.params as unknown[])[0]).toBe("ulc-linz-preview");
    seen.length=0;
    await repository.save("ulc-linz",{
      action:"rename",kind:"material",key:"x_mat",label:"Loop",
      expectedRevision:1,
    });
    expect(seen[0]?.sql).toContain("pg_advisory_xact_lock");
    const sql=seen[1]!.sql;
    for(const table of [
      "ulc_linz_exercise_catalog_item","appbasis_exercise_catalog_item",
      "ulc_linz_exercise_parameter","appbasis_exercise_catalog_parameter",
    ])expect(sql).toContain(table);
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("revision=$5");
    expect(seen[1]?.params).toEqual(["ulc-linz","material","x_mat","Loop",1]);
    expect(seen).toHaveLength(2);
  });

  it("keeps a shared per-org lock throughout both overview reads and uses the rename lock key",async()=>{
    const seen:string[]=[];
    let releaseRead!:()=>void;
    let readStarted!:()=>void;
    const pendingRead=new Promise<void>(resolve=>{releaseRead=resolve;});
    const started=new Promise<void>(resolve=>{readStarted=resolve;});
    const client:UlcExerciseOptionSqlClient={
      unsafe:async()=>[],
      begin:async fn=>{
        seen.push("begin");
        const result=await fn({unsafe:async(sql,params)=>{
          expect(params).toEqual(["ulc-linz-preview"]);
          seen.push(sql);
          return [];
        }});
        seen.push("commit");
        return result;
      },
    };
    const options=new PostgresUlcExerciseOptionRepository(client);
    const reading=options.withReadLock("ulc-linz-preview",async()=>{
      seen.push("read catalog started");
      readStarted();
      await pendingRead;
      seen.push("read catalog and options completed");
      return 42;
    });
    await started;
    expect(seen.some(entry=>entry.includes("pg_advisory_xact_lock_shared"))).toBe(true);
    expect(seen).not.toContain("commit");
    releaseRead();
    await expect(reading).resolves.toBe(42);
    expect(seen[seen.length-2]).toBe("read catalog and options completed");
    expect(seen[seen.length-1]).toBe("commit");

    const lockQueries=seen.filter(entry=>entry.includes("pg_advisory_xact_lock"));
    seen.length=0;
    await options.withWriteLock("ulc-linz-preview",async()=>undefined);
    const writeQuery=seen.find(entry=>entry.includes("pg_advisory_xact_lock"))??"";
    expect(lockQueries).toHaveLength(1);
    expect(lockQueries[0]).toContain("pg_advisory_xact_lock_shared(");
    expect(writeQuery).toContain("pg_advisory_xact_lock(");
    expect(writeQuery).not.toContain("_shared");
    // Both lock kinds must derive their key from the exact same
    // organization-scoped PostgreSQL hash expression.
    expect(lockQueries[0]!.replace("pg_advisory_xact_lock_shared(",
      "pg_advisory_xact_lock(")).toBe(writeQuery);
  });

  it("fails closed for unapproved fields, category parent drift and semicolon-delimited material",()=>{
    for(const invalid of [
      {action:"create",kind:"category",label:"Test",organizationId:"other"},
      {action:"create",kind:"category",label:"Test",canEdit:true},
      {action:"rename",kind:"category",key:"warmup",label:"Test",expectedRevision:0},
      {action:"create",kind:"subcategory",label:"Test"},
      {action:"create",kind:"parameter",label:"Test",inputType:"boolean"},
      {action:"create",kind:"material",label:"untrimmed "},
      {action:"create",kind:"material",label:"Hütchen; klein"},
    ])expect(()=>parseUlcExerciseOptionMutation(invalid)).toThrow();
    expect(()=>parseUlcExerciseOptionMutation({action:"create",
      kind:"subcategory",label:"Einbein",parentKey:"x_custom"})).not.toThrow();
  });

  it("maps duplicate or stale revisions into a conflict",async()=>{
    const repository=new PostgresUlcExerciseOptionRepository({
      unsafe:async()=>[],
      begin:async(fn)=>fn({unsafe:async(sql)=>{
        if(sql.includes("pg_advisory_xact_lock"))return [];
        throw Object.assign(new Error("unique"),{code:"23505"});
      }}),
    });
    await expect(repository.save("ulc-linz",{
      action:"create",kind:"material",label:"ABC",
    })).rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
  });
});
