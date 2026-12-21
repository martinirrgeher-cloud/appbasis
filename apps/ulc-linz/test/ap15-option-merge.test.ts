import {describe,it,expect} from "vitest";
import {assertAp15OptionMergeCompatible,mergeAp15CurrentOptionReferences} from "../worker/ap15-option-merge";
import type {UlcExerciseOption} from "../worker/exercise-catalog-options";
import type {Ap15Transaction} from "../worker/ap15-review-postgres";
const item=(kind:UlcExerciseOption["kind"],key:string,extra:Partial<UlcExerciseOption>={}):UlcExerciseOption=>({
  kind,key,label:key,parentKey:null,inputType:null,unit:"",sortOrder:10,revision:1,isActive:true,...extra,
});
function db(blockAt=0,sqlstate?:string) {
  const calls:{sql:string;params:unknown[]|undefined}[]=[];
  let checks=0;
  const tx:Ap15Transaction={unsafe:async(sql,params)=>{
    calls.push({sql,params});
    if(sql.startsWith("SELECT"))return [{blocked:++checks===blockAt}];
    if(sqlstate)throw Object.assign(new Error("constraint"),{code:sqlstate});
    return [];
  }};
  return {tx,calls};
}
async function errorCode(run:()=>Promise<unknown>):Promise<string>{
  try{await run();return "NO_ERROR";}catch(e){return (e as Error).message;}
}
describe("AP15 option merging",()=>{
  it("rejects cross-kind, self, inactive, parent and unit/type mismatches",()=>{
    for(const [a,b] of [
      [item("category","a"),item("material","b")],
      [item("category","a"),item("category","a")],
      [item("category","a"),item("category","b",{isActive:false})],
      [item("subcategory","a",{parentKey:"a"}),item("subcategory","b",{parentKey:"b"})],
      [item("parameter","a",{unit:"m",inputType:"number"}),item("parameter","b",{unit:"s",inputType:"number"})],
      [item("parameter","a",{inputType:"text"}),item("parameter","b",{inputType:"number"})],
    ] as const)expect(()=>assertAp15OptionMergeCompatible(a,b)).toThrow();
  });
  it("checks both current catalog tables before changing category references",async()=>{
    const d=db(2);
    expect(await errorCode(()=>mergeAp15CurrentOptionReferences(d.tx,"club",item("category","a"),item("category","b")))).toBe("AP15_TARGET_SUBCATEGORY_MISSING");
    expect(d.calls.length).toBe(2);
    expect(d.calls.every(c=>c.sql.startsWith("SELECT"))).toBe(true);
    const ok=db();
    await mergeAp15CurrentOptionReferences(ok.tx,"club",item("category","a"),item("category","b"));
    expect(ok.calls.length).toBe(4);
    expect(ok.calls.every(c=>c.params?.[0]==="club")).toBe(true);
    expect(ok.calls.some(c=>c.sql.includes("training_block_revision"))).toBe(false);
  });
  it("merges only same-parent subcategories, only two current reference tables",async()=>{
    const d=db(),a=item("subcategory","a",{parentKey:"parent"}),b=item("subcategory","b",{parentKey:"parent"});
    await mergeAp15CurrentOptionReferences(d.tx,"club",a,b);
    expect(d.calls.length).toBe(2);
    expect(d.calls.every(c=>c.sql.includes("category_key=$2")&&c.params?.[1]==="parent")).toBe(true);
  });
  it("coalesces target material in original array order without touching other organizations",async()=>{
    const d=db();
    await mergeAp15CurrentOptionReferences(d.tx,"club",item("material","a"),item("material","b"));
    expect(d.calls.length).toBe(2);
    expect(d.calls.every(c=>c.sql.includes("WITH ORDINALITY")&&c.sql.includes("ORDER BY mapped.pos")&&c.sql.includes("organization_id=$1"))).toBe(true);
  });
  it("rejects any parameter collision before writes, retains per-item unit and all values",async()=>{
    const a=item("parameter","a",{inputType:"number",unit:"m"}),b=item("parameter","b",{inputType:"number",unit:"m"});
    const bad=db(2);
    expect(await errorCode(()=>mergeAp15CurrentOptionReferences(bad.tx,"club",a,b))).toBe("AP15_PARAMETER_REFERENCE_CONFLICT");
    expect(bad.calls.length).toBe(2);
    const ok=db();await mergeAp15CurrentOptionReferences(ok.tx,"club",a,b);
    expect(ok.calls.length).toBe(4);
    expect(ok.calls.slice(2).every(c=>!c.sql.includes("unit=")&&!c.sql.includes("default_value=")&&c.sql.includes("parameter_key=$3"))).toBe(true);
  });
  it("translates legacy constraint failure to abort enclosing transaction",async()=>{
    const d=db(0,"23514");
    expect(await errorCode(()=>mergeAp15CurrentOptionReferences(d.tx,"club",item("category","a"),item("category","b")))).toBe("AP15_OPTION_REFERENCE_CONFLICT");
  });
});
