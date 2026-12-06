import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  STAGE_ONLY_PATCHES, T20_STAGE_UI_OVERLAY, T20_HANDOFF_FROM, T20_HANDOFF_TO, STAGING_WORKER, STAGING_URL, STAGING_DB, STAGING_ROLE,
  STAGING_CALENDAR_MARKER, replaceExactlyOnce,
} from "./ulc-linz-t19-stage-release.mjs";
import { renderUlcT19StageConfig } from "./ulc-linz-t19-stage-config.mjs";
import { T21_USER_ADMIN_OVERLAY } from "./ulc-linz-t21-user-admin-stage-overlay.mjs";
import { T22_TRAINING_BLOCKS_OVERLAY } from "./ulc-linz-t22-training-block-stage-overlay.mjs";

const SHA = "a".repeat(40);
describe("T19 isolated stage derivative", () => {
  it("only patches four reviewed fail-closed read-only admissions", () => {
    assert.equal(STAGE_ONLY_PATCHES.length, 4);
    assert.equal(STAGE_ONLY_PATCHES.reduce((n,p) => n+p.replacements.length,0),10);
    assert.equal(new Set(STAGE_ONLY_PATCHES.map(p => p.path)).size,4);
    assert.ok(STAGE_ONLY_PATCHES.every(p => /^[0-9a-f]{40}$/.test(p.originalBlob)));
    assert.ok(STAGE_ONLY_PATCHES.every(p => p.path.startsWith("apps/ulc-linz/worker/")));
    for(const patch of STAGE_ONLY_PATCHES) {
      assert.ok(patch.replacements.length>0);
      for(const [from,to] of patch.replacements) {
        assert.notEqual(from,to);
        assert.equal(replaceExactlyOnce("BEGIN\n"+from+"\nEND",from,to),"BEGIN\n"+to+"\nEND");
        assert.throws(()=>replaceExactlyOnce("missing anchor",from,to),/denied/);
        assert.throws(()=>replaceExactlyOnce(from+"\n"+from,from,to),/denied/);
      }
    }
  });
  it("never redirects a production release worker or database", () => {
    assert.equal(STAGING_WORKER,"appbasis-ulc-linz");
    assert.equal(STAGING_URL,"https://appbasis-ulc-linz.martin-irrgeher.workers.dev");
    assert.equal(STAGING_DB,"appbasis_ulc_linz_preview");
    assert.equal(STAGING_ROLE,"appbasis_ulc_linz_preview_application");
    assert.equal(STAGING_CALENDAR_MARKER,"t19-stage-protected");
    assert.ok(STAGE_ONLY_PATCHES.every(p=>!p.path.includes("production-protected.ts")));
    assert.equal(STAGE_ONLY_PATCHES.filter(p=>p.path.endsWith("registration-calendar-activation.ts")).length,1);
  });
  it("applies T20 handoff only to the isolated Stage tree; production source pin remains intact", async () => {
    assert.equal(T20_STAGE_UI_OVERLAY.path, "apps/ulc-linz/worker/training-documentation-ui.ts");
    assert.equal(T20_STAGE_UI_OVERLAY.t19Blob, "154cdf739ba4077c6a3bccd88af988fea948902e");
    assert.equal(T20_STAGE_UI_OVERLAY.reviewedBlob, "d21ce04b835654343407696f2f5480a43ce3c499");
    assert.notEqual(T20_STAGE_UI_OVERLAY.t19Blob, T20_STAGE_UI_OVERLAY.reviewedBlob);
    assert.ok(STAGE_ONLY_PATCHES.every(p => p.path !== T20_STAGE_UI_OVERLAY.path));
    const protectedSource = await readFile(new URL("../" + T20_STAGE_UI_OVERLAY.path, import.meta.url));
    const gitHash = (bytes) => createHash("sha1")
      .update("blob " + bytes.length + "\0")
      .update(bytes).digest("hex");
    assert.equal(gitHash(protectedSource), T20_STAGE_UI_OVERLAY.t19Blob);
    const protectedText = protectedSource.toString("utf8");
    const reviewedText = replaceExactlyOnce(protectedText,T20_HANDOFF_FROM,T20_HANDOFF_TO);
    assert.equal(gitHash(Buffer.from(reviewedText,"utf8")), T20_STAGE_UI_OVERLAY.reviewedBlob);
    assert.ok(T20_HANDOFF_FROM.includes("await loadTrainingDocumentationDay(true);"));
    assert.ok(T20_HANDOFF_TO.includes("if (!trainingDocumentationReady || trainingDocumentationBusy) return false;"));
    assert.ok(T20_HANDOFF_TO.includes("return loadTrainingDocumentationDay(true);"));
    // The pinned current main file may never directly contain the tested T20 overlay.
    assert.ok(!protectedText.includes("return loadTrainingDocumentationDay(true);"));
  });
  it("only overlays the reviewed T21 admin display with no source or permission mutations", async () => {
    assert.equal(T21_USER_ADMIN_OVERLAY.path, "apps/ulc-linz/worker/user-admin-ui.ts");
    assert.equal(T21_USER_ADMIN_OVERLAY.t19Blob, "61155b7021b1da87cb918a100d3587b4ccb17485");
    assert.equal(T21_USER_ADMIN_OVERLAY.reviewedBlob, "a292d29a69a6d0d2bb5f5b639dda12ab1538739a");
    assert.equal(T21_USER_ADMIN_OVERLAY.patches.length, 8);
    assert.ok(STAGE_ONLY_PATCHES.every(p => p.path !== T21_USER_ADMIN_OVERLAY.path));
    assert.notEqual(T21_USER_ADMIN_OVERLAY.path, T20_STAGE_UI_OVERLAY.path);
    const protectedSource = await readFile(new URL("../releases/ulc-linz/t18/reviewed-live-user-admin-ui.ts", import.meta.url));
    const hashBlob = bytes => createHash("sha1")
      .update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    assert.equal(hashBlob(protectedSource), T21_USER_ADMIN_OVERLAY.t19Blob);
    let revised = protectedSource.toString("utf8");
    for (const [from,to] of T21_USER_ADMIN_OVERLAY.patches) {
      assert.ok(from.length && to.length && from !== to);
      revised = replaceExactlyOnce(revised,from,to);
    }
    assert.equal(hashBlob(Buffer.from(revised,"utf8")), T21_USER_ADMIN_OVERLAY.reviewedBlob);
    assert.ok(protectedSource.toString("utf8").includes('user.username === "ulc.production.admin"'));
    assert.ok(revised.includes('user.username === "ulc.production.admin"'));
    assert.ok(!revised.includes('id="user-admin-show-technical"'));
    assert.ok(revised.includes('id="user-admin-access-pending"'));
    assert.ok(revised.includes("function refreshUserAdminAccessPending()"));
    assert.ok(revised.includes('Keine ungespeicherten Änderungen.'));
    // Existing authorization/status calls remain byte-for-byte identical outside these exact UI hunks.
    assert.ok(revised.includes('body: JSON.stringify({ action })'));
    assert.ok(revised.includes('expectedGrants: snapshot.expectedGrants'));
    assert.ok(revised.includes('expectedRevokes: snapshot.expectedRevokes'));
  });
  it("reveals group and clubwide controls on mobile only within the hash-reviewed T22 Stage UI", async () => {
    assert.equal(T22_TRAINING_BLOCKS_OVERLAY.path, "apps/ulc-linz/worker/training-blocks-ui.ts");
    assert.equal(T22_TRAINING_BLOCKS_OVERLAY.t19Blob, "b34e21553ed032bf1acb896829d64bd77bbf0f14");
    assert.equal(T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob, "627b9676e7728005b00dd86b20ba6a0cbcbc813a");
    assert.equal(T22_TRAINING_BLOCKS_OVERLAY.patches.length, 5);
    assert.ok(STAGE_ONLY_PATCHES.every(p => p.path !== T22_TRAINING_BLOCKS_OVERLAY.path));
    assert.notEqual(T22_TRAINING_BLOCKS_OVERLAY.path, T20_STAGE_UI_OVERLAY.path);
    assert.notEqual(T22_TRAINING_BLOCKS_OVERLAY.path, T21_USER_ADMIN_OVERLAY.path);
    const protectedSource = await readFile(new URL("../" + T22_TRAINING_BLOCKS_OVERLAY.path, import.meta.url));
    const hashBlob = bytes => createHash("sha1")
      .update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    assert.equal(hashBlob(protectedSource), T22_TRAINING_BLOCKS_OVERLAY.t19Blob);
    let revised = protectedSource.toString("utf8");
    for (const [from,to] of T22_TRAINING_BLOCKS_OVERLAY.patches) {
      assert.ok(from.length && to.length && from !== to);
      revised = replaceExactlyOnce(revised,from,to);
    }
    assert.equal(hashBlob(Buffer.from(revised,"utf8")), T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob);
    const groupPos = revised.indexOf('id="training-block-audience-filter"');
    const categoryPos = revised.indexOf('id="training-block-category-filter"');
    const statusDetailsPos = revised.indexOf('<details class="training-block-extra-filters">');
    assert.ok(groupPos > 0 && categoryPos > groupPos && statusDetailsPos > categoryPos);
    assert.ok(revised.includes('<option value="clubwide">Generell gültig</option>'));
    assert.ok(revised.includes('class="training-block-filter-search"'));
    assert.ok(revised.includes('.training-block-filter-search { grid-column: 1 / -1; }'));
    assert.ok(revised.includes('const advancedCount = Number(status !== "active");'));
    // Important: group and category queries are exactly the same predicates as before.
    assert.ok(revised.includes('!block.revision.audienceIds.includes(audience)'));
    assert.ok(revised.includes('block.revision.category !== category'));
    assert.ok(revised.includes('trainingBlockElements.filterReset?.addEventListener("click", resetTrainingBlockFilters)'));
  });
  it("runs guarded database preflight inside the already-installed immutable T19 tree", async () => {
    const workflow = await readFile(new URL("../.github/workflows/ulc-linz-t19-protected-stage-release.yml", import.meta.url), "utf8");
    const start = workflow.indexOf("      - name: Check real Stage schema, exact application role and essential protection (read only)");
    const end = workflow.indexOf("\n      - name:",start+12);
    assert.ok(start >= 0 && end > start);
    const step = workflow.slice(start,end);
    assert.match(step, /set -euo pipefail\n\s+# Dependencies are installed ONLY in this pinned T19 build worktree\.\n\s+cd "\$BUILD_ROOT"\n\s+node --input-type=module/);
    assert.match(step, /createPostgresDatabase/);
    assert.doesNotMatch(step, /CLOUDFLARE_API_WRITE_TOKEN|PRODUCTION_DATABASE_URL/);
  });
  it("verifies TESTVERSION in /app.js rather than falsely requiring it in HTML", async () => {
    const workflow = await readFile(new URL("../.github/workflows/ulc-linz-t19-protected-stage-release.yml", import.meta.url), "utf8");
    const uiSource = await readFile(new URL("../apps/ulc-linz/worker/ui.ts", import.meta.url), "utf8");
    const indicatorSource = await readFile(new URL("../apps/ulc-linz/worker/environment-indicator-ui.ts", import.meta.url), "utf8");
    assert.match(uiSource, /\$\{ULC_ENVIRONMENT_HTML\}/);
    assert.match(uiSource, /\$\{ULC_ENVIRONMENT_SCRIPT\}/);
    assert.match(uiSource, /if \(pathname === "\/app\.js"\)/);
    assert.match(indicatorSource, /message\.textContent = "Separate Testumgebung/);
    const start = workflow.indexOf("      - name: Verify Stage HTML and JS separately");
    assert.ok(start >= 0);
    const step = workflow.slice(start);
    assert.match(step, /if: inputs\.mode == 'deploy' \|\| inputs\.mode == 'verify'/);
    assert.match(step, /\$STAGE_ORIGIN\/app\.js/);
    assert.match(step, /grep -F 'id="ulc-environment-indicator"' "\$page"/);
    assert.match(step, /grep -F 'label\.textContent = "TESTVERSION"' "\$script"/);
    assert.match(step, /grep -F 'message\.textContent = "Separate Testumgebung' "\$script"/);
    assert.doesNotMatch(step, /grep -F 'Separate Testumgebung' "\$page"/);
    assert.match(step, /diff -q "\$RUNNER_TEMP\/production-version-before\.txt" "\$RUNNER_TEMP\/production-version-after\.txt"/);
    assert.match(workflow, /verify\) test "\$CONFIRMATION" = VERIFY-ULC-T22-STAGE/);
    assert.match(workflow, /- verify/);
    const deployStart = workflow.indexOf("      - name: Deploy reviewed T20/T21/T22 UI only to isolated Stage Worker");
    assert.ok(deployStart >= 0, "required Stage-only deploy step missing");
    const deployStep = workflow.slice(deployStart);
    assert.match(deployStep, /if: inputs\.mode == 'deploy'/);
    assert.ok(!deployStep.includes("--name appbasis-ulc-linz-production"));
  });
  it("refuses cross-Worker/cross-database config, preserves exact stage flags",()=>{
    const cfg=renderUlcT19StageConfig({
      applicationHyperdriveId:"stage-application-123",
      securityHyperdriveId:"stage-security-456",buildSha:SHA,
    });
    assert.equal(cfg.name,STAGING_WORKER);
    assert.equal(cfg.main,"./worker/production-protected.ts");
    assert.equal(cfg.vars.APPBASIS_BASE_URL,STAGING_URL);
    assert.equal(cfg.vars.APPBASIS_REGISTRATION_CALENDAR_V17,STAGING_CALENDAR_MARKER);
    assert.equal(cfg.vars.APPBASIS_RUNTIME_ENVIRONMENT,"generated-preview-ulc-linz");
    assert.equal(cfg.vars.APPBASIS_GENERATED_APP_ID,"ulc-linz");
    assert.equal(cfg.vars.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD,"disabled");
    assert.equal(cfg.vars.APPBASIS_BUILD_SHA,SHA);
    assert.equal(cfg.workers_dev,true);
    assert.equal(cfg.preview_urls,false);
    assert.equal(cfg.keep_vars,true);
    assert.equal(cfg.r2_buckets,undefined);
    assert.equal(cfg.hyperdrive.length,2);
    assert.notEqual(cfg.hyperdrive[0].id,cfg.hyperdrive[1].id);
    assert.equal(cfg.secrets.required.length,1);
    assert.throws(()=>renderUlcT19StageConfig({
      applicationHyperdriveId:"same",securityHyperdriveId:"same",buildSha:SHA,
    }),/denied/);
    assert.throws(()=>renderUlcT19StageConfig({
      applicationHyperdriveId:"a",securityHyperdriveId:"b",buildSha:"bad",
    }),/denied/);
  });
});
