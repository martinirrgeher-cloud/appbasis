import { describe, expect, it } from "vitest";
import { createUlcExerciseCatalogItem } from "../worker/exercise-catalog-domain";
import { createUlcExerciseCatalogSingleSheetWorkbook } from "../worker/exercise-catalog-single-sheet";
import { createUlcExerciseCatalogImportPreviewToken, previewUlcExerciseCatalogImport } from "../worker/exercise-catalog-import";
import { applyUlcExerciseCatalogImportPreview } from "../worker/exercise-catalog-import-apply";

const org="ap7-unit",actor="ap7-actor";
function item(id:string,name:string,similarExerciseIds:string[]=[]){
  return {...createUlcExerciseCatalogItem({name,categoryKey:"warmup",similarExerciseIds},{id,organizationId:org}),isFavorite:false};
}
const a=item("file-a","A-Skip",["file-b"]),b=item("file-b","B-Skip");
const empty={items:[],trainingGroups:[]};
const file=()=>createUlcExerciseCatalogSingleSheetWorkbook({items:[a,b],trainingGroups:[]},"export");

describe("AP7 XLSX to two-phase apply",()=>{
  it("previews new linked exercises and writes relationships only after both exist",async()=>{
    const bytes=file(),preview=await previewUlcExerciseCatalogImport(bytes,empty);
    expect(preview.singleSheet).toBe(true);
    expect(preview.summary).toMatchObject({create:2,update:0,errors:0});
    expect(preview.rows[0]?.similarityTargets).toEqual([{kind:"new",recordKey:"excel-zeile-3"}]);
    expect(preview.rows[1]?.similarityTargets).toEqual([{kind:"new",recordKey:"excel-zeile-2"}]);
    expect(preview.rows[0]?.draft.similarExerciseIds).toEqual([]);
    const token=await createUlcExerciseCatalogImportPreviewToken(bytes,empty,org);
    const calls:string[]=[];
    const service={
      async create(_org:string,_actor:string,input:Parameters<typeof createUlcExerciseCatalogItem>[0]){
        expect(input.similarExerciseIds).toEqual([]);
        calls.push("create:"+input.name);
        return {id:"stored-"+input.name,name:input.name};
      },
      async update(_org:string,_actor:string,id:string,input:Parameters<typeof createUlcExerciseCatalogItem>[0]){
        expect(calls.slice(0,2)).toEqual(["create:A-Skip","create:B-Skip"]);
        expect(input.similarExerciseIds).toEqual([id==="stored-A-Skip"?"stored-B-Skip":"stored-A-Skip"]);
        calls.push("update:"+id);
        return {id,name:input.name};
      },
    };
    const args={preview,expectedPreviewToken:token,actualPreviewToken:token,organizationId:org,actorPrincipalId:actor,service};
    await expect(applyUlcExerciseCatalogImportPreview(args)).rejects.toMatchObject({code:"INVALID_IMPORT_PREVIEW"});
    expect(calls).toEqual([]);
    const result=await applyUlcExerciseCatalogImportPreview({...args,atomic:true});
    expect(result.summary).toMatchObject({created:2,updated:0,failed:0});
    expect(calls).toEqual(["create:A-Skip","create:B-Skip","update:stored-A-Skip","update:stored-B-Skip"]);
  });

  it("preserves existing edges even when exporting or importing only one row",async()=>{
    const storedA=item("stored-a","A-Skip",["stored-c"]),storedC=item("stored-c","C-Skip",["stored-a"]);
    const catalog={items:[storedA,storedC],trainingGroups:[]};
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(catalog,"export",[storedA]);
    const preview=await previewUlcExerciseCatalogImport(bytes,catalog);
    expect(preview.summary).toMatchObject({create:0,update:0,skip:1,errors:0});
    expect(preview.rows[0]?.draft.similarExerciseIds).toEqual(["stored-c"]);
    const omitted=await previewUlcExerciseCatalogImport(createUlcExerciseCatalogSingleSheetWorkbook({
      items:[item("file-a","A-Skip")],trainingGroups:[],
    },"export"),catalog);
    expect(omitted.summary).toMatchObject({update:0,skip:1,errors:0});
  });

  it("rejects unknown targets before writes and rejects stale tokens",async()=>{
    const unknown=createUlcExerciseCatalogSingleSheetWorkbook({items:[a,b],trainingGroups:[]},"export",[a]);
    const preview=await previewUlcExerciseCatalogImport(unknown,empty);
    expect(preview.summary.errors).toBeGreaterThan(0);
    expect(preview.rows[0]?.issues.map(issue=>issue.code)).toContain("UNKNOWN_SIMILAR_EXERCISE");
    const bytes=file(),good=await previewUlcExerciseCatalogImport(bytes,empty);
    const token=await createUlcExerciseCatalogImportPreviewToken(bytes,empty,org);
    const changed=await createUlcExerciseCatalogImportPreviewToken(bytes,{items:[item("unrelated","C-Skip")],trainingGroups:[]},org);
    const service={async create(){throw Error("must not write");},async update(){throw Error("must not write");}};
    await expect(applyUlcExerciseCatalogImportPreview({
      preview:good,expectedPreviewToken:token,actualPreviewToken:changed,organizationId:org,
      actorPrincipalId:actor,service,atomic:true,
    })).rejects.toMatchObject({code:"STALE_IMPORT_PREVIEW"});
  });

  it("throws instead of returning partial success when phase 2 fails",async()=>{
    const bytes=file(),preview=await previewUlcExerciseCatalogImport(bytes,empty);
    const token=await createUlcExerciseCatalogImportPreviewToken(bytes,empty,org);
    let creates=0,updates=0;
    await expect(applyUlcExerciseCatalogImportPreview({
      preview,expectedPreviewToken:token,actualPreviewToken:token,organizationId:org,
      actorPrincipalId:actor,atomic:true,
      service:{
        async create(_org,_actor,input){creates++;return {id:"stored-"+input.name,name:input.name};},
        async update(){updates++;throw Error("phase 2 failure");},
      },
    })).rejects.toMatchObject({code:"INVALID_IMPORT_PREVIEW"});
    expect([creates,updates]).toEqual([2,1]);
  });
});
