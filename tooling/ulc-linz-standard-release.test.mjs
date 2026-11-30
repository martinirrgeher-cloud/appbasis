import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  planPathForId, validateLiveRecord, validateReleasePlan, verifyUlcStandardReleaseState,
} from "./ulc-linz-standard-release.mjs";

const live = JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json", import.meta.url), "utf8"));
const releaseSha = "2".repeat(40);
const targetUiBlobSha = "3".repeat(40);
const testBlobSha = "4".repeat(40);
const authHmac = "a".repeat(64);
const originHmac = "b".repeat(64);
const newVersionId = "00000000-0000-4000-8000-000000000002";
const plan = Object.freeze({
  schemaVersion: 1,
  id: "ui-training-controls-20261201",
  category: "A",
  expectedLiveVersionId: live.versionId,
  targetUiBlobSha,
  testPath: "apps/ulc-linz/test/permission-independent-signout-ui.test.ts",
  testBlobSha,
  purpose: "Improve the training navigation control layout",
});
const annotation = sha => "AppBasis ulc-linz production runtime " + sha +
  " auth-hmac:" + authHmac + " origin-hmac:" + originHmac;
const old = {
  id: live.versionId,
  annotations: {"workers/tag": "ulc-linz-production-runtime-v1", "workers/message": annotation(live.annotationSha)},
};
const target = {
  id: newVersionId,
  annotations: {"workers/tag": "ulc-linz-production-runtime-v1", "workers/message": annotation(releaseSha)},
};

function state(phase) {
  return {
    plan, live, phase, authHmac, originHmac, releaseSha,
    workerResponse: {success: true, result: {
      name: "appbasis-ulc-linz-production",
      subdomain: {enabled: true, previews_enabled: false}, references: {domains: []},
    }},
    scriptsResponse: {success: true, result: [{id: "appbasis-ulc-linz-production", routes: []}]},
    versionsResponse: {success: true, result: [old, ...(phase === "preflight" ? [] : [target])]},
    deploymentsResponse: {success: true, result: {deployments: [{
      versions: [{version_id: phase === "deployed" ? newVersionId : live.versionId, percentage: 100}],
    }]}},
  };
}

test("recorded live state accepts future published versions while November provenance remains a fixed fixture", () => {
  const novemberProof = {
    schemaVersion: 1,
    worker: "appbasis-ulc-linz-production",
    versionId: "61d53066-3e94-476c-82c5-486165e8a4b8",
    annotationSha: "0b6178ab093a749de863e874d01745656fec7bc5",
    sourceBaseSha: "763f1f8e96a78e48f9d4e5a82280587e6f722d7a",
    uiCommitSha: "5d219117dc20b8f2f3f90e771db4fdf41ba58ec1",
    proof: "https://github.com/martinirrgeher-cloud/appbasis/actions/runs/46494353435",
  };
  assert.equal(validateLiveRecord(novemberProof).versionId, novemberProof.versionId);
  assert.equal(validateLiveRecord(live).schemaVersion, 1);
  assert.equal(live.sourceBaseSha, novemberProof.sourceBaseSha);
  const nextLive = {
    ...live,
    versionId: "00000000-0000-4000-8000-000000000009",
    annotationSha: "a".repeat(40),
    uiCommitSha: "b".repeat(40),
    proof: "https://github.com/martinirrgeher-cloud/appbasis/actions/runs/123456789",
  };
  assert.equal(validateLiveRecord(nextLive).versionId, nextLive.versionId);
  assert.throws(() => validateReleasePlan(plan, nextLive), /does not match/);
  assert.equal(validateReleasePlan(plan, nextLive, { requireLiveMatch: false }).id, plan.id);
});

test("strict plan accepts a reusable UI release ID and rejects unsafe identifiers", () => {
  assert.equal(planPathForId(plan.id), "releases/ulc-linz/plans/" + plan.id + ".json");
  assert.equal(validateReleasePlan(plan, live).id, plan.id);
  for (const id of ["../evil", "abc/def", "ABC", ".", "bad\nnew"]) {
    assert.throws(() => planPathForId(id), /Invalid release ID/);
  }
});

