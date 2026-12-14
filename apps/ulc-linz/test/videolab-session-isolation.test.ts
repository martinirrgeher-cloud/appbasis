import { describe, expect, it, vi } from "vitest";
import { ULC_VIDEOLAB_SCRIPT } from "../worker/videolab-ui";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";

class NodeStub {
  value="";
  textContent="";
  disabled=false;
  hidden=false;
  children:NodeStub[]=[];
  listeners=new Map<string,()=>unknown>();
  addEventListener(name:string,fn:()=>unknown){this.listeners.set(name,fn);}
  replaceChildren(...children:NodeStub[]){this.children=children;}
  append(...children:NodeStub[]){this.children.push(...children);}
  setAttribute(){}
  async fire(name:string){await this.listeners.get(name)?.call(this);}
}
function deferred<T>(){
  let resolve!: (value:T)=>void;
  const promise=new Promise<T>(r=>{resolve=r;});
  return {promise,resolve};
}
function setup(){
  const nodes=new Map<string,NodeStub>();
  const get=(id:string)=>{if(!nodes.has(id))nodes.set(id,new NodeStub());return nodes.get(id)!;};
  const doc=new NodeStub();
  Object.assign(doc,{
    getElementById:get,
    querySelector:()=>get("section"),
    querySelectorAll:()=>[],
    createElement:()=>new NodeStub(),
  });
  const a=deferred<unknown>(),b=deferred<unknown>();
  const request=vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  new Function("document","requestJson",ULC_VIDEOLAB_SCRIPT)(doc,request);
  return {doc,get,a,b,request};
}
describe("VL security recovery: session-isolated statistics",()=>{
  it("discards a previous user's deferred response and clears the athlete filter",async()=>{
    const {doc,get,a,b,request}=setup();
    const pending=get("vl-stats-load").fire("click");
    await doc.fire("ulc-videolab-session-reset");
    const fresh=get("vl-stats-load").fire("click");
    a.resolve({results:[{athleteId:"old",firstName:"Previous",lastName:"User",disciplineId:"d",discipline:"60 m"}]});
    await pending;
    expect(get("vl-stats-athlete").children.map(x=>x.textContent)).toEqual(["Alle Athleten"]);
    expect(get("vl-stats-results").children).toHaveLength(0);
    b.resolve({results:[]});
    await fresh;
    expect(request).toHaveBeenCalledTimes(2);
    expect(get("vl-stats-status").textContent).toBe("0 Messung(en)");
  });
  it("discards a result from a superseded date-range request",async()=>{
    const {get,a,b}=setup();
    const pending=get("vl-stats-load").fire("click");
    await get("vl-stats-from").fire("change");
    const fresh=get("vl-stats-load").fire("click");
    b.resolve({results:[]});await fresh;
    a.resolve({results:[{athleteId:"old",firstName:"Previous",lastName:"Range",disciplineId:"d",discipline:"60 m"}]});
    await pending;
    expect(get("vl-stats-status").textContent).toBe("0 Messung(en)");
    expect(get("vl-stats-athlete").children.map(x=>x.textContent)).toEqual(["Alle Athleten"]);
  });
  it("shows a single athlete, compact original recording date and two lines per split, with correct disclosure arrows",async()=>{
    const {get,a}=setup();
    const pending=get("vl-stats-load").fire("click");
    a.resolve({canEdit:false,results:[{id:"r1",athleteId:"a",firstName:"Test",lastName:"Athlet",disciplineId:"d",discipline:"60 m",schemaId:"s",schemaName:"Sprint",recordedAt:"2026-12-14T16:00:00.000Z",durationMs:500,marks:[{label:"Start",segmentMs:0,cumulativeMs:0},{label:"Ziel",segmentMs:500,cumulativeMs:500}]}]});
    await pending;
    const table=get("vl-stats-results").children[0]!.children[1]!.children[0]!;
    expect(table.children[0]!.children[0]!.children.map(x=>x.textContent)).toContain("Athlet");
    const row=table.children[1]!.children[0]!,details=table.children[1]!.children[1]!;
    expect(row.children[1]!.children).toHaveLength(2);
    expect(row.children[2]!.textContent).toBe("Test Athlet");
    expect(row.children[3]!.children.map(x=>x.textContent)).toEqual(["0,50 s","0,50 s"]);
    const arrow=row.children[0]!.children[0]!;
    expect(arrow.textContent).toBe("›");expect(details.hidden).toBe(true);
    await arrow.fire("click");expect(arrow.textContent).toBe("⌄");expect(details.hidden).toBe(false);
    await arrow.fire("click");expect(arrow.textContent).toBe("›");expect(details.hidden).toBe(true);
  });
  it("opens the statistics section through canonical navigation and refreshes on every visit",async()=>{
    const {doc,a,b,request}=setup();
    expect(ULC_LINZ_APP_SCRIPT).toContain('(section === "video-statistics" && videoLabStatisticsReady)');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (target === "video-statistics") document.dispatchEvent(new Event("ulc-videolab-statistics-open"));');
    const first=doc.fire("ulc-videolab-statistics-open");a.resolve({results:[]});await first;
    const second=doc.fire("ulc-videolab-statistics-open");b.resolve({results:[]});await second;
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("uses the canonical authentication view transition rather than only a logout-button click",()=>{
    expect(ULC_LINZ_APP_SCRIPT).toContain('function showView(view) {');
    expect(ULC_LINZ_APP_SCRIPT).toContain('document.dispatchEvent?.(new Event("ulc-videolab-session-reset"));');
    expect(ULC_VIDEOLAB_SCRIPT).toContain("document.addEventListener('ulc-videolab-session-reset'");
  });
});
