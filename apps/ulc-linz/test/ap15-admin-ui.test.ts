import {describe,it,expect} from "vitest";
import {ULC_AP15_ADMIN_SCRIPT} from "../worker/ap15-admin-ui";

class ElementStub {
  readonly children: ElementStub[]=[];
  readonly listeners=new Map<string,()=>void>();
  textContent="";value="";hidden=true;disabled=false;
  constructor(readonly tag:string){}
  append(...children:ElementStub[]){this.children.push(...children);}
  replaceChildren(){this.children.length=0;}
  addEventListener(event:string,callback:()=>void){this.listeners.set(event,callback);}
  querySelectorAll(tag:string):ElementStub[]{
    return this.children.flatMap(child=>[
      ...(child.tag===tag?[child]:[]),...child.querySelectorAll(tag),
    ]);
  }
  querySelector(tag:string){return this.querySelectorAll(tag)[0];}
  click(){if(!this.disabled)this.listeners.get("click")?.();}
}
function fixture(){
  const nodes=new Map(["ap15-dashboard","ap15-pending","ap15-recent","ap15-status","ap15-count"].map(id=>[id,new ElementStub("div")]));
  const host=nodes.get("ap15-dashboard")!,pending=nodes.get("ap15-pending")!;
  host.append(pending,nodes.get("ap15-recent")!);
  const listeners=new Map<string,()=>void>(),writes:Array<Record<string,unknown>>=[];
  const document={
    getElementById:(id:string)=>nodes.get(id),
    createElement:(tag:string)=>new ElementStub(tag),
    addEventListener:(event:string,callback:()=>void)=>listeners.set(event,callback),
  };
  const proposal=(kind:string,id:string,createdRevision:number)=>({kind,id,createdRevision,createdAt:"2026-12-21T08:00:00Z",createdBy:"Trainer"});
  const option=(kind:string,key:string,label:string,revision:number)=>({kind,key,label,revision,isActive:true});
  const snapshot={
    pending:[proposal("category","first",2),proposal("material","second",7)],
    options:[option("category","first","Sprint",3),option("category","category-target","Lauf",4),
      option("material","second","Hürden",8),option("material","material-target","Stange",9)],
    videoCatalog:{revision:1,disciplines:[],schemas:[],distanceSchemas:[]},recentPeople:[],
  };
  const requestJson=async(path:string,options?:{method:string;body:string})=>{
    if(path==="/api/admin/ap15")return snapshot;
    if(path!=="/api/admin/ap15/review"||options?.method!=="POST")throw Error("unexpected request");
    writes.push(JSON.parse(options.body));
    return {};
  };
  new Function("document","window","requestJson",ULC_AP15_ADMIN_SCRIPT)(document,{confirm:()=>true},requestJson);
  return {pending,writes,open:()=>listeners.get("ulc-ap15-home-open")?.()};
}

describe("AP15 dashboard review actions are row-scoped",()=>{
  for(const [index,kind,id,createdRevision,expectedRevision,targetId,targetRevision] of [
    [0,"category","first",2,3,"category-target",4],
    [1,"material","second",7,8,"material-target",9],
  ] as const){
    for(const [label,action] of [
      ["Bestätigen","confirm"],["Ablehnen","reject"],["Umbenennen","rename"],["Zusammenführen","merge"],
    ] as const)it("sends only row "+index+" for "+action,async()=>{
      const f=fixture();f.open();
      await Promise.resolve();
      expect(f.pending.children).toHaveLength(2);
      const row=f.pending.children[index]!;
      const extra:Record<string,unknown>={};
      if(action==="rename"){
        const name="Neu "+index;
        row.querySelector("input")!.value=name;extra.name=name;
      }
      if(action==="merge"){
        row.querySelector("select")!.value=targetId;extra.target={id:targetId,revision:targetRevision};
      }
      const button=row.querySelectorAll("button").find(b=>b.textContent===label);
      expect(button!==undefined).toBe(true);
      button!.click();
      expect(f.writes).toEqual([{kind,id,createdRevision,expectedRevision,action,...extra}]);
    });
  }
});
