/**
 * T38: human-editable, ONE-sheet XLSX exchange.  No internal IDs or keys occur
 * anywhere in the file (including the hidden list source cells).
 *
 * The v4 workbook is translated *only in memory* into the reviewed v3 six-sheet
 * representation, so the existing protected preview, CAS token and apply gates
 * continue to own authorization, validation and database mutations.
 */
import {
  createStoredXlsxZip as zipStored,
  xlsxColumnName as colName,
  xlsxUtf8 as utf8,
  xlsxXmlEscape as esc,
  type XlsxSheetRow,
} from "@appbasis/xlsx";
import { ULC_EXERCISE_DIFFICULTIES } from "./exercise-catalog-domain";
import { ULC_EXERCISE_DEFAULT_OPTIONS, type UlcExerciseOption } from "./exercise-catalog-options";
import {
  ULC_EXERCISE_CATALOG_EXCHANGE_VERSION,
  ULC_EXERCISE_CATALOG_EXERCISE_HEADERS,
  ULC_EXERCISE_CATALOG_GROUP_HEADERS,
  ULC_EXERCISE_CATALOG_PARAMETER_HEADERS,
  ULC_EXERCISE_CATALOG_EXTENSION_HEADERS,
} from "./exercise-catalog-exchange";
import type { UlcExerciseCatalogOverview } from "./exercise-catalog-service";
import { planUlcImportSimilarities, normalizeUlcImportExerciseName, type UlcImportSimilarityPlanRow } from "./exercise-catalog-import-similarities";

type Mode = "template"|"export";
type Row = XlsxSheetRow;
type Option = UlcExerciseOption;
type CatalogWithVocabulary = UlcExerciseCatalogOverview & {readonly vocabulary?:readonly Option[]};
type CatalogItem = UlcExerciseCatalogOverview["items"][number];

const BASICS = [
  "Name","Kategorie","Unterkategorie","Schwierigkeit",
  "Trainingsziel","Beschreibung / Ausführung","Trainerhinweise",
  "Typische Fehler","Aktiv",
] as const;
const FIELDS = ["Parameter","Bezeichnung","Einheit","Eingabetyp","Wert","Minimum","Maximum","Schrittweite","Pflicht","Reihenfolge"] as const;
type SlotKind = "material"|"group"|"video"|"similar"|"parameter";
type Counts = Readonly<Record<SlotKind,number>>;
const MAX_SLOTS = 100;
const VALIDATION_ROWS = 1001;
const NORMALIZE = (s:string)=>s.normalize("NFKC").trim().toLocaleLowerCase("de");
const fail = (m:string):never => {throw Error("Ein-Blatt-Übungskatalog: "+m);};

function options(catalog:UlcExerciseCatalogOverview):readonly Option[]{
  return (catalog as CatalogWithVocabulary).vocabulary ?? ULC_EXERCISE_DEFAULT_OPTIONS;
}
function active(catalog:UlcExerciseCatalogOverview,kind:Option["kind"]):readonly Option[]{
  return options(catalog).filter(o=>o.kind===kind&&o.isActive);
}
function uniq(values:readonly string[]):readonly string[]{
  return [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"de"));
}
function ensureUniqueLabels(values:readonly string[],kind:string,normalize=NORMALIZE):void{
  const seen=new Set<string>();
  for(const name of values){
    const normalized=normalize(name);
    if(seen.has(normalized))fail(kind+" enthält doppelte Bezeichnungen: "+name);
    seen.add(normalized);
  }
}
function byLabel<T extends {label:string}>(values:readonly T[],value:string,what:string):T{
  const matching=values.filter(x=>NORMALIZE(x.label)===NORMALIZE(value));
  if(matching.length!==1)fail(what+" '"+value+"' ist nicht eindeutig bzw. nicht in der aktuellen Auswahlliste. Bitte in der App ergänzen und die Vorlage erneut laden.");
  return matching[0]!;
}
function byName<T extends {name:string}>(values:readonly T[],value:string,what:string):T{
  const matching=values.filter(x=>NORMALIZE(x.name)===NORMALIZE(value));
  if(matching.length!==1)fail(what+" '"+value+"' ist nicht eindeutig bzw. nicht verfügbar.");
  return matching[0]!;
}
function groupLabel(g:UlcExerciseCatalogOverview["trainingGroups"][number]):string{return g.name;}

