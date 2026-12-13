import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflows = {
  refreshConfig: new URL("../.github/workflows/m6-ulc-production-runtime-refresh-config.yml", import.meta.url),
  composition: new URL("../.github/workflows/m6-ulc-production-composition-gate.yml", import.meta.url),
  ingress: new URL("../.github/workflows/m6-ulc-production-pilot-ingress.yml", import.meta.url),
  smoke: new URL("../.github/workflows/m6-ulc-production-post-deploy-smoke.yml", import.meta.url),
  refresh: new URL("../.github/workflows/m6-ulc-private-production-refresh-deploy.yml", import.meta.url),
};

async function sources() {
  return Object.fromEntries(
    await Promise.all(
      Object.entries(workflows).map(async ([key, url]) => [key, await readFile(url, "utf8")]),
    ),
  );
}

test("retained M6 private refresh derives its workers.dev origin and keeps protected binding checks", async () => {
  const source = await sources();
  const helper = await readFile(
    new URL("../tooling/ulc-linz-m6-private-runtime-refresh.mjs", import.meta.url),
    "utf8",
  );
  const pilotOrigin = 'pilot_base_url="https://${TARGET_WORKER}.${subdomain}.workers.dev"';
  assert.ok(source.refreshConfig.includes(pilotOrigin));
  assert.ok(source.refreshConfig.includes("PILOT_ORIGIN_FINGERPRINT"));
  assert.ok(source.refreshConfig.includes("baseURL: process.env.PILOT_BASE_URL"));
  assert.ok(source.refreshConfig.includes("origin-hmac:${PILOT_ORIGIN_FINGERPRINT}"));
  assert.ok(source.refreshConfig.includes("Read and validate current closed private runtime state"));
  assert.ok(source.refresh.includes("ulc-linz-m6-private-runtime-refresh.mjs bindings"));
  assert.ok(source.smoke.includes("https://%s.%s.workers.dev"));
  assert.ok(helper.includes("requireBaseURL(baseURL)"));
  assert.ok(helper.includes('baseURL = `https://${TARGET_WORKER}.${subdomain}.workers.dev`'));
  assert.equal(source.refreshConfig.includes("https://app.ulc-linz.at"), false);
});

test("composition gate produces and pilot ingress consumes the same authoritative 15-minute gate", async () => {
  const source = await sources();
  const artifactName = "ulc-linz-production-composition-gate";

  for (const marker of [
    "Create authoritative short-lived composition gate",
    "production-composition-gate.json",
    "selectedModules",
    "compositionReady: true",
    "validUntilOrReviewAt",
    "+ 15 minutes",
    "actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02",
    artifactName,
    "retention-days: 1",
  ]) {
    assert.ok(
      source.composition.includes(marker),
      `composition gate missing authoritative marker: ${marker}`,
    );
  }

  for (const marker of [
    artifactName,
    "/actions/runs/${COMPOSITION_GATE_RUN_ID}/artifacts?per_page=100",
    "/actions/artifacts/${artifact_id}/zip",
    "production-composition-gate.json",
    ".headSha == $sha",
    ".runId == $runId",
    ".compositionReady == true",
    ".validUntilOrReviewAt",
    "valid_epoch - observed_epoch",
    "-eq 900",
    "Revalidate authoritative fresh exact-head composition gate immediately before write",
  ]) {
    assert.ok(source.ingress.includes(marker), `pilot ingress missing gate marker: ${marker}`);
  }

  assert.equal(source.ingress.includes(".created_at"), false);
  assert.equal(source.ingress.includes("age_seconds"), false);
});

test("public reachability stays isolated to explicit pilot ingress and release remains unauthorized", async () => {
  const source = await sources();

  for (const privateSource of [source.refreshConfig, source.composition, source.refresh]) {
    assert.equal(privateSource.includes('{"enabled":true,"previews_enabled":false}'), false);
  }
  assert.ok(source.ingress.includes('{"enabled":true,"previews_enabled":false}'));
  assert.ok(source.ingress.includes("ACTIVATE-ULC-M6-PILOT-INGRESS"));
  assert.ok(source.ingress.includes("productionReleaseAuthorized == false"));
  assert.ok(source.smoke.includes("final organizational go-live: not authorized"));
  assert.ok(source.composition.includes("productionReleaseAuthorized !== false"));
  assert.equal(source.ingress.includes("/workers/domains"), false);
  assert.equal(source.smoke.includes("/workers/domains"), false);
});
