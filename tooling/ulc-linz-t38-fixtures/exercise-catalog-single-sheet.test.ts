import {describe,expect,it} from "vitest";
import {readXlsxWorkbook} from "@appbasis/xlsx";
import {ULC_EXERCISE_DEFAULT_OPTIONS} from "../worker/exercise-catalog-options";
import {
  createUlcExerciseCatalogSingleSheetWorkbook,
  convertUlcSingleSheetWorkbookIfPresent,
} from "../worker/exercise-catalog-single-sheet";
import {previewUlcExerciseCatalogImport} from "../worker/exercise-catalog-import";
import type {UlcExerciseCatalogOverview} from "../worker/exercise-catalog-service";

const cats=[
  ...ULC_EXERCISE_DEFAULT_OPTIONS,
  {kind:"subcategory",key:"x_flug",label:"Fliegend",parentKey:"max_velocity",
   unit:"",inputType:null,sortOrder:20,revision:1,isActive:true},
  // Same label is legal in two DIFFERENT categories; lookup must use parent.
  {kind:"subcategory",key:"x_flug_strength",label:"Fliegend",parentKey:"strength",
   unit:"",inputType:null,sortOrder:30,revision:1,isActive:true},
  {kind:"material",key:"x_cone",label:"Hütchen",parentKey:null,
   unit:"",inputType:null,sortOrder:10,revision:1,isActive:true},
  {kind:"material",key:"x_band",label:"Miniband",parentKey:null,
   unit:"",inputType:null,sortOrder:20,revision:1,isActive:true},
  {kind:"parameter",key:"x_custom",label:"Individuelle Wiederholung",parentKey:null,
   unit:"x",inputType:"number",sortOrder:200,revision:1,isActive:true},
] as const;
const a={
  id:"private-exercise-id-1",organizationId:"private-org-id",
  name:"Fliegende 30 Meter",categoryKey:"max_velocity",subcategory:"Fliegend",
  difficultyKey:"medium",goal:"Tempo",description:"Locker sprinten",
  coachingCues:"Arme mitnehmen",commonMistakes:"Verkrampfen",
  equipment:["Hütchen","Miniband"],videoUrl:"https://example.test/1",
  videoUrls:["https://example.test/1","https://example.test/2"],
  groupIds:["private-group-id"],similarExerciseIds:["private-exercise-id-2"],
  parameters:[{key:"distance_m",label:"Distanz",unit:"m",inputType:"number",
    defaultValue:"30",minValue:10,maxValue:80,stepValue:5,isRequired:true,sortOrder:10},
    {key:"x_custom",label:"Individuelle Wiederholung",unit:"x",inputType:"number",
      defaultValue:"2",minValue:null,maxValue:null,stepValue:null,
      isRequired:false,sortOrder:20}],
  isActive:true,isFavorite:false,
};
const b={...a,id:"private-exercise-id-2",name:"Andere Sprintübung",equipment:[],
  similarExerciseIds:[],videoUrl:null,videoUrls:[],groupIds:[],parameters:[]};
const catalog={
  items:[a,b],
  trainingGroups:[
    {id:"private-group-id",name:"Sprintgruppe",shortName:"SP",sortOrder:10},
    // Full name of one group collides with another group\u0027s short name.
    {id:"private-group-id-2",name:"Mittelstrecke",shortName:"Sprintgruppe",sortOrder:20},
  ],
  vocabulary:cats,
} as unknown as UlcExerciseCatalogOverview;

