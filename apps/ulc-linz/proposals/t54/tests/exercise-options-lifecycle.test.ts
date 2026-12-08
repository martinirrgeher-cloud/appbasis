import {describe,it,expect} from "vitest";
import {
  PostgresUlcExerciseOptionRepository,
  UlcExerciseOptionConflictError,
  parseUlcExerciseOptionMutation,
  assertUlcExerciseItemVocabulary,
  type UlcExerciseOption,
  type UlcExerciseOptionSqlClient,
} from "../worker/exercise-catalog-options";
import type {CreateUlcExerciseCatalogItemInput} from "../worker/exercise-catalog-domain";

const original:UlcExerciseOption={
  kind:"parameter",key:"x_load",label:"Last",unit:"",
  parentKey:null,inputType:"number",sortOrder:10,revision:1,isActive:false,
};
const row={kind:original.kind,key:original.key,label:original.label,
  parent_key:null,input_type:"number",unit:"",sort_order:10,
  revision:1,is_active:false};
const sample={
  categoryKey:"strength",subcategory:null,equipment:[],
  parameters:[{key:"x_load",label:"Last",unit:"",inputType:"number",
    defaultValue:null,minValue:null,maxValue:null,stepValue:null,
    isRequired:false,sortOrder:10}],
} as unknown as CreateUlcExerciseCatalogItemInput;
const cat:UlcExerciseOption={kind:"category",key:"strength",label:"Kraft",
  unit:"",parentKey:null,inputType:null,sortOrder:10,revision:1,isActive:true};

describe("T54 protected option lifecycle",()=>{
 it("validates exact action payloads, revisions and editable parameter units",()=>{
  for(const action of ["deactivate","activate","delete","rename"]){
   expect(parseUlcExerciseOptionMutation({
     action,kind:"material",key:"x_band",label:"Band",expectedRevision:2,
   })).toMatchObject({action,kind:"material",expectedRevision:2});
  }
  expect(parseUlcExerciseOptionMutation({
    action:"updateUnit",kind:"parameter",key:"x_load",label:"Last",
    unit:"kg",expectedRevision:2,
  })).toMatchObject({unit:"kg"});
  for(const raw of [
    {action:"updateUnit",kind:"material",key:"x_band",label:"Band",unit:"m",expectedRevision:1},
    {action:"updateUnit",kind:"parameter",key:"x_load",label:"Last",unit:"m ".repeat(20),expectedRevision:1},
    {action:"deactivate",kind:"material",key:"x_band",label:"Band",expectedRevision:0},
    {action:"delete",kind:"parameter",key:"x_load",label:"Last",expectedRevision:1,organizationId:"other"},
  ])expect(()=>parseUlcExerciseOptionMutation(raw)).toThrow();
 });
 it("allows unchanged inactive assignments on existing exercises, never new inactive selections",()=>{
  expect(()=>assertUlcExerciseItemVocabulary(sample,[cat,original])).toThrow();
  expect(()=>assertUlcExerciseItemVocabulary(sample,[cat,original],sample)).not.toThrow();
  expect(()=>assertUlcExerciseItemVocabulary(sample,[cat,original],{
    ...sample,parameters:[],
  })).toThrow();
  expect(()=>assertUlcExerciseItemVocabulary({...sample,parameters:[]},
    [cat,original])).not.toThrow();
 });
 it("lists inactive values for admins and toggles only matching revisions",async()=>{
  const statements:string[]=[];
  const client:UlcExerciseOptionSqlClient={
   unsafe:async()=>[],
   begin:async fn=>fn({unsafe:async(sql)=>{
    statements.push(sql);
    if(sql.includes("pg_advisory_xact_lock"))return [];
    return [{...row,is_active:true,revision:2}];
   }}),
  };
  const repo=new PostgresUlcExerciseOptionRepository(client);
  await repo.save("ulc-linz-preview",{
   action:"activate",kind:"parameter",key:"x_load",label:"Last",expectedRevision:1,
  });
  expect(statements.join("\n")).toContain("revision=$6 AND is_active<>$5");
  statements.length=0;
  await repo.save("ulc-linz-preview",{
   action:"updateUnit",kind:"parameter",key:"x_load",label:"Last",unit:"kg",
   expectedRevision:1,
  });
  expect(statements.join("\n")).toContain("SET unit=$5");
 });
 it("rejects deletion of used or referenced options before any DELETE",async()=>{
  const seen:string[]=[];
  const client:UlcExerciseOptionSqlClient={
   unsafe:async()=>[],
   begin:async fn=>fn({unsafe:async sql=>{
    seen.push(sql);
    if(sql.includes("pg_advisory_xact_lock"))return [];
    if(sql.includes("LOCK TABLE"))return [];
    if(sql.includes("FOR UPDATE"))return [row];
    if(sql.includes(") AS in_use"))return [{in_use:true}];
    throw Error("unsafe DELETE reached for referenced option");
   }}),
  };
  const repo=new PostgresUlcExerciseOptionRepository(client);
  await expect(repo.save("ulc-linz-preview",{
   action:"delete",kind:"parameter",key:"x_load",label:"Last",expectedRevision:1,
  })).rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
  expect(seen.some(s=>s.includes("DELETE FROM"))).toBe(false);
  expect(seen.some(s=>s.includes("appbasis_exercise_catalog_parameter"))).toBe(true);
 });
 it("deletes only when the four reference tables and child-category count are empty",async()=>{
  const seen:string[]=[];
  const client:UlcExerciseOptionSqlClient={
   unsafe:async()=>[],
   begin:async fn=>fn({unsafe:async sql=>{
    seen.push(sql);
    if(sql.includes("pg_advisory_xact_lock"))return [];
    if(sql.includes("LOCK TABLE"))return [];
    if(sql.includes("FOR UPDATE"))return [row];
    if(sql.includes(") AS in_use"))return [{in_use:false}];
    if(sql.includes("DELETE FROM public.ulc_linz_exercise_option"))return [row];
    throw Error("unknown SQL");
   }}),
  };
  const repo=new PostgresUlcExerciseOptionRepository(client);
  const result=await repo.save("ulc-linz-preview",{
   action:"delete",kind:"parameter",key:"x_load",label:"Last",expectedRevision:1,
  });
  expect(result.key).toBe("x_load");
  expect(seen.at(-1)).toContain("DELETE FROM public.ulc_linz_exercise_option");
 });
});
