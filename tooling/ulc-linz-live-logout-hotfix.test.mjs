import assert from "node:assert/strict";
import { test } from "node:test";
import { derivePilotOrigin, EXPECTED_PREVIOUS_SHA, verifyUlcLinzLiveHotfixState } from "./ulc-linz-live-logout-hotfix.mjs";

const oldId = "00000000-0000-4000-8000-000000000001";
const newId = "00000000-0000-4000-8000-000000000002";
const ancientId = "00000000-0000-4000-8000-000000000003";
const targetSha = "5d219117dc20b8f2f3f90e771db4fdf41ba58ec1";
const ancientSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const authHmac = "a".repeat(64);
const originHmac = "b".repeat(64);
const expectedTag = "ulc-linz-production-runtime-v1";

function version(id, sha, origin = true) {
  const message = "AppBasis ulc-linz production runtime " + sha + " auth-hmac:" + authHmac +
    (origin ? " origin-hmac:" + originHmac : "");
  return {id, annotations: {"workers/tag": expectedTag, "workers/message": message}};
}

function fixtures(phase) {
  const hasTarget = phase !== "preflight";
  return {
    workerResponse: {success: true, result: {
      name: "appbasis-ulc-linz-production",
      subdomain: {enabled: true, previews_enabled: false},
      references: {domains: []},
    }},
    scriptsResponse: {success: true, result: [{id: "appbasis-ulc-linz-production", routes: []}]},
    versionsResponse: {success: true, result: [
      version(oldId, EXPECTED_PREVIOUS_SHA),
      version(ancientId, ancientSha, false),
      ...(hasTarget ? [version(newId, targetSha)] : []),
    ]},
    deploymentsResponse: {success: true, result: {
      deployments: [{versions: [{
        version_id: phase === "deployed" ? newId : oldId,
        percentage: 100,
      }]}],
    }},
    targetSha, authHmac, originHmac, phase,
  };
}

test("preflight accepts the specific already-open pilot but refuses a target that already exists", () => {
  const result = verifyUlcLinzLiveHotfixState(fixtures("preflight"));
  assert.equal(result.previousVersion, oldId);
  assert.equal(result.targetVersion, null);
  const duplicate = fixtures("preflight");
  duplicate.versionsResponse.result.push(version(newId, targetSha));
  assert.throws(() => verifyUlcLinzLiveHotfixState(duplicate), /already uploaded/);
});

test("after upload only the old version may still serve 100 percent", () => {
  const result = verifyUlcLinzLiveHotfixState(fixtures("uploaded"));
  assert.equal(result.targetVersion, newId);
  const changed = fixtures("uploaded");
  changed.deploymentsResponse.result.deployments[0].versions[0].version_id = newId;
  assert.throws(() => verifyUlcLinzLiveHotfixState(changed), /Active Worker version changed/);
});

test("after deployment only exact new version at 100 percent may be active", () => {
  assert.equal(verifyUlcLinzLiveHotfixState(fixtures("deployed")).targetVersion, newId);
  const split = fixtures("deployed");
  split.deploymentsResponse.result.deployments[0].versions[0].percentage = 99;
  assert.throws(() => verifyUlcLinzLiveHotfixState(split), /100%|100 percent|100-percent/i);
});

test("closed or preview-enabled ingress is rejected", () => {
  for (const field of ["enabled", "previews_enabled"]) {
    const state = fixtures("preflight");
    state.workerResponse.result.subdomain[field] = field === "enabled" ? false : true;
    assert.throws(() => verifyUlcLinzLiveHotfixState(state), /ingress/);
  }
});

test("extra domains, routes, or worker mismatch stop release", () => {
  const domain = fixtures("preflight");
  domain.workerResponse.result.references.domains.push("unexpected");
  assert.throws(() => verifyUlcLinzLiveHotfixState(domain), /ingress/);
  const route = fixtures("preflight");
  route.scriptsResponse.result[0].routes.push({route: "/unexpected"});
  assert.throws(() => verifyUlcLinzLiveHotfixState(route), /routes/);
  const name = fixtures("preflight");
  name.workerResponse.result.name = "other-worker";
  assert.throws(() => verifyUlcLinzLiveHotfixState(name), /ingress/);
});

test("incorrect baseline, duplicate target or drifted auth fingerprint is refused", () => {
  const badOld = fixtures("preflight");
  badOld.versionsResponse.result = [version(ancientId, ancientSha)];
  assert.throws(() => verifyUlcLinzLiveHotfixState(badOld), /uniquely/);
  const duplicate = fixtures("uploaded");
  duplicate.versionsResponse.result.push(version("00000000-0000-4000-8000-000000000004", targetSha));
  assert.throws(() => verifyUlcLinzLiveHotfixState(duplicate), /Duplicate/);
  const badAuth = fixtures("uploaded");
  badAuth.versionsResponse.result[0].annotations["workers/message"] =
    "AppBasis ulc-linz production runtime " + EXPECTED_PREVIOUS_SHA +
    " auth-hmac:" + "f".repeat(64) + " origin-hmac:" + originHmac;
  assert.throws(() => verifyUlcLinzLiveHotfixState(badAuth), /fingerprint drift/);
});

test("derive exact production pilot origin and reject invalid account subdomains", () => {
  const result = derivePilotOrigin({success: true, result: {subdomain: "martin-irrgeher"}});
  assert.equal(result.baseURL, "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev");
  assert.match(result.originHmac, /^[0-9a-f]{64}$/);
  assert.throws(() => derivePilotOrigin({success: true, result: {subdomain: "evil/path"}}), /Invalid/);
});
