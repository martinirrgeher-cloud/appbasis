import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  evaluateUlcProviderAdmissionEvidence as evaluate,
  requireCurrentUlcProviderAdmissionEvidence as requireCurrent,
  ULC_PROVIDER_INVENTORY_PATH,
} from "./ulc-linz-production-only-provider-admission.mjs";

const AT=new Date("2026-09-10T12:00:00.000Z");
const END=new Date("2026-09-11T12:00:00.000Z");
const receipt=(provider)=>({
  appEnvironment:"ulc-linz-production",
  observedAt:"2026-09-10T00:00:00.000Z",
  validUntilOrReviewAt:END.toISOString(),
  reference:"https://example.org/doc/"+provider,
  accountBindingReference:"https://example.org/account/"+provider,
});
const both=["cloudflare","neon-postgresql"];
function fixture(){
  const flow=(from,to,purpose,operationalDisposition,ids)=>({
    from,to,purpose,evidenceStatus:"open",
    predeployment:{evidenceStatus:"verified",operationalDisposition,
      scope:"synthetic reviewed data flow, not actual traffic",evidence:ids.map(receipt)},
  });
  const domains=["dataRegion","dpa","encryption","subprocessors"];
  return {
    schemaVersion:1,application:"ulc-linz",
    providerScope:both.map(id=>({id,appSpecificProductionEvidence:"verified",evidence:[receipt(id)]})),
    dataFlows:[
      flow("ulc-linz-user","cloudflare","application-request-processing","t11-first-live",[both[0]]),
      flow("cloudflare","neon-postgresql","application-persistence","t11-first-live",both),
      flow("cloudflare","neon-postgresql","security-log-persistence","t11-first-live",both),
      flow("appbasis-control-plane","cloudflare","provider-evidence-read","out-of-app-runtime-read-only-source",[both[0]]),
      flow("appbasis-control-plane","neon-postgresql","provider-evidence-read","out-of-app-runtime-read-only-source",[both[1]]),
      flow("neon-postgresql","neon-postgresql","managed-backup-recovery","quarantine-no-promotion",[both[1]]),
    ],
    productionEvidence:Object.fromEntries(domains.map(k=>[k,both.map(receipt)])),
    freshnessPolicy:{observedAtRequired:true,documentOrConfigurationReferenceRequired:true,
      appEnvironmentBindingRequired:true,validUntilOrReviewAtRequired:true,staleEvidence:"fail-closed"},
    m5:{...Object.fromEntries(domains.map(k=>[k,"verified"])),providerScope:"cloudflare-and-neon-postgresql-only",
      unknownProvider:"fail-closed",missingEvidence:"fail-closed",foreignEnvironmentEvidence:"fail-closed",
      baselineIsProductionEvidence:false},
  };
}
const blocked=(modify,reason,id)=>{
  const input=fixture();modify(input);
  const result=evaluate(input,AT);
  assert.equal(result.status,"blocked");
  assert.ok(result.openCheckIds.includes(id),id);
  assert.ok(result.checks.find(c=>c.id===id).reasonCodes.includes(reason),reason);
  assert.equal(result.releaseAuthorized,false);
};

