import {describe,expect,it,vi} from "vitest";
import {createV28ProtectedPrivacyOperations,exportV28CombinedAccount} from "../worker/athlete-v28-protected-operator";

const {connect,legacy,seal,ready,v27,v28}=vi.hoisted(()=>({connect:vi.fn(),legacy:vi.fn(),seal:{pinned:false},ready:vi.fn(),v27:vi.fn(),v28:vi.fn()}));
vi.mock("../worker/v28-schema-contract",async importOriginal=>({...await importOriginal<typeof import("../worker/v28-schema-contract")>(),ulcV28FingerprintPinned:()=>seal.pinned}));
vi.mock("../worker/athlete-v27-export",()=>({exportV27Account:v27}));
vi.mock("../worker/athlete-v28-protected-privacy",()=>({assertV28ProtectedPrivacyReady:ready,exportV28DelegationAccount:v28,purgeExpiredV28DelegationMetadata:vi.fn(),inspectV28ProtectedErasure:vi.fn()}));
vi.mock("@appbasis/database",()=>({createPostgresDatabase:connect}));
vi.mock("../worker/protected-lifecycle-operations",()=>({createUlcLinzProtectedLifecycleOperations:legacy}));

describe("V28 protected control-plane boundary",()=>{
  it("denies before either protected connection or legacy verifier opens",async()=>{
    await expect(createV28ProtectedPrivacyOperations({connectionString:"invalid-no-connection",runtimeRole:"ulc_linz_application",baseURL:"invalid",secret:"invalid",administrativeSessionToken:"invalid"})).rejects.toThrow("SCHEMA_UNREVIEWED");
    expect(connect).not.toHaveBeenCalled();expect(legacy).not.toHaveBeenCalled();
  });
});

// The synthetic missing-seal case above deliberately overrides the source pin. The dependency seam below
// verifies transaction composition, not the database/session or actual rights.

it("joins both mandatory export projections in one transaction, returns neither on failure",async()=>{
  const request={confirmation:"EXPORT-ULC-V28-COMBINED-ACCOUNT",organizationId:"synthetic-org",identityId:"synthetic-target"};
  const current={} as Parameters<typeof exportV28CombinedAccount>[2];
  const tx={unsafe:vi.fn(async()=>[])};
  let committed=0,rolledBack=0;
  const sql={begin:async <T>(run:(t:typeof tx)=>Promise<T>)=>{try{const result=await run(tx);committed++;return result;}catch(e){rolledBack++;throw e;}}} as unknown as Parameters<typeof exportV28CombinedAccount>[0];
  const projection=(at:()=>Date)=>({organizationId:request.organizationId,identityId:request.identityId,generatedAt:at().toISOString()});
  v27.mockImplementation(async(joined,_identities,_current,_req,at)=>{await joined.begin(async(inner:unknown)=>expect(inner).toBe(tx));return projection(at);});
  v28.mockImplementation(async(joined,_role,_current,_req,at)=>{await joined.begin(async(inner:unknown)=>expect(inner).toBe(tx));return projection(at);});
  seal.pinned=true;
  try{
    const result=await exportV28CombinedAccount(sql,"ulc_linz_application",current,request);
    expect(result.fullPrivacyExportVerified).toBe(false);expect(result.v27.generatedAt).toBe(result.v28.generatedAt);
    expect(committed).toBe(1);expect(tx.unsafe).toHaveBeenCalledWith("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");expect(ready).toHaveBeenCalledWith(tx,"ulc_linz_application");
    v28.mockRejectedValueOnce(Error("synthetic V28 audit failure"));
    await expect(exportV28CombinedAccount(sql,"ulc_linz_application",current,request)).rejects.toThrow("audit failure");
    expect(committed).toBe(1);expect(rolledBack).toBe(1);
  }finally{seal.pinned=false;}
});
