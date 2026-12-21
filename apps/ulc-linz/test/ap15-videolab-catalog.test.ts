import { describe, expect, it } from "vitest";
import { decideAp15VideoItem, proposeAp15VideoItem } from "../worker/ap15-videolab-catalog";
import type { VideoLabCatalog } from "../worker/videolab-postgres";
const fixture = (): VideoLabCatalog => ({
  revision: 3,
  disciplines: [
    { id:"d1",name:"Sprint A",active:true },
    { id:"d2",name:"Sprint B",active:true },
    { id:"d3",name:"Inaktiv",active:false },
  ],
  schemas: [
    { id:"s1",name:"Schema A",active:true,disciplineIds:["d1","d2"],labels:["10 m","20 m"] },
    { id:"s2",name:"Schema B",active:true,disciplineIds:["d2","d1"],labels:["10 m","20 m"] },
    { id:"s3",name:"Schema C",active:true,disciplineIds:["d2","d1"],labels:["20 m","10 m"] },
  ],
  distanceSchemas: [
    { id:"dist1",name:"Distanz 1",active:true,disciplineIds:["d1"] },
    { id:"dist2",name:"Distanz 2",active:true,disciplineIds:["d2"] },
  ],
});
describe("AP15 VideoLab create-only proposals",()=>{
  it("appends an active item without changing the prior snapshot",()=>{
    const current=fixture(), before=JSON.stringify(current);
    const result=proposeAp15VideoItem(current,{kind:"discipline",name:"60 m"},"new");
    expect(result.draft.disciplines.at(-1)).toEqual({id:"new",name:"60 m",active:true});
    expect(JSON.stringify(current)).toBe(before);
  });
  it("creates interval and distance associations only against active disciplines",()=>{
    expect(proposeAp15VideoItem(fixture(),{kind:"interval",name:"Neu",disciplineIds:["d1"],labels:["5 m"]},"new").draft.schemas).toHaveLength(4);
    expect(proposeAp15VideoItem(fixture(),{kind:"distance",name:"Neu",disciplineIds:["d2"]},"new").draft.distanceSchemas).toHaveLength(3);
    expect(()=>proposeAp15VideoItem(fixture(),{kind:"distance",name:"Neu",disciplineIds:["d3"]},"new")).toThrow("INVALID_AP15_DISCIPLINES");
  });
  it("rejects caller-supplied IDs, whole catalog, actions, duplicate names or duplicate IDs",()=>{
    for(const input of [{kind:"discipline",name:"Neu",id:"x"},{kind:"discipline",name:"Neu",active:false},{kind:"discipline",name:"Neu",action:"rename"},{kind:"discipline",name:"sprint a"},{kind:"discipline",name:"Neu",disciplines:[]}])
      expect(()=>proposeAp15VideoItem(fixture(), input, "new")).toThrow();
    expect(()=>proposeAp15VideoItem(fixture(),{kind:"discipline",name:"Neu"},"d1")).toThrow();
  });
});
describe("AP15 VideoLab administrator decisions",()=>{
  it("confirm does not change current catalog, rename and reject preserve IDs",()=>{
    const current=fixture();
    expect(decideAp15VideoItem(current,{action:"confirm",kind:"discipline",id:"d1"}).changed).toBe(false);
    expect(decideAp15VideoItem(current,{action:"rename",kind:"discipline",id:"d1",name:"60 m"}).draft.disciplines[0]).toEqual({id:"d1",name:"60 m",active:true});
    expect(decideAp15VideoItem(current,{action:"reject",kind:"discipline",id:"d1"}).draft.disciplines[0]!.active).toBe(false);
    expect(current.disciplines[0]!.active).toBe(true);
  });
  it("merges discipline references in current active schemas only; preserves source IDs and prior revision",()=>{
    const current=fixture(), before=JSON.stringify(current);
    const result=decideAp15VideoItem(current,{action:"merge",kind:"discipline",id:"d1",targetId:"d2"});
    expect(result.draft.disciplines[0]).toEqual({id:"d1",name:"Sprint A",active:false});
    expect(result.draft.schemas[0]!.disciplineIds).toEqual(["d2"]);
    expect(result.draft.distanceSchemas?.[0]?.disciplineIds).toEqual(["d2"]);
    expect(JSON.stringify(current)).toBe(before);
  });
  it("only compatible schemas can be merged",()=>{
    expect(decideAp15VideoItem(fixture(),{action:"merge",kind:"interval",id:"s1",targetId:"s2"}).draft.schemas[0]!.active).toBe(false);
    expect(()=>decideAp15VideoItem(fixture(),{action:"merge",kind:"interval",id:"s1",targetId:"s3"})).toThrow("AP15_INCOMPATIBLE_SCHEMA");
    expect(()=>decideAp15VideoItem(fixture(),{action:"merge",kind:"distance",id:"dist1",targetId:"dist2"})).toThrow("AP15_INCOMPATIBLE_SCHEMA");
    for(const targetId of ["d1","d3","missing"])
      expect(()=>decideAp15VideoItem(fixture(),{action:"merge",kind:"discipline",id:"d1",targetId})).toThrow("AP15_INVALID_MERGE_TARGET");
  });
});
