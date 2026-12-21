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
