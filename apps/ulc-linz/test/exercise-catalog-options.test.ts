import { describe,expect,it } from "vitest";
import { readFileSync } from "node:fs";
import {
  parseUlcExerciseOptionMutation,
  PostgresUlcExerciseOptionRepository,
  UlcExerciseOptionConflictError,
  ULC_EXERCISE_DEFAULT_OPTIONS,
  assertUlcExerciseItemVocabulary,
  type UlcExerciseOption,
} from "../worker/exercise-catalog-options";
import { createUlcExerciseCatalogItem } from "../worker/exercise-catalog-domain";
import { createUlcExerciseCatalogWorkbook,buildUlcExerciseCatalogExchangeSheets }
  from "../worker/exercise-catalog-exchange";
import { previewUlcExerciseCatalogImport,createUlcExerciseCatalogImportPreviewToken }
  from "../worker/exercise-catalog-import";
import { ULC_LINZ_APP_HTML,ULC_LINZ_APP_SCRIPT,ULC_LINZ_APP_CSS }
  from "../worker/ui";

const cat:UlcExerciseOption={kind:"category",key:"x_custom",label:"Koordination",
  parentKey:null,inputType:null,unit:"",sortOrder:140,revision:1,isActive:true};
const sub:UlcExerciseOption={kind:"subcategory",key:"x_sub",label:"Einbein",
  parentKey:"x_custom",inputType:null,unit:"",sortOrder:10,revision:1,isActive:true};
const material:UlcExerciseOption={kind:"material",key:"x_mat",label:"Miniband",
  parentKey:null,inputType:null,unit:"",sortOrder:10,revision:1,isActive:true};
const parameter:UlcExerciseOption={kind:"parameter",key:"x_reps",label:"Rhythmus",
  parentKey:null,inputType:"number",unit:"Takte",sortOrder:190,revision:1,isActive:true};
const options=[...ULC_EXERCISE_DEFAULT_OPTIONS,cat,sub,material,parameter];
const input={
  name:"Koordination über Minihürden",categoryKey:"x_custom",subcategory:"Einbein",
  equipment:["Miniband"],parameters:[{key:"x_reps",label:"Rhythmus",inputType:"number" as const,
    unit:"Takte",defaultValue:"4",minValue:1,maxValue:10,stepValue:1}],
};
const fakeDbRows=[{
  kind:cat.kind,key:cat.key,label:cat.label,parent_key:null,input_type:null,
  unit:"",sort_order:cat.sortOrder,revision:cat.revision,is_active:true,
}];

describe("ULC T29 exercise vocab domain and permission boundaries",()=>{
  it("accepts dynamic category/parameter only via server-fetched option allowlist",()=>{
    expect(()=>createUlcExerciseCatalogItem(input,{id:"exercise-1",organizationId:"ulc-linz"})).toThrow();
    expect(()=>assertUlcExerciseItemVocabulary(input,options)).not.toThrow();
    expect(createUlcExerciseCatalogItem(input,{
      id:"exercise-1",organizationId:"ulc-linz",
      allowedCategoryKeys:options.filter(x=>x.kind==="category").map(x=>x.key),
      allowedParameterKeys:options.filter(x=>x.kind==="parameter").map(x=>x.key),
    })).toMatchObject({categoryKey:"x_custom",subcategory:"Einbein",equipment:["Miniband"]});
    expect(()=>assertUlcExerciseItemVocabulary({...input,subcategory:"Andere"},options)).toThrow();
    expect(()=>assertUlcExerciseItemVocabulary({...input,equipment:["Fremdmaterial"]},options)).toThrow();
    expect(()=>assertUlcExerciseItemVocabulary({...input,parameters:[
      {...input.parameters[0]!,inputType:"text" as const}]},options)).toThrow();
    expect(()=>assertUlcExerciseItemVocabulary({...input,categoryKey:"x_nope"},options)).toThrow();
  });
  it("never lets module write permission mutate options across organizations or via ignored fields",async()=>{
    const seen:Array<{sql:string,params:unknown}>=[],fake={
      unsafe:async(sql:string,params?:unknown)=>{
        seen.push({sql,params});return fakeDbRows;
      },
    };
    const repository=new PostgresUlcExerciseOptionRepository(fake);
    await repository.list("ulc-linz-preview");
    expect(seen[0]?.params).toEqual(["ulc-linz-preview"]);
    seen.length=0;
    await repository.save("ulc-linz-preview",{
      action:"create",kind:"material",label:"Miniband",
    });
    expect(seen[0]?.sql).toContain("WHERE $2 <> 'subcategory' OR EXISTS");
    expect((seen[0]?.params as unknown[])[0]).toBe("ulc-linz-preview");
    seen.length=0;
    await repository.save("ulc-linz",{
      action:"rename",kind:"material",key:"x_mat",label:"Loop",
      expectedRevision:1,
    });
    const sql=seen[0]!.sql;
    for(const table of [
      "ulc_linz_exercise_catalog_item","appbasis_exercise_catalog_item",
      "ulc_linz_exercise_parameter","appbasis_exercise_catalog_parameter",
    ])expect(sql).toContain(table);
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("revision=$5");
    expect(seen[0]?.params).toEqual(["ulc-linz","material","x_mat","Loop",1]);
    for(const extra of [
      {action:"create",kind:"category",label:"Test",organizationId:"other"},
      {action:"create",kind:"category",label:"Test",canEdit:true},
      {action:"rename",kind:"category",key:"warmup",label:"Test",expectedRevision:0},
      {action:"create",kind:"subcategory",label:"Test"},
      {action:"create",kind:"parameter",label:"Test",inputType:"boolean"},
      {action:"create",kind:"material",label:"untrimmed "},
    ])expect(()=>parseUlcExerciseOptionMutation(extra)).toThrow();
    await expect(repository.save("ulc-linz",{action:"rename",kind:"material",
      key:"x_mat",label:"Test",expectedRevision:1})).resolves.toBeDefined();
    expect(seen.length).toBe(2);
  });
  it("responds 409 for conflicting option revisions or duplicate labels",async()=>{
    const repo=new PostgresUlcExerciseOptionRepository({
      unsafe:async()=>{throw Object.assign(new Error("unique"),{code:"23505"});},
    });
    await expect(repo.save("ulc-linz",{action:"create",kind:"material",label:"ABC"}))
      .rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
  });
});

