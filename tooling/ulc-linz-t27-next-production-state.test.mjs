import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  T23_LIVE_RELEASE_SHA,
  T27_RELEASE_TAG,
  verifyUlcT27NextProductionState,
} from "./ulc-linz-t27-next-production-state.mjs";
import { T19_LIVE_RELEASE_SHA } from "./ulc-linz-t23-production-release.mjs";

const plan = JSON.parse(readFileSync(
  new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json", import.meta.url), "utf8"));
const live = JSON.parse(readFileSync(
  new URL("../releases/ulc-linz/current-live.json", import.meta.url), "utf8"));

const auth = "a".repeat(64), origin = "b".repeat(64);
const nextSha = "f".repeat(40);
const ids = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
  "66666666-6666-4666-8666-666666666666",
  "77777777-7777-4777-8777-777777777777",
  "88888888-8888-4888-8888-888888888888",
  "99999999-9999-4999-8999-999999999999",
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
];
const entry = (id, sha, authHmac = auth, originHmac = origin) => ({
  id, annotations: {
    "workers/tag": T27_RELEASE_TAG,
    "workers/message": "AppBasis ulc-linz production runtime " + sha +
      " auth-hmac:" + authHmac + " origin-hmac:" + originHmac,
  }
});
function fixture(phase="preflight") {
  const hasNew = phase !== "preflight";
  const active = ["deployed", "rollback-ready"].includes(phase) ? ids[9] : ids[8];
  return {
    workerResponse: {
      success:true,
      result: {name:"appbasis-ulc-linz-production",subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}
    },
    scriptsResponse: {success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
    versionsResponse: {success:true,result: [
      entry(live.versionId,live.annotationSha),
      entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
      entry(ids[1],"64f1a1358cbbf651e174f0068ba36d96fda5fab4"),
      entry(ids[2],"56b6d3ac8cf538466810c7e1ec073e3ee97f227c"),
      entry(ids[3],"b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be"),
      entry(ids[4],"57d3580b9aebbeb9b66ca9a785644844b66caeeb"),
      entry(ids[5],"ac1de62f91df4ac5d40f04e068ffc609d9c5ef8f"),
      entry(ids[6],"125ce69f35340a47f60c2c6ca2280c752133e375"),
      entry(ids[7],T19_LIVE_RELEASE_SHA),
      entry(ids[8],T23_LIVE_RELEASE_SHA),
      ...(hasNew ? [entry(ids[9],nextSha)] : []),
    ]},
    deploymentsResponse: {
      success:true,result:{deployments:[{versions:[{version_id:active,percentage:100}]}]}
    },
    authHmac: auth, originHmac:origin,
    nextReleaseSha: nextSha, phase,
    expectedBaseVersion:ids[8],expectedNewVersion:hasNew?ids[9]:null,
    plan,live,
  };
}

test("T27 must fail closed unless exact signed live T23 is at 100%, with zero existing next versions", () => {
  const base = verifyUlcT27NextProductionState(fixture());
  assert.equal(base.phase,"preflight");
  assert.equal(base.previousVersion,ids[8]);
  assert.equal(base.targetVersion,null);
  assert.equal(base.sourceBase,T23_LIVE_RELEASE_SHA);
  assert.equal(base.providerTrafficVerified,true);
  assert.equal(base.bindingsRequireSeparateLiveReadback,true);
  assert.equal(base.databaseMigrationsAllowed,false);
  assert.equal(base.deploymentApproved,false);

  const corrupt = [
    x=>x.expectedBaseVersion=ids[7],
    x=>x.expectedBaseVersion=null,
    x=>x.expectedNewVersion=ids[9],
    x=>x.versionsResponse.result.splice(9,1), // remove T23 signed base
    x=>x.versionsResponse.result.push(entry(ids[9],nextSha)), // candidate already uploaded
    x=>x.versionsResponse.result.push(entry(ids[9],nextSha,"c".repeat(64))), // untrusted next with stale HMAC
    x=>x.versionsResponse.result.push(entry(ids[9],T23_LIVE_RELEASE_SHA)), // duplicate base tag
    x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[7],
    x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
    x=>x.deploymentsResponse.result.deployments[0].versions.push({version_id:ids[7],percentage:1}),
    x=>x.workerResponse.result.name="appbasis-ulc-linz",
    x=>x.workerResponse.result.subdomain.previews_enabled=true,
    x=>x.workerResponse.result.references.domains.push("example.org"),
    x=>x.scriptsResponse.result[0].routes.push("example.org/*"),
    x=>x.scriptsResponse.result.push({id:"appbasis-ulc-linz-production",routes:[]}),
    x=>x.authHmac="0".repeat(64),
    x=>x.originHmac="missing",
    x=>x.nextReleaseSha=T23_LIVE_RELEASE_SHA,
    x=>x.nextReleaseSha=T19_LIVE_RELEASE_SHA,
    x=>x.nextReleaseSha="xyz",
    x=>x.phase="deploy", // no unreviewed deployment phases
    x=>x.plan={} // reject missing live release plan
  ];
  for (const tamper of corrupt) {
    const x=structuredClone(fixture());
    tamper(x);
    assert.throws(()=>verifyUlcT27NextProductionState(x));
  }
});

test("T27 validates uploaded, deployed, rollback-ready and rolled-back traffic phases independently", () => {
  const activeNew=new Set(["deployed","rollback-ready"]);
  for (const phase of ["uploaded","deployed","rollback-ready","rolled-back"]) {
    const x=fixture(phase),proof=verifyUlcT27NextProductionState(x);
    assert.equal(proof.targetVersion,ids[9]);
    assert.equal(proof.previousVersion,ids[8]);
    assert.equal(proof.phase,phase);
    for (const tamper of [
      y=>y.versionsResponse.result.pop(), // target missing
      y=>y.versionsResponse.result.push(entry(ids[7],nextSha)), // duplicate target annotation
      y=>y.versionsResponse.result[10].annotations["workers/tag"]="untrusted",
      y=>y.versionsResponse.result[10].annotations["workers/message"]="wrong signed HMAC",
      y=>y.expectedNewVersion=ids[7],
      y=>y.expectedNewVersion=ids[8],
      y=>y.expectedNewVersion=null,
      y=>y.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
      y=>y.deploymentsResponse.result.deployments[0].versions[0].version_id=
        activeNew.has(phase)?ids[8]:ids[9],
      y=>y.workerResponse.result.subdomain.enabled=false,
      y=>y.versionsResponse.result[9].annotations["workers/message"]="wrong T23 HMAC",
    ]) {
      const bad=structuredClone(x);
      tamper(bad);
      assert.throws(()=>verifyUlcT27NextProductionState(bad), phase + " tampering must fail");
    }
  }
});

test("T27 must reject missing or malformed provenance, inventory and signed version collisions", () => {
  const changes = [
    x=>x.versionsResponse.success=false,
    x=>x.deploymentsResponse.result.deployments=[],
    x=>x.deploymentsResponse.result.deployments[0].versions=[],
    x=>x.deploymentsResponse.success=false,
    x=>x.workerResponse.success=false,
    x=>x.scriptsResponse.result=[],
    x=>x.versionsResponse.result.push(entry(ids[7],T23_LIVE_RELEASE_SHA)),
    x=>x.versionsResponse.result[9].id="invalid-version",
    x=>x.versionsResponse.result[9].annotations["workers/message"]="wrong-sha",
    x=>x.versionsResponse.result.push(entry(ids[7],T23_LIVE_RELEASE_SHA,"c".repeat(64))),
    x=>x.authHmac="",
    x=>x.originHmac="0".repeat(63),
  ];
  for (const tamper of changes) {
    const bad=structuredClone(fixture());
    tamper(bad);
    assert.throws(()=>verifyUlcT27NextProductionState(bad));
  }
});

test("T27 provider state module is PURE: no HTTP, provider or SQL writes and does not approve any deployment", () => {
  const source=readFileSync(new URL("./ulc-linz-t27-next-production-state.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\b(?:fetch|curl|wrangler|neonctl|psql)\s*\(/i);
  assert.doesNotMatch(source, /\b(?:INSERT INTO|UPDATE [a-z]|DELETE FROM|TRUNCATE|ALTER TABLE)\b/i);
  assert.match(source, /verifyUlcT23ProviderState\(/);
  assert.match(source, /requireCurrentUlcLinzCloudflareDeployment\(/);
  assert.match(source, /bindingsRequireSeparateLiveReadback: true/);
  assert.match(source, /deploymentApproved: false/);
  assert.match(source, /phase === "preflight"/);
});