test("current source gate verifies exact provider account coverage without approving release or live traffic",()=>{
  const result=evaluate(fixture(),AT);
  assert.equal(result.status,"verified");
  assert.equal(result.checks.length,9);
  assert.deepEqual(result.openCheckIds,[]);
  assert.equal(result.releaseAuthorized,false);assert.equal(result.liveTrafficVerified,false);
  const reordered=fixture();reordered.providerScope.reverse();reordered.dataFlows.reverse();
  assert.equal(evaluate(reordered,AT).status,"verified");
});
test("expiry between release phases stops all seven evidence groups exactly at boundary",()=>{
  const input=fixture();
  assert.equal(evaluate(input,new Date(END.getTime()-1)).status,"verified");
  const expired=evaluate(input,END);
  assert.equal(expired.status,"blocked");
  assert.equal(expired.openCheckIds.length,7);
  assert.deepEqual(expired.reasonCodes,["EVIDENCE_EXPIRED"]);
  assert.equal(evaluate(input,new Date("2026-09-09T23:59:59.999Z")).status,"blocked");
});
test("missing, foreign, malformed and ambiguous account receipts stop even if marked verified",()=>{
  blocked(x=>{x.providerScope[0].evidence=[];},"MISSING_EVIDENCE","provider:cloudflare");
  blocked(x=>{x.providerScope[0].evidence[0].appEnvironment="preview";},"INVALID_ACCOUNT_BINDING","provider:cloudflare");
  blocked(x=>{x.providerScope[0].evidence[0].validUntilOrReviewAt="invalid";},"INVALID_RECEIPT_TIME","provider:cloudflare");
  blocked(x=>{x.providerScope[0].evidence[0].accountBindingReference=x.providerScope[1].evidence[0].accountBindingReference;},
    "AMBIGUOUS_PROVIDER_BINDING","inventory:account-binding");
  blocked(x=>{x.productionEvidence.dpa=x.productionEvidence.dpa.slice(0,1);},"ACCOUNT_COVERAGE_MISMATCH","provider:dpa");
  blocked(x=>{x.productionEvidence.encryption.push(receipt("unknown"));},"ACCOUNT_COVERAGE_MISMATCH","provider:encryption");
  blocked(x=>{x.m5.subprocessors="open";},"EVIDENCE_NOT_DECLARED","provider:subprocessors");
});
test("scope/flow drift and made-up live proofs do not pass",()=>{
  blocked(x=>{x.providerScope.push({...x.providerScope[0],id:"unknown"});},"INVENTORY_SCOPE_MISMATCH","inventory:scope");
  blocked(x=>{x.dataFlows.pop();},"INVENTORY_SCOPE_MISMATCH","inventory:scope");
  blocked(x=>{x.dataFlows[5].predeployment.operationalDisposition="t11-first-live";},"FLOW_CONTRACT_MISMATCH","provider:data-flows");
  blocked(x=>{x.dataFlows[1].predeployment.evidence=[receipt(both[0])];},"ACCOUNT_COVERAGE_MISMATCH","provider:data-flows");
  blocked(x=>{x.dataFlows[0].evidenceStatus="verified";},"MISSING_EVIDENCE","provider:data-flows");
  blocked(x=>{x.freshnessPolicy.staleEvidence="ignore";},"FAIL_CLOSED_POLICY_MISMATCH","inventory:scope");
  assert.equal(evaluate(null,AT).status,"blocked");
  assert.ok(evaluate(fixture(),new Date(NaN)).reasonCodes.includes("INVALID_CLOCK"));
});
test("real-time boundary rejects malformed data and has no historical clock override",()=>{
  assert.throws(()=>requireCurrent("{"),/INVALID_INVENTORY_JSON/);
  const input=fixture();
  for(const receipts of [...input.providerScope.map(p=>p.evidence),...Object.values(input.productionEvidence),
      ...input.dataFlows.map(f=>f.predeployment.evidence)]){
    for(const r of receipts){r.observedAt="2000-01-01T00:00:00.000Z";r.validUntilOrReviewAt="2000-01-02T00:00:00.000Z";}
  }
  assert.throws(()=>requireCurrent(JSON.stringify(input),new Date("2000-01-01T12:00:00.000Z")),/EVIDENCE_EXPIRED/);
});
test("existing operator rechecks exact Git inventory before every new provider write, not receipt reconciliation",()=>{
  const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  const section=(a,b)=>runner.slice(runner.indexOf(a),runner.indexOf(b));
  const guard=section("function requireCurrentProviderEvidence(phase)","async function preflight()");
  assert.match(guard,/git\("rev-parse","HEAD"\)===sha/);
  assert.match(guard,/requireCurrentUlcProviderAdmissionEvidence\(exactGitText\(sha,ULC_PROVIDER_INVENTORY_PATH\)\)/);
  assert.equal(ULC_PROVIDER_INVENTORY_PATH,"apps/ulc-linz/privacy/m5-provider-compliance-inventory.json");
  const pre=section("async function preflight()","async function digest(dir)");
  assert.ok(pre.indexOf('requireCurrentProviderEvidence("preflight")')>=0);
  assert.ok(pre.indexOf('requireCurrentProviderEvidence("preflight")')<pre.indexOf("sourceAndMainFence()"));
  for(const [phase,next] of [["upload","deploy"],["deploy","record"]]){
    const body=section("async function "+phase+"()","async function "+next+"()");
    const check=body.indexOf('requireCurrentProviderEvidence("'+phase+'")');
    const write=body.indexOf('"versions","'+phase+'"');
    assert.ok(body.indexOf("await liveFence(s)")<check);
    assert.ok(check>=0&&write>check);
    assert.equal(body.match(/requireCurrentProviderEvidence\(/g)?.length,1);
  }
  // The separate schema-only migration lane must have its OWN exact
  // provider evidence check, while the three existing Worker gates stay.
  const migration=section("async function migrateV28()","async function cleanup()");
  const check=migration.indexOf('requireCurrentProviderEvidence("V28 migration")');
  const write=migration.indexOf("owner.client.begin");
  assert.ok(check>=0&&write>check);
  assert.equal(migration.match(/requireCurrentProviderEvidence\(/g)?.length,1);
  assert.deepEqual([...runner.matchAll(/requireCurrentProviderEvidence\("([^"]+)"\)/g)].map(m=>m[1]).sort(),
    ["V28 migration","deploy","preflight","upload","upload"].sort());
  // The N4 upload is an independent write path, not a bypass of the check.
  const n46=section("async function n46Upload(s,plan)","async function upload()");
  assert.equal(n46.match(/requireCurrentProviderEvidence\("upload"\)/g)?.length,1);
  assert.ok(n46.indexOf('requireCurrentProviderEvidence("upload")')>=0);
  assert.ok(n46.indexOf('requireCurrentProviderEvidence("upload")')<n46.indexOf("await uploadN46ExactMultipart(request)"));
  assert.ok(n46.indexOf("await requireV28WriteBoundary(s)")<n46.indexOf("await uploadN46ExactMultipart(request)"));
  assert.ok(n46.indexOf("await uploadN46ExactMultipart(request)")<n46.indexOf("inspectN46ProviderModules("));
  assert.ok(!section("async function record()","async function recoveryPrepare()").includes("requireCurrentProviderEvidence("));
});