describe("ULC T29 mobile UI and separate permission fences",()=>{
  it("offers mobile multiple material choices, dynamic categories and centralized Stammdaten tab",()=>{
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-subcategory"');
    expect(ULC_LINZ_APP_HTML).toContain('class="exercise-catalog-equipment-choices"');
    expect(ULC_LINZ_APP_HTML).toContain('data-exercise-options-source="catalog"');
    expect(ULC_LINZ_APP_HTML).toContain('data-exercise-options-source="masterdata"');
    expect(ULC_LINZ_APP_HTML).toContain('data-masterdata-tab="options"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('options:');
    expect(ULC_LINZ_APP_SCRIPT).toContain("exerciseCatalogVocabulary=");
    expect(ULC_LINZ_APP_SCRIPT).toContain('source==="catalog"?exerciseCatalogCanEdit:masterdataCanEdit');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/api/modules/athletes/masterdata/exercise-options"');
    expect(ULC_LINZ_APP_CSS).toContain("exercise-catalog-equipment-choices");
    expect(()=>new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
    const routes=readFileSync(new URL("../worker/index.ts",import.meta.url),"utf8");
    expect(routes).toContain('location==="catalog"');
    expect(routes).toContain("authorizeExerciseCatalogRequest(");
    expect(routes).toContain("authorizeAthletesRequest(");
    expect(routes.indexOf('url.pathname === "/api/modules/exercise-catalog/options"'))
      .toBeLessThan(routes.indexOf('url.pathname.startsWith("/api/modules/exercise-catalog/")'));
  });
});

describe("ULC T29 Excel v3 current lists",()=>{
  it("exports dynamic category, subcategory, material and parameter keys with actual labels",async()=>{
    const catalog={items:[],trainingGroups:[],vocabulary:options};
    const sheets=buildUlcExerciseCatalogExchangeSheets(catalog,"template");
    const lists=sheets.find(s=>s.name==="Listen")!.rows;
    for(const row of [
      ["Kategorie","x_custom","Koordination",""],
      ["Unterkategorie","x_sub","Einbein","Koordination"],
      ["Material","x_mat","Miniband",""],
      ["Planungsparameter","x_reps","Rhythmus","Takte / number"],
    ])expect(lists).toContainEqual(row);
    const workbook=createUlcExerciseCatalogWorkbook(catalog,"template");
    const preview=await previewUlcExerciseCatalogImport(workbook,catalog);
    expect(preview.summary.errors).toBe(0);
    const first=await createUlcExerciseCatalogImportPreviewToken(workbook,catalog,"ulc-linz");
    const renamed=options.map(x=>x.kind==="category"&&x.key==="x_custom"
      ? {...x,label:"Koordination NEU",revision:2}:x);
    const second=await createUlcExerciseCatalogImportPreviewToken(workbook,
      {...catalog,vocabulary:renamed},"ulc-linz");
    expect(first).not.toBe(second);
  });
});
