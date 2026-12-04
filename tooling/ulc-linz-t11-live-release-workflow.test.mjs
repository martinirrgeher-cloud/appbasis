import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const y=readFileSync(new URL("../.github/workflows/ulc-linz-t11-live-documentation-release.yml",import.meta.url),"utf8");
test("manual main-only dedicated B/C workflow requires first-attempt exact head and intent",()=>{
 for(const a of ["workflow_dispatch:","if: github.ref == 'refs/heads/main'",
  "expected_head_sha:","$EXPECTED_HEAD_SHA","$GITHUB_SHA","test \"$GITHUB_RUN_ATTEMPT\" = 1",
  "CHECK-ULC-T11-LIVE","DEPLOY-ULC-T11-LIVE","RESUME-ULC-T11-LIVE","fetch-depth: 0",
  "ulc-linz-t11-live-release.mjs plan","ulc-linz-t11-live-release.mjs source",
  "ulc-linz-t11-live-release.mjs state preflight",
  "phase=uploaded","ulc-linz-t11-live-release.mjs state \"$phase\"",
  "ulc-linz-t11-live-release.mjs state deployed"])assert.ok(y.includes(a),a);
 assert.doesNotMatch(y,/m6-ulc-production-runtime-refresh-config\.yml|m6-ulc-private-production-refresh-deploy\.yml|ulc-linz-standard-release\.mjs/);
});
test("no provider mutation before read-only preflight and version/binding checks",()=>{
 const pre=y.split("      - name: Upload only one new version without deploying it")[0];
 assert.ok(pre.includes("if: inputs.mode == 'preflight'"));
 assert.ok(!pre.includes("pnpm exec wrangler versions upload"));
 assert.ok(!pre.includes("pnpm exec wrangler versions deploy"));
 const upload=y.split("      - name: Upload only one new version without deploying it")[1]
 ?.split("      - name: Confirm upload did not change live traffic or pilot access")[0];
 const deploy=y.split("      - name: Deploy ONLY the separately verified uploaded version to 100 percent")[1]
 ?.split("      - name: Independently verify live Worker")[0];
 assert.ok(upload?.includes("if: inputs.mode == 'deploy'"));
 assert.ok(deploy?.includes("if: inputs.mode == 'deploy' || inputs.mode == 'resume'"));
 assert.ok(upload?.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
 assert.ok(deploy?.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
 assert.ok(deploy?.includes('pnpm exec wrangler versions deploy "$NEW_VERSION@100%"'));
 assert.ok(y.includes('jq -e --arg sha "$GITHUB_SHA"'));
});
test("preserves existing live workers.dev, security, Hyperdrive bindings, and no DB writes",()=>{
 for(const s of ["environment: m4-dr","group: m6-ulc-production-runtime-config",
  "config.workers_dev=true","config.preview_urls !== false","config.keep_vars !== true",
  "node tooling/ulc-linz-m6-private-runtime-refresh.mjs binding-ids",
  "--experimental-provision=false --experimental-auto-create=false",
  "PILOT_ORIGIN_FINGERPRINT","AUTH_SECRET_FINGERPRINT"])
  assert.ok(y.includes(s),s);
 assert.doesNotMatch(y,/ALTER TABLE|DROP TABLE|neon-api|m6-ulc-production-runtime-refresh|wrangler secret put|TARGET_UI_BLOB/);
});

test("resuming uploaded T11 is fail-closed, does not upload again, and repairs RELEASE_ID shell scope",()=>{
 assert.ok(y.includes("RELEASE_ID: t11-documentation-20261204"));
 assert.ok(y.includes("RELEASE_MODE: ${{ inputs.mode }}"));
 assert.ok(y.includes("RESUME-ULC-T11-LIVE"));
 assert.ok(y.includes('state resume'));
 assert.ok(y.includes('state "$phase"'));
 const resumeRead=y.split("      - name: Require pinned live version and unchanged ingress at 100 percent")[1]
   ?.split("      - name: Record read-only preflight result")[0];
 assert.ok(resumeRead?.includes("target_version="));
 assert.ok(resumeRead?.includes("Revalidate exact previously uploaded T11 version and bindings for safe resume"));
 assert.ok(resumeRead?.includes("resume-binding-ids.json"));
 const upload=y.split("      - name: Upload only one new version without deploying it")[1]
   ?.split("      - name: Confirm upload did not change live traffic or pilot access")[0];
 assert.ok(upload?.includes("if: inputs.mode == 'deploy'"));
 assert.ok(!upload?.includes("inputs.mode == 'resume'"));
 const gate=y.split("      - name: Confirm upload did not change live traffic or pilot access")[1]
   ?.split("      - name: Deploy ONLY the separately verified uploaded version to 100 percent")[0];
 assert.ok(gate?.includes("if: inputs.mode == 'deploy' || inputs.mode == 'resume'"));
 assert.ok(gate?.includes("Require unchanged main immediately before exact version deploy"));
 assert.ok(y.includes("if test \"$RELEASE_MODE\" = resume; then phase=resumed; fi"));
});
