import { describe,it,expect } from "vitest";
import { parseVideoLabAccessConfig } from "../worker/athlete-videolab-access";
const config={revision:0,connection:{kind:"groups",groupIds:["b","a"]},statistics:{level:"edit",scope:{kind:"own"}}};
describe("VideoLab access configuration",()=>{
  it("canonicalizes assigned groups and rejects impossible levels",()=>{
    expect(parseVideoLabAccessConfig(config)).toEqual({...config,connection:{kind:"groups",groupIds:["a","b"]}});
    for(const invalid of [{...config,revision:-1},{...config,revision:"0"},{...config,statistics:{level:"none",scope:{kind:"own"}}},{...config,statistics:{level:"edit",scope:null}},{...config,connection:{kind:"groups",groupIds:[]}},{...config,connection:{kind:"shared"}},{...config,organizationId:"foreign"}])expect(()=>parseVideoLabAccessConfig(invalid)).toThrow();
  });
});
