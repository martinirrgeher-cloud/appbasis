import {describe,expect,it,vi} from "vitest";
import {createV28ProtectedPrivacyOperations} from "../worker/athlete-v28-protected-operator";

const {connect,legacy}=vi.hoisted(()=>({connect:vi.fn(),legacy:vi.fn()}));
vi.mock("@appbasis/database",()=>({createPostgresDatabase:connect}));
vi.mock("../worker/protected-lifecycle-operations",()=>({createUlcLinzProtectedLifecycleOperations:legacy}));

describe("V28 protected control-plane boundary",()=>{
  it("denies before either protected connection or legacy verifier opens",async()=>{
    await expect(createV28ProtectedPrivacyOperations({connectionString:"invalid-no-connection",runtimeRole:"ulc_linz_application",baseURL:"invalid",secret:"invalid",administrativeSessionToken:"invalid"})).rejects.toThrow("SCHEMA_UNREVIEWED");
    expect(connect).not.toHaveBeenCalled();expect(legacy).not.toHaveBeenCalled();
  });
});