test("database, API, secrets and auth changes cannot masquerade as class-A releases", () => {
  assert.throws(() => validateReleasePlan({...plan,category:"B"},live), /Only class-A/);
  assert.throws(() => validateReleasePlan({...plan,category:"C"},live), /Only class-A/);
  assert.throws(() => validateReleasePlan({...plan,testPath:"packages/database/src/migrations.test.ts"},live), /scoped/);
  assert.throws(() => validateReleasePlan({...plan,targetUiBlobSha:"invalid"},live), /blob hash/);
  assert.throws(() => validateReleasePlan({...plan,expectedLiveVersionId:"00000000-0000-4000-8000-000000000008"},live), /does not match/);
  assert.throws(() => validateReleasePlan({...plan,testBlobSha:"invalid"},live), /blob hash/);
  assert.throws(() => validateReleasePlan({...plan,extra:true},live), /unexpected fields/);
});

test("preflight checks the exact active version and refuses a duplicate target upload", () => {
  const x = verifyUlcStandardReleaseState(state("preflight"));
  assert.equal(x.previousVersion, live.versionId);
  assert.equal(x.targetVersion, null);
  const retry = state("preflight");
  retry.versionsResponse.result.push(target);
  assert.throws(() => verifyUlcStandardReleaseState(retry), /already uploaded/);
});

test("upload phase requires original version still live at full traffic", () => {
  assert.equal(verifyUlcStandardReleaseState(state("uploaded")).targetVersion, newVersionId);
  const modified = state("uploaded");
  modified.deploymentsResponse.result.deployments[0].versions[0].version_id = newVersionId;
  assert.throws(() => verifyUlcStandardReleaseState(modified), /Live Worker version or traffic changed/);
});

test("deployment phase requires exactly the uploaded new version at 100 percent", () => {
  assert.equal(verifyUlcStandardReleaseState(state("deployed")).activeVersion,newVersionId);
  const changed = state("deployed");
  changed.deploymentsResponse.result.deployments[0].versions[0].percentage = 50;
  assert.throws(() => verifyUlcStandardReleaseState(changed), /100%|100 percent|100-percent|100% to one version/);
});

test("closed ingress, preview URL, custom domain and new route fail closed", () => {
  const disabled = state("preflight");
  disabled.workerResponse.result.subdomain.enabled = false;
  assert.throws(() => verifyUlcStandardReleaseState(disabled), /ingress/);
  const preview = state("preflight");
  preview.workerResponse.result.subdomain.previews_enabled = true;
  assert.throws(() => verifyUlcStandardReleaseState(preview), /ingress/);
  const domain = state("preflight");
  domain.workerResponse.result.references.domains.push("example.org");
  assert.throws(() => verifyUlcStandardReleaseState(domain), /ingress/);
  const route = state("preflight");
  route.scriptsResponse.result[0].routes.push({pattern:"example.org/"});
  assert.throws(() => verifyUlcStandardReleaseState(route), /routes/);
});

test("version ID, annotation SHA or auth/origin HMAC drift abort", () => {
  const wrongVersion = state("preflight");
  wrongVersion.deploymentsResponse.result.deployments[0].versions[0].version_id = newVersionId;
  assert.throws(() => verifyUlcStandardReleaseState(wrongVersion), /Live Worker version or traffic changed/);
  const drift = state("preflight");
  drift.versionsResponse.result[0] = {...old,annotations:{...old.annotations,"workers/message":annotation("4".repeat(40))}};
  assert.throws(() => verifyUlcStandardReleaseState(drift), /annotation or security/);
  const changedAuth = state("uploaded");
  changedAuth.authHmac = "c".repeat(64);
  assert.throws(() => verifyUlcStandardReleaseState(changedAuth), /annotation or security/);
  const duplicated = state("uploaded");
  duplicated.versionsResponse.result.push({...target,id:"00000000-0000-4000-8000-000000000003"});
  assert.throws(() => verifyUlcStandardReleaseState(duplicated), /Duplicate target Worker/);
});
