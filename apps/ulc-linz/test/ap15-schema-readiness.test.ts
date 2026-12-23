import {describe,it,expect} from "vitest";
import {isUlcCurrentSchemaAccepted,isUlcT54SchemaAccepted} from "../worker/videolab-schema-readiness";
describe("V25/V26 Worker bridge",()=>{
  it("preserves the current 76-table contract and rejects arbitrary extra tables",()=>{
    expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,true,null)).toBe(true);
    expect(isUlcCurrentSchemaAccepted(78,true,true,true,true,true,null)).toBe(false);
    expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,true,false)).toBe(false);
    expect(isUlcCurrentSchemaAccepted(77,true,true,true,true,true,true)).toBe(false);
  });
  it("requires both AP15 tables and every existing production schema proof",()=>{
    expect(isUlcT54SchemaAccepted("production",78,true,true,true,true,true,true)).toBe(true);
    expect(isUlcCurrentSchemaAccepted(78,true,true,true,true,true,true)).toBe(true);
    expect(isUlcT54SchemaAccepted("preview",78,true,true,true,true,true,true)).toBe(false);
    expect(isUlcT54SchemaAccepted("production",78,false,true,true,true,true,true)).toBe(false);
    expect(isUlcT54SchemaAccepted("production",78,true,true,true,true,false,true)).toBe(false);
    expect(isUlcT54SchemaAccepted("production",78,true,true,true,true,true,false)).toBe(false);
  });
});


it("V27 needs exact shape and runtime ACL proof, not another allowed table count",()=>{
  for(const tables of [76,77,78,79,80,81,82]){
    for(const v27 of [null,false,true]){
      const expected=(tables===78&&v27===null)||(tables===81&&v27===true);
      expect(isUlcCurrentSchemaAccepted(tables,true,true,true,true,true,true,v27)).toBe(expected);
      expect(isUlcT54SchemaAccepted("production",tables,true,true,true,true,true,true,v27)).toBe(expected);
      expect(isUlcT54SchemaAccepted("preview",tables,true,true,true,true,true,true,v27)).toBe(false);
    }
  }
  for(const flags of [[false,true,true,true,true,true],[true,false,true,true,true,true],[true,true,false,true,true,true],[true,true,true,false,true,true],[true,true,true,true,false,true],[true,true,true,true,true,false]]){
    const [option,video,selection,stats,profile,ap15]=flags;
    expect(isUlcCurrentSchemaAccepted(81,option,video,selection,stats,profile,ap15,true)).toBe(false);
  }
  expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,true,null,false)).toBe(false);
});
