import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const WORKFLOW = new URL(
  "../.github/workflows/m6-ulc-production-composition-gate.yml",
  import.meta.url,
);

test("M6 composition gate binds live platform checks to the selected app composition", async () => {
  const source = await readFile(WORKFLOW, "utf8");

  for (const marker of [
    "VERIFY-ULC-M6-COMPOSITION",
    "Composition-gate reruns cannot reuse an earlier production approval.",
    "security_smoke_run_id",
    "lifecycle_preflight_run_id",
    ".github/workflows/m5-ulc-private-security-smoke.yml",
    ".github/workflows/m5-ulc-protected-lifecycle-operations.yml",
    ".head_sha == $sha",
    ".run_attempt == 1",
    "max_age_seconds=2700",
    ".updated_at",
    "45-minute platform-prerequisite freshness window",
    '.display_title == "preflight"',
    "m6-chain-[1-9][0-9]*-1-lifecycle_preflight",
    "Protected lifecycle prerequisite did not execute the non-destructive preflight operation.",
    "node ./tooling/production-contract.mjs ulc-linz --require-ready",
    "ulc-linz-production-composition-gate",
    "production-composition-gate.json",
    "selectedModules",
    "compositionReady: true",
    "validUntilOrReviewAt",
    "15 minutes",
    "unselected modules: not part of this gate",
    "productionReleaseAuthorized: false",
  ]) {
    assert.equal(source.includes(marker), true, `missing composition guard: ${marker}`);
  }

  assert.equal(
    source.includes(".github/workflows/m5-ulc-production-evidence.yml"),
    false,
  );
  assert.equal(source.includes("securityPrivacyReady"), false);
  assert.equal(source.includes("verifiedCount == 12"), false);
});

test("M6 composition gate accepts historical and standalone preflight evidence fail-closed", async () => {
  // Retired orchestration remains historical evidence; test the CURRENT gate.
  const {spawnSync} = await import("node:child_process");
  const source = await readFile(WORKFLOW,"utf8");
  const start = source.indexOf("lifecycle_file=");
  const jqStart = source.indexOf("jq -e '\n",start);
  const jqEnd = source.indexOf(' "$lifecycle_file"',jqStart);
  assert.ok(start>0&&jqStart>start&&jqEnd>jqStart);
  const filter = source.slice(jqStart+"jq -e '\n".length,jqEnd-1).trim();
  const path = ".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
  const jq = run=>{
    const result = spawnSync("jq",["-e",filter],{
      input:JSON.stringify(run),encoding:"utf8",
    });
    if(result.error)throw result.error;
    return result;
  };
  for(const run of [
    {path,display_title:"preflight"},
    {path,display_title:"m6-chain-41336709809-1-lifecycle_preflight"},
  ]){
    const checked=jq(run);
    assert.equal(checked.status,0,checked.stderr||"valid preflight rejected");
  }
  for(const run of [
    {path:".github/workflows/other.yml",display_title:"preflight"},
    {path,display_title:"retention"},
    {path,display_title:"m6-chain-41336709809-2-lifecycle_preflight"},
  ]){
    assert.equal(jq(run).status,1,"incorrect operator provenance must fail closed");
  }
});

// Former T08 cross-check: a production composition gate is not release authorization.
test("composition requires ready but never grants release authorization", async () => {
  const s = await readFile(new URL("../.github/workflows/m6-ulc-production-composition-gate.yml", import.meta.url), "utf8");
  assert.ok(s.includes("node ./tooling/production-contract.mjs ulc-linz --require-ready"));
  assert.ok(s.includes("productionReleaseAuthorized: false"));
  assert.ok(s.includes("value?.compositionReady !== true"));
});