function slotCounts(catalog:UlcExerciseCatalogOverview,mode:Mode):Counts{
  const items=mode==="export"?catalog.items:[];
  const count=(min:number,fn:(x:CatalogItem)=>number)=>{
    const value=Math.max(min,...items.map(fn));
    if(value>MAX_SLOTS)fail("Zu viele Zuordnungen pro Übung für eine einblättrige Datei.");
    return value;
  };
  return {
    material:count(6,x=>x.equipment.length),
    group:count(5,x=>x.groupIds.length),
    video:count(4,x=>x.videoUrls.length),
    similar:count(5,x=>x.similarExerciseIds.length),
    parameter:count(8,x=>x.parameters.length),
  };
}
function columnsFor(counts:Counts):string[]{
  const headers=[...BASICS] as string[];
  for(const [key,prefix] of [
    ["material","Material"],["group","Trainingsgruppe"],
    ["video","Video-/Weblink"],["similar","Ähnliche Übung"],
  ] as const){
    for(let n=1;n<=counts[key];n++)headers.push(prefix+" "+n);
  }
  for(let n=1;n<=counts.parameter;n++)
    for(const field of FIELDS)headers.push(field+" "+n);
  return headers;
}
function valuesFor(item:CatalogItem,catalog:UlcExerciseCatalogOverview,counts:Counts):string[]{
  const cats=options(catalog).filter(o=>o.kind==="category");
  const category=cats.find(x=>x.key===item.categoryKey);
  if(!category)throw Error("Die Kategorie von '"+item.name+"' fehlt in der Auswahlliste.");
  const difficulty=ULC_EXERCISE_DIFFICULTIES.find(x=>x.key===item.difficultyKey);
  if(item.difficultyKey&&!difficulty)fail("Ungültige Schwierigkeit für '"+item.name+"'.");
  const row=[
    item.name,category.label,item.subcategory??"",difficulty?.label??"",
    item.goal??"",item.description??"",item.coachingCues??"",
    item.commonMistakes??"",item.isActive?"ja":"nein",
  ];
  const fill=(count:number,data:readonly string[])=>{
    if(data.length>count)fail("Die vorhandene Übung '"+item.name+"' benötigt mehr Spalten.");
    for(let n=0;n<count;n++)row.push(data[n]??"");
  };
  fill(counts.material,item.equipment);
  fill(counts.group,item.groupIds.map(id=>{
    const group=catalog.trainingGroups.find(g=>g.id===id);
    if(!group)throw Error("Trainingsgruppe in '"+item.name+"' ist nicht sichtbar.");
    return groupLabel(group);
  }));
  fill(counts.video,item.videoUrls);
  fill(counts.similar,item.similarExerciseIds.map(id=>{
    const similar=catalog.items.find(x=>x.id===id);
    if(!similar)throw Error("Ähnliche Übung in '"+item.name+"' ist nicht sichtbar.");
    return similar.name;
  }));
  const params=options(catalog).filter(x=>x.kind==="parameter");
  for(let n=0;n<counts.parameter;n++){
    const p=item.parameters[n];
    if(!p){row.push(...Array.from({length:FIELDS.length},()=>""));continue;}
    const current=params.find(x=>x.key===p.key);
    if(!current)throw Error("Planungsparameter '"+p.key+"' von '"+item.name+"' ist nicht verfügbar.");
    row.push(current.label,p.label,p.unit,p.inputType==="number"?"Zahl":"Text",p.defaultValue??"",
      p.minValue===null?"":String(p.minValue),
      p.maxValue===null?"":String(p.maxValue),
      p.stepValue===null?"":String(p.stepValue),
      p.isRequired?"ja":"nein",String(p.sortOrder));
  }
  return row;
}
function xmlRows(rows:readonly (readonly string[])[],lists:readonly (readonly string[])[],helperStart:number):string{
  const all=new Map<number,Map<number,string>>();
  const put=(r:number,c:number,v:string)=>{
    if(v==="")return;
    if(!all.has(r))all.set(r,new Map());
    all.get(r)!.set(c,v);
  };
  rows.forEach((row,r)=>row.forEach((v,c)=>put(r+1,c,v)));
  lists.forEach((values,j)=>values.forEach((v,i)=>put(i+2,helperStart+j,v)));
  return [...all.entries()].sort((a,b)=>a[0]-b[0]).map(([r,cells])=>{
    const cs=[...cells.entries()].sort((a,b)=>a[0]-b[0]).map(([c,v])=>{
      const style=r===1&&c<helperStart?' s="1"':"";
      return '<c r="'+colName(c)+r+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
    }).join("");
    return '<row r="'+r+'">'+cs+'</row>';
  }).join("");
}
function singleSheetXml(catalog:UlcExerciseCatalogOverview,rows:string[][],counts:Counts):string{
  const h=columnsFor(counts);
  const start=h.length+1;
  const lists=[
    uniq(active(catalog,"category").map(x=>x.label)),
    uniq(active(catalog,"subcategory").map(x=>x.label)),
    uniq(ULC_EXERCISE_DIFFICULTIES.map(x=>x.label)),
    uniq(active(catalog,"material").map(x=>x.label)),
    uniq(catalog.trainingGroups.map(x=>x.name)),
    uniq(catalog.items.map(x=>x.name)),
    uniq(active(catalog,"parameter").map(x=>x.label)),
    ["ja","nein"],
    ["Zahl","Text"],
  ];
  for(const [i,name] of ["Kategorie","Unterkategorie","Schwierigkeit","Material","Trainingsgruppe","Ähnliche Übung","Parameter","Ja/Nein","Eingabetyp"].entries())
    ensureUniqueLabels(lists[i]!,name);
  const byColumn=new Map<number,number>();
  byColumn.set(1,0);byColumn.set(2,1);byColumn.set(3,2);byColumn.set(8,7);
  let cursor=BASICS.length;
  for(const [kind,list] of [
    ["material",3],["group",4],["video",-1],["similar",5],
  ] as const){
    for(let i=0;i<counts[kind];i++){
      if(list>=0)byColumn.set(cursor,list);
      cursor++;
    }
  }
  for(let i=0;i<counts.parameter;i++){
    byColumn.set(cursor,6);
    byColumn.set(cursor+3,8);
    byColumn.set(cursor+8,7);
    cursor+=FIELDS.length;
  }
  let validationCount=0;
  const validation=[...byColumn.entries()].filter(([_,i])=>lists[i]!.length).map(([c,i])=>{
    validationCount++;
    const values=lists[i]!;
    const src='$'+colName(start+i)+'$2:$'+colName(start+i)+'$'+(1+values.length);
    // New exercise names are not yet in the stored dropdown. Permit free text
    // only in the similarity columns; all other option lists stay restrictive.
    const errorSettings=i===5?'showErrorMessage="0"':'showErrorMessage="1" errorStyle="stop"';
    return '<dataValidation type="list" allowBlank="1" showDropDown="0" '+errorSettings+' sqref="'+
      colName(c)+'2:'+colName(c)+VALIDATION_ROWS+'"><formula1>'+esc(src)+'</formula1></dataValidation>';
  }).join("");
  const widths=h.map((x,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+
    (i===0?32:i===5?50:i===6||i===7?30:i>=BASICS.length?20:22)+
    '" customWidth="1"/>').join("");
  const hidden=lists.map((_,j)=>'<col min="'+(start+j+1)+'" max="'+(start+j+1)+'" hidden="1"/>').join("");
  const last=colName(start+lists.length-1);
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<dimension ref="A1:'+last+Math.max(rows.length,1+Math.max(...lists.map(v=>v.length)))+'"/>'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<cols>'+widths+hidden+'</cols>'+
    '<sheetData>'+xmlRows(rows,lists,start)+'</sheetData>'+
    '<autoFilter ref="A1:'+colName(h.length-1)+Math.max(1,rows.length)+'"/>'+
    '<dataValidations count="'+validationCount+'">'+validation+'</dataValidations>'+
    '</worksheet>';
}
export function createUlcExerciseCatalogSingleSheetWorkbook(
  catalog:UlcExerciseCatalogOverview,mode:Mode,
  exportItems:readonly CatalogItem[]=catalog.items,
):Uint8Array{
  const counts=slotCounts({...catalog,items:exportItems},mode);
  const headers=columnsFor(counts);
  const rows=[headers];
  if(mode==="export"){
    ensureUniqueLabels(catalog.items.map(x=>x.name),"Übungsname",normalizeUlcImportExerciseName);
    for(const item of [...exportItems].sort((a,b)=>a.name.localeCompare(b.name,"de")))
      rows.push(valuesFor(item,catalog,counts));
  }
  const xml=singleSheetXml(catalog,rows,counts);
  const zipFiles=[
    {name:"[Content_Types].xml",content:utf8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')},
    {name:"_rels/.rels",content:utf8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')},
    {name:"xl/workbook.xml",content:utf8('<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Übungen" sheetId="1" r:id="rId1"/></sheets></workbook>')},
    {name:"xl/_rels/workbook.xml.rels",content:utf8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')},
    {name:"xl/styles.xml",content:utf8('<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCEEE7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')},
    {name:"xl/worksheets/sheet1.xml",content:utf8(xml)},
  ];
  return zipStored(zipFiles);
}
function requireSheetLayout(headers:readonly string[]):Counts{
  if(headers.slice(0,BASICS.length).join("\u0000")!==BASICS.join("\u0000"))
    fail("Spaltenüberschriften fehlen oder wurden verändert.");
  let i=BASICS.length;
  const counts:Record<SlotKind,number>={material:0,group:0,video:0,similar:0,parameter:0};
  for(const [kind,prefix] of [
    ["material","Material"],["group","Trainingsgruppe"],
    ["video","Video-/Weblink"],["similar","Ähnliche Übung"],
  ] as const){
    while(headers[i]===prefix+" "+(counts[kind]+1)){
      counts[kind]++;i++;
      if(counts[kind]>MAX_SLOTS)fail("Zu viele "+prefix+"-Spalten.");
    }
  }
  while(headers[i]==="Parameter "+(counts.parameter+1)){
    const n=counts.parameter+1;
    for(const field of FIELDS){
      if(headers[i]!==field+" "+n)fail("Die Planungsparameter-Spalten "+n+" sind unvollständig.");
      i++;
    }
    counts.parameter++;
    if(counts.parameter>MAX_SLOTS)fail("Zu viele Planungsparameter-Spalten.");
  }
  if(i!==headers.length||Object.values(counts).some(n=>n<1))
    fail("Die einblättrige Spaltenreihenfolge wurde verändert.");
  return counts;
}
function cell(cells:readonly string[],i:number):string{return (cells[i]??"").trim();}
export interface UlcSingleSheetImportPreparation {
  readonly workbook: ReadonlyMap<string,readonly Row[]>;
  readonly similarities?: ReadonlyMap<string,UlcImportSimilarityPlanRow>;
}

function convertRows(
  rows:readonly Row[],catalog:UlcExerciseCatalogOverview,
):UlcSingleSheetImportPreparation{
  const headerRow=rows[0];
  if(!headerRow)throw Error("Die Datei hat keine Überschrift.");
  const headerCells=headerRow.cells.map(v=>(v??"").trim());
  const totalHeaders=headerCells.reduce((end,v,i)=>v?i+1:end,0);
  const counts=requireSheetLayout(headerCells.slice(0,totalHeaders));
  const width=columnsFor(counts).length;
  const ex:Row[]=[{rowNumber:1,cells:[...ULC_EXERCISE_CATALOG_EXERCISE_HEADERS]}];
  const gr:Row[]=[{rowNumber:1,cells:[...ULC_EXERCISE_CATALOG_GROUP_HEADERS]}];
  const pa:Row[]=[{rowNumber:1,cells:[...ULC_EXERCISE_CATALOG_PARAMETER_HEADERS]}];
  const ext:Row[]=[{rowNumber:1,cells:[...ULC_EXERCISE_CATALOG_EXTENSION_HEADERS]}];
  // Pass one: collect every populated source row before resolving names.
  const similarStart=BASICS.length+counts.material+counts.group+counts.video;
  const sources=rows.slice(1).flatMap(row=>{
    const cells=row.cells.slice(0,width).map(s=>(s??"").trim());
    if(!cells.some(Boolean))return [];
    const name=cell(cells,0);
    if(!name)fail("Übungsname fehlt in Zeile "+row.rowNumber+".");
    return [{
      recordKey:"excel-zeile-"+row.rowNumber,rowNumber:row.rowNumber,name,
      similarNames:cells.slice(similarStart,similarStart+counts.similar).filter(Boolean),
    }];
  });
  const similarities=planUlcImportSimilarities(sources,catalog.items);
  // Inactive choices remain valid only on the SAME stored exercise row.
  // The spreadsheet dropdowns remain active-only; old exports can roundtrip.
  for(const row of rows.slice(1)){
    const cs=row.cells.slice(0,width).map(s=>(s??"").trim());
    if(!cs.some(Boolean))continue; // ignore hidden source lists
    const name=cell(cs,0);
    if(!name)fail("Übungsname fehlt in Zeile "+row.rowNumber+".");
    const planned=similarities.get("excel-zeile-"+row.rowNumber);
    if(!planned)throw Error("Ähnlichkeitsplanung fehlt für Zeile "+row.rowNumber+".");
    const source=planned.source;
    const stored=source?.kind==="existing"?catalog.items.find(item=>item.id===source.id):undefined;
    const retained=(kind:UlcExerciseOption["kind"],predicate:(o:UlcExerciseOption)=>boolean)=>
      options(catalog).filter(o=>o.kind===kind&&(o.isActive||(stored&&predicate(o))));
    const cats=retained("category",o=>stored?.categoryKey===o.key);
    const subs=retained("subcategory",o=>stored?.categoryKey===o.parentKey&&stored?.subcategory===o.label);
    const mats=retained("material",o=>stored?.equipment.includes(o.label)===true);
    const pars=retained("parameter",o=>stored?.parameters.some(p=>p.key===o.key)===true);
    const category=byLabel(cats,cell(cs,1),"Kategorie");
    const sub=cell(cs,2);
    if(sub){
      const o=byLabel(subs.filter(candidate=>candidate.parentKey===category.key),sub,"Unterkategorie");
      if(o.parentKey!==category.key)
        fail("Unterkategorie '"+sub+"' gehört nicht zur Kategorie '"+category.label+"' (Zeile "+row.rowNumber+").");
    }
    const difficulty=cell(cs,3) ?
      byLabel(ULC_EXERCISE_DIFFICULTIES,cell(cs,3),"Schwierigkeit").key:"";
    let at=BASICS.length;
    const gather=(count:number):string[]=>{
      const values=[] as string[];
      for(let n=0;n<count;n++){const v=cell(cs,at++);if(v)values.push(v);}
      return values;
    };
    const equipment=gather(counts.material);
    for(const material of equipment)byLabel(mats,material,"Material");
    const groups=gather(counts.group);
    const videos=gather(counts.video);
    gather(counts.similar); // Already resolved by the complete file-local plan.
    const paramRows:Row[]=[];
    const key="excel-zeile-"+row.rowNumber;
    for(let n=0;n<counts.parameter;n++){
      const values=Array.from({length:FIELDS.length},(_,j)=>cell(cs,at+j));
      at+=FIELDS.length;
      const [label="",freeLabel="",freeUnit="",type="",def="",min="",max="",step="",req="",sort=""]=values;
      if(!label){
        if(values.some(Boolean))fail("Planungsparameter ohne Bezeichnung in Zeile "+row.rowNumber+" (Slot "+(n+1)+").");
        continue;
      }
      const parameter=byLabel(pars,label,"Planungsparameter");
      if(type&&type!=="Zahl"&&type!=="Text")fail("Ungültiger Eingabetyp für "+label+" in Zeile "+row.rowNumber);
      // Personal label, unit and type belong to the exercise, not only to the
      // central vocabulary. Preserve even deliberate empty units on import.
      paramRows.push({rowNumber:row.rowNumber,cells:[
        key,"",name,parameter.key,freeLabel||parameter.label,freeUnit,
        type==="Zahl"?"number":type==="Text"?"text":parameter.inputType??"number",
        def,min,max,step,req||"nein",sort||String((n+1)*10),
      ]});
    }
    ex.push({rowNumber:row.rowNumber,cells:[
      key,"",name,category.key,category.label,sub,
      cell(cs,4),cell(cs,5),cell(cs,6),cell(cs,7),
      equipment.join("; "),videos[0]??"",cell(cs,8)||"ja",
    ]});
    for(const group of groups){
      // A full group name may equal ANOTHER group's short name.
      // Resolve against authorized full names here, never expose ID in XLSX.
      const resolved=byName(catalog.trainingGroups,group,"Trainingsgruppe");
      gr.push({rowNumber:row.rowNumber,cells:[key,"",name,resolved.id,resolved.name]});
    }
    for(const p of paramRows)pa.push(p);
    const ids=planned.targets.flatMap(ref=>ref.kind==="existing"?[ref.id]:[]);
    ext.push({rowNumber:row.rowNumber,cells:[
      key,difficulty,videos.slice(1).join("; "),ids.join("; "),
    ]});
  }
  const m=new Map<string,readonly Row[]>();
  m.set("Übungen",ex);
  m.set("Gruppen",gr);
  m.set("Parameter",pa);
  m.set("Erweiterungen",ext);
  m.set("Listen",[{rowNumber:1,cells:["Typ","Key / ID","Bezeichnung","Zusatz"]}]);
  m.set("Hinweise",[
    {rowNumber:1,cells:["Hinweis","Wert"]},
    {rowNumber:2,cells:["AppBasis-Vertrag",ULC_EXERCISE_CATALOG_EXCHANGE_VERSION]},
  ]);
  return {workbook:m,similarities};
}

export function prepareUlcSingleSheetWorkbookIfPresent(
  workbook:ReadonlyMap<string,readonly Row[]>,
  catalog:UlcExerciseCatalogOverview,
):UlcSingleSheetImportPreparation{
  if(workbook.size!==1||!workbook.has("Übungen"))return {workbook}; // v1-v3 unchanged
  return convertRows(workbook.get("Übungen")!,catalog);
}

/** Compatibility with historical converter-only callers. Never silently drop
 * unresolved references from a file when the caller cannot carry the plan. */
export function convertUlcSingleSheetWorkbookIfPresent(
  workbook:ReadonlyMap<string,readonly Row[]>,
  catalog:UlcExerciseCatalogOverview,
):ReadonlyMap<string,readonly Row[]>{
  const prepared=prepareUlcSingleSheetWorkbookIfPresent(workbook,catalog);
  for(const plan of prepared.similarities?.values()??[]){
    const error=plan.issues.find(issue=>issue.level==="error");
    if(error)fail("Zeile "+error.row+": "+error.message);
    if(plan.targets.some(target=>target.kind==="new"))
      fail("Neue Ähnlichkeitsverweise benötigen den zweiphasigen Import.");
  }
  return prepared.workbook;
}
