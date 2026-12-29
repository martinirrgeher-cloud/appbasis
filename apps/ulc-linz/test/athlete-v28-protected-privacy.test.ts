import {describe,expect,it,vi} from "vitest";
import {assertV28ProtectedPrivacyReady,purgeExpiredV28DelegationMetadata,inspectV28ProtectedErasure,runV28RetentionWithOutcome,type V28MetadataRetentionOutcome} from "../worker/athlete-v28-protected-privacy";
import type {AthleteAccessSql} from "../worker/athlete-videolab-access";
import type {PermissionPostgresClient} from "@appbasis/permissions";
import type {UlcLinzCurrentIdentity} from "../worker/authorization";
import {ulcV28CatalogShapeSql} from "../worker/v28-schema-contract";

vi.mock("../worker/v28-schema-contract",async importOriginal=>({...await importOriginal<typeof import("../worker/v28-schema-contract")>(),ulcV28FingerprintPinned:()=>false,ulcV28CatalogShapeSql:()=>"FALSE"}));

describe("V28 protected privacy source quarantine",()=>{
  it("refuses an unreviewed catalog before any DB access or mutation",async()=>{
    const unsafe=vi.fn(async()=>[{ready:true}]);
    const tx={unsafe} as PermissionPostgresClient;
    await expect(assertV28ProtectedPrivacyReady(tx,"ulc_linz_application")).rejects.toThrow("SCHEMA_UNREVIEWED");
    const sql={unsafe,begin:async <T>(run:(tx:PermissionPostgresClient)=>Promise<T>)=>run(tx)} as AthleteAccessSql;
    await expect(purgeExpiredV28DelegationMetadata(sql,"ulc_linz_application",{} as UlcLinzCurrentIdentity,{confirmation:"PURGE-ULC-V28-ORG-METADATA",organizationId:"synthetic"},new Date("2026-12-26T00:00:00Z"))).rejects.toThrow("SCHEMA_UNREVIEWED");
    await expect(inspectV28ProtectedErasure(sql,"ulc_linz_application",{} as UlcLinzCurrentIdentity,{confirmation:"INSPECT-ULC-V28-ERASURE-RESIDUAL",organizationId:"synthetic",subjectId:"synthetic",completedAt:"2026-12-26T00:00:00.000Z"})).rejects.toThrow("SCHEMA_UNREVIEWED");
    expect(unsafe).not.toHaveBeenCalled();
    expect(ulcV28CatalogShapeSql()).toBe("FALSE");
  });
});

describe("V28 protected retention count-only outcome",()=>{
  it("reports the independently committed count on success, including zero",async()=>{
    for(const count of [0,3]){
      const outcomes:V28MetadataRetentionOutcome[]=[];
      const general=vi.fn(async()=>({purgedLifecycleAuditEvents:7}));
      const result=await runV28RetentionWithOutcome(async()=>count,general,v=>outcomes.push(v));
      expect(outcomes).toEqual([{status:"unknown"},{status:"committed",count}]);
      expect(result).toEqual({purgedLifecycleAuditEvents:7,v28MetadataRetention:{status:"committed",count}});
    }
  });
  it("preserves the commit count on subsequent failure and does not run general retention after failed purge",async()=>{
    const outcomes:V28MetadataRetentionOutcome[]=[];
    const general=vi.fn(async()=>{throw Error("synthetic general failure");});
    await expect(runV28RetentionWithOutcome(async()=>4,general,v=>outcomes.push(v))).rejects.toThrow("synthetic general failure");
    expect(outcomes).toEqual([{status:"unknown"},{status:"committed",count:4}]);
    general.mockClear();outcomes.length=0;
    await expect(runV28RetentionWithOutcome(async()=>{throw Error("synthetic commit acknowledgement lost");},general,v=>outcomes.push(v))).rejects.toThrow("acknowledgement lost");
    expect(outcomes).toEqual([{status:"unknown"}]);expect(general).not.toHaveBeenCalled();
  });
});
