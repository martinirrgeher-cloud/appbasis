// One result-oriented admission matrix, executed by the existing Vitest and
// native Node runners. The caller supplies the real runtime under test.
import assert from "node:assert/strict";
import registry from "../../schema-compatibility.json" with { type: "json" };
import type * as Readiness from "../../worker/videolab-schema-readiness.ts";

type Runtime = Pick<typeof Readiness, "isUlcCurrentSchemaAccepted" | "isUlcT54SchemaAccepted">;
type Probe = Parameters<Runtime["isUlcCurrentSchemaAccepted"]>;

function assertAdmission(runtime: Runtime, probe: Probe, expected: boolean, label: string) {
  assert.equal(runtime.isUlcCurrentSchemaAccepted(...probe), expected, label + ": current");
  assert.equal(runtime.isUlcT54SchemaAccepted("production", ...probe), expected, label + ": production");
  assert.equal(runtime.isUlcT54SchemaAccepted("preview", ...probe), false, label + ": preview");
}

export function assertHistoricalAp15Admission(runtime: Runtime) {
  // Retain the exact pre-AP15 contract and its false/partial-state rejections.
  assertAdmission(runtime, [76,true,true,true,true,true,null], true, "V25 intact");
  assertAdmission(runtime, [78,true,true,true,true,true,null], false, "V25 extra relations");
  assertAdmission(runtime, [76,true,true,true,true,true,false], false, "V25 partial AP15");
  assertAdmission(runtime, [77,true,true,true,true,true,true], false, "partial AP15");
  assertAdmission(runtime, [76,true,true,true,true,true,null,false], false, "V25 unsafe V27 probe");
}

export function assertDeclaredInventoryAdmission(runtime: Runtime) {
  assertV28LegacyCompatibility(runtime);
  const profiles = registry.profiles;
  assert.ok(profiles.some(p=>p.version===26&&p.baseContract==="ap15"&&p.tableCount===78), "historical V26 profile");
  assert.ok(profiles.some(p=>p.version===27&&p.baseContract==="v27"&&p.tableCount===81), "historical V27 profile");
  const min = Math.min(76, ...profiles.map(p=>p.tableCount));
  const max = Math.max(82, ...profiles.map(p=>p.tableCount+1));
  const wrongDigest = "0".repeat(64);
  assert.ok(!profiles.some(p=>p.inventorySha256===wrongDigest), "foreign inventory fixture");
  const digests = [null, undefined, "", wrongDigest, ...profiles.map(p=>p.inventorySha256)];
  for(let count=min;count<=max;count++){
    for(const v27 of [null,false,true]){
      for(const digest of digests){
        const expected = profiles.some(p=>p.tableCount===count &&
          p.inventorySha256===digest && (p.baseContract==="v27"?true:null)===v27);
        assertAdmission(runtime, [count,true,true,true,true,true,true,v27,digest], expected,
          JSON.stringify({count,v27,digest}));
      }
    }
  }
}

export function assertAdmissionPrerequisites(runtime: Runtime) {
  for(const profile of registry.profiles){
    const base=profile.baseContract==="v27"?true:null;
    const {tableCount:count,inventorySha256:digest}=profile;
    const flags: unknown[] = [true,true,true,true,true,true];
    // Every existing structure and ACL proof remains independently mandatory.
    for(let i=0;i<flags.length;i++){
      for(const invalid of [false,null,undefined]){
        const bad=flags.slice(); bad[i]=invalid;
        const [option,video,selection,stats,role,ap15]=bad;
        assertAdmission(runtime, [count,option,video,selection,stats,role,ap15,base,digest],
          false, "profile "+profile.version+" missing/unsafe prerequisite "+i+" "+String(invalid));
      }
    }
  }
}

// The compatibility-only profile is outside the release registry and cannot
// satisfy the V28 feature seal. It must still match inventory and every base
// probe, including rejection of a partial overlay on the predecessor.
export function assertV28LegacyCompatibility(runtime: Runtime) {
  const digest="53ef35feab23f5419a9d44c22e4bee3932f1cfe46c4035280dbd350b2882527f";
  const v27=registry.profiles.find(p=>p.version===27)!;
  assertAdmission(runtime,[82,true,true,true,true,true,true,true,digest,true],true,"exact compatibility-only V28");
  for(const probe of [null,false,undefined])assertAdmission(runtime,[82,true,true,true,true,true,true,true,digest,probe],false,"missing V28 compatibility proof");
  assertAdmission(runtime,[82,true,true,true,true,true,true,true,v27.inventorySha256,true],false,"foreign V28 inventory");
  assertAdmission(runtime,[81,true,true,true,true,true,true,true,v27.inventorySha256,false],false,"partial V28 on V27");
  assertAdmission(runtime,[81,true,true,true,true,true,true,true,v27.inventorySha256,true],false,"wrong V28 count");
  for(let i=1;i<=7;i++){
    const bad:Probe=[82,true,true,true,true,true,true,true,digest,true];
    bad[i]=false;
    assertAdmission(runtime,bad,false,"missing base proof "+i);
  }
}