describe("T38 Excel one-sheet user-friendly interface",()=>{
  it("creates exactly ONE ÜBUNGEN sheet; no technical IDs or key columns anywhere in xlsx",async()=>{
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(catalog,"export");
    const xml=new TextDecoder().decode(bytes);
    expect(xml).not.toContain("private-exercise-id");
    expect(xml).not.toContain("private-org-id");
    expect(xml).not.toContain("private-group-id");
    expect(xml).not.toContain("<sheet name=\"Gruppen\"");
    expect(xml).not.toContain("<sheet name=\"Listen\"");
    expect(xml).toContain("<dataValidations");
    expect(xml).toContain("type=\"list\"");
    expect(xml).toContain("hidden=\"1\"");
    const wb=await readXlsxWorkbook(bytes,{decodeDates:false});
    expect([...wb.keys()]).toEqual(["Übungen"]);
    const header=wb.get("Übungen")![0]!.cells;
    expect(header.slice(0,4)).toEqual(["Name","Kategorie","Unterkategorie","Schwierigkeit"]);
    expect(header).toContain("Material 1");
    expect(header).toContain("Material 2");
    expect(header).toContain("Parameter 1");
    expect(header).toContain("Trainingsgruppe 1");
    expect(header).not.toContain("ID");
    expect(header).not.toContain("Datensatz-Schlüssel");
  });
  it("generates an empty import template with dropdowns but no demo exercises",async()=>{
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(catalog,"template");
    const wb=await readXlsxWorkbook(bytes,{decodeDates:false});
    expect([...wb.keys()]).toEqual(["Übungen"]);
    const converted=convertUlcSingleSheetWorkbookIfPresent(wb,catalog);
    expect(converted.get("Übungen")).toHaveLength(1);
    expect(new TextDecoder().decode(bytes)).toContain("Miniband");
  });
  it("converts labels and multiple Excel Material columns in memory, never exposing IDs in workbook",async()=>{
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(catalog,"export");
    const wb=await readXlsxWorkbook(bytes,{decodeDates:false});
    const converted=convertUlcSingleSheetWorkbookIfPresent(wb,catalog);
    expect([...converted.keys()]).toEqual([
      "Übungen","Gruppen","Parameter","Erweiterungen","Listen","Hinweise",
    ]);
    const exercise=converted.get("Übungen")!.find(row=>row.cells[2]==="Fliegende 30 Meter")!;
    expect(exercise.cells[1]).toBe("");
    expect(exercise.cells[3]).toBe("max_velocity");
    expect(exercise.cells[10]).toBe("Hütchen; Miniband");
    expect(converted.get("Gruppen")![1]!.cells).toContain("Sprintgruppe");
    expect(converted.get("Gruppen")![1]!.cells[3]).toBe("private-group-id"); // in-memory ONLY
    expect(converted.get("Parameter")!.length).toBeGreaterThan(2);
    const extension=converted.get("Erweiterungen")!.find(row=>row.cells[0]===exercise.cells[0])!;
    expect(extension.cells.join(";")).toContain("private-exercise-id-2");
    const result=await previewUlcExerciseCatalogImport(bytes,catalog);
    expect(result.summary.errors).toBe(0);
    expect(result.summary.rows).toBe(2);
    expect(result.rows[0]!.sourceId).toBeNull();
    expect(result.rows[0]!.matchedExerciseId).not.toBeNull();
  });
  it("rejects foreign, inactive or stale selection labels instead of guessing keys",async()=>{
    const wb=await readXlsxWorkbook(createUlcExerciseCatalogSingleSheetWorkbook(catalog,"export"),{decodeDates:false});
    const changed=new Map(wb);
    const rows=[...changed.get("Übungen")!].map(x=>({...x,cells:[...x.cells]}));
    const selected=rows.find(x=>x.cells[0]==="Fliegende 30 Meter")!;
    selected.cells[1]="Unbekannte Kategorie";
    changed.set("Übungen",rows);
    expect(()=>convertUlcSingleSheetWorkbookIfPresent(changed,catalog)).toThrow(/Kategorie/);
  });
  it("roundtrips 33 and 100 planning parameters past the old 255-column reader limit, safely bounded",async()=>{
    for(const slotCount of [33,100]){
    const options=Array.from({length:slotCount},(_,n)=>({
      kind:"parameter" as const,key:"x_p_"+n,label:"Parameter Spezial "+n,
      parentKey:null,inputType:"number" as const,unit:"",
      sortOrder:500+n*10,revision:1,isActive:true,
    }));
    const item={...a,similarExerciseIds:[],parameters:options.map((p,n)=>({
      key:p.key,label:p.label,unit:"",inputType:"number" as const,
      defaultValue:String(n+1),minValue:null,maxValue:null,stepValue:null,
      isRequired:false,sortOrder:p.sortOrder,
    }))};
    const big={...catalog,items:[item],vocabulary:[...cats,...options]} as unknown as UlcExerciseCatalogOverview;
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(big,"export");
    const direct=await readXlsxWorkbook(bytes,{decodeDates:false,maxColumnIndex:1420});
    expect([...direct.keys()]).toEqual(["Übungen"]);
    expect(direct.get("Übungen")![0]!.cells.length).toBeGreaterThan(255);
    const preview=await previewUlcExerciseCatalogImport(bytes,big);
    expect(preview.summary.errors).toBe(0);
    expect(preview.summary.rows).toBe(1);
    expect(preview.rows[0]!.draft.parameters).toHaveLength(slotCount);
    }
  });
  it("preserves individual per-exercise parameter label/unit instead of replacing them with vocabulary metadata",async()=>{
    const personalParameter={
      ...a.parameters[0],label:"Sprintstrecke in km",unit:"km",
      defaultValue:"0.03",minValue:0.01,maxValue:0.08,stepValue:0.005,
    };
    const customItem={...a,similarExerciseIds:[],parameters:[personalParameter,...a.parameters.slice(1)]};
    const customCatalog={...catalog,items:[customItem]} as unknown as UlcExerciseCatalogOverview;
    const bytes=createUlcExerciseCatalogSingleSheetWorkbook(customCatalog,"export");
    const parsed=await readXlsxWorkbook(bytes,{decodeDates:false,maxColumnIndex:1420});
    const converted=convertUlcSingleSheetWorkbookIfPresent(parsed,customCatalog);
    const p=converted.get("Parameter")!.find(row=>row.cells[3]==="distance_m")!;
    expect(p.cells[4]).toBe("Sprintstrecke in km");
    expect(p.cells[5]).toBe("km");
    expect(p.cells[6]).toBe("number");
    expect(p.cells[7]).toBe("0.03");
    const preview=await previewUlcExerciseCatalogImport(bytes,customCatalog);
    expect(preview.summary.errors).toBe(0);
    const stored=preview.rows[0]!.draft.parameters.find(x=>x.key==="distance_m")!;
    expect(stored.label).toBe("Sprintstrecke in km");
    expect(stored.unit).toBe("km");
    expect(stored.defaultValue).toBe("0.03");
  });
  it("keeps unchanged multi-sheet v1/v2/v3 workbook contracts untouched",()=>{
    const old=new Map<string,any>([["Übungen",[]],["Hinweise",[]],["Parameter",[]]]);
    expect(convertUlcSingleSheetWorkbookIfPresent(old,catalog)).toBe(old);
  });
});
