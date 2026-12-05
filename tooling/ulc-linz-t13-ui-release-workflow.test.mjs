import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const y=readFileSync(new URL("../.github/workflows/ulc-linz-t13-ui-corrections-release.yml",import.meta.url),"utf8");
const step=(name,until)=> {
 const a=y.indexOf("      - name: "+name);
 assert.ok(a>=0,"missing step "+name);
 const b=until?y.indexOf("      - name: "+until,a+5):y.length;
 assert.ok(b>a,"wrong step order "+name);
 return y.slice(a,b);
};
test("T13 is manual main-only, exact SHA, explicit operator intent and first-attempt gated",()=>{
 for(const token of [
  "workflow_dispatch:","if: github.ref == 'refs/heads/main'",
  "expected_head_sha:","$EXPECTED_HEAD_SHA","$GITHUB_SHA",
  'test "$GITHUB_RUN_ATTEMPT" = 1',
  "CHECK-ULC-T13-UI","DEPLOY-ULC-T13-UI","RESUME-ULC-T13-UI",
  "fetch-depth: 0","environment: m4-dr",
  "group: m6-ulc-production-runtime-config"
 ])assert.ok(y.includes(token),token);
 assert.doesNotMatch(y,/push:|pull_request:|schedule:/);
});
test("T13 sources include only reviewed T11 code plus exactly two PR-767 UI files",()=>{
 const build=step("Build exact T11 live source and only two reviewed UI corrections from PR 767",
                  "Install pinned toolchain");
 for(const x of [
  "tooling/ulc-linz-t13-ui-release.mjs manifest",
  "tooling/ulc-linz-t13-ui-release.mjs source",
  "filesCopied == 25","originalT11Preserved == true",
  "followUpRuntimeFiles == 2","followUpTests == 2",
 ])assert.ok(build.includes(x),x);
 const check=step("Typecheck and regress unchanged T11, login, trainer picker, attendance labels and capability isolation",
                  "Validate production secrets and derive fingerprints");
 for(const x of ["test/worker.test.ts","test/training-documentation-group-scope.test.ts",
  "test/permission-independent-signout-ui.test.ts",
  "test/user-admin-invitations-ui.test.ts","test/user-admin-access-roles.test.ts",
  "typecheck"])assert.ok(check.includes(x),x);
});
test("cloudflare mutation cannot happen before exact old 100-percent-live and binding preflight",()=>{
 const pre=y.split("      - name: Upload only one new version without deploying it")[0];
 for(const x of [
  "ulc-linz-t13-ui-release.mjs state",
  "PREVIOUS_VERSION=","EXPECTED_BASE_VERSION=",
  "ulc-linz-m6-private-runtime-refresh.mjs binding-ids",
  'config.workers_dev=true', 'config.preview_urls !== false',
  'config.keep_vars !== true','CLOUDFLARE_API_TOKEN',
  "PILOT_ORIGIN_FINGERPRINT","AUTH_SECRET_FINGERPRINT",
 ])assert.ok(pre.includes(x),x);
 assert.doesNotMatch(pre,/pnpm exec wrangler versions upload|pnpm exec wrangler versions deploy|wrangler secret put|ALTER TABLE|DROP TABLE/);
});
test("one upload only in deploy mode, zero uploads in preflight/resume, exact version deploy",()=>{
 const upload=step("Upload only one new version without deploying it",
                    "Confirm upload did not change live traffic or pilot access");
 assert.ok(upload.includes("if: inputs.mode == 'deploy'"));
 assert.ok(upload.includes("wrangler versions upload"));
 assert.ok(!upload.includes("inputs.mode == 'resume'"));
 assert.ok(upload.includes("--experimental-provision=false --experimental-auto-create=false"));
 assert.ok(upload.includes("ulc-linz-production-runtime-v1"));
 const gate=step("Confirm upload did not change live traffic or pilot access",
                 "Require unchanged main immediately before exact version deploy");
 for(const x of ["ulc-linz-t13-ui-release.mjs state",
  'binding-ids "$RUNNER_TEMP/new-version.json"',
  "'.applicationHyperdriveId == $app and .securityLogHyperdriveId == $security'"])
   assert.ok(gate.includes(x),x);
 const deploy=step("Deploy ONLY the separately verified uploaded version to 100 percent",
                    "Independently verify live Worker");
 assert.ok(deploy.includes("if: inputs.mode == 'deploy' || inputs.mode == 'resume'"));
 assert.ok(deploy.includes('pnpm exec wrangler versions deploy "$NEW_VERSION@100%"'));
 assert.ok(deploy.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
 const post=step("Independently verify live Worker, no added domains, and 100 percent exact version");
 assert.ok(post.includes("ulc-linz-t13-ui-release.mjs state"));
 assert.ok(post.includes('phase=deployed'));
 assert.ok(post.includes("actual-binding-ids.json"));
 assert.ok(post.includes('"$PILOT_BASE_URL/datenschutz"'));
});
test("no old one-shot T11 restart or generic full-main release",()=>{
 assert.doesNotMatch(y,/m6-ulc-production-runtime-refresh-config\.yml|m6-ulc-private-production-refresh-deploy\.yml/);
 assert.doesNotMatch(y,/ulc-linz-t11-live-release\.mjs (plan|source|state)/);
 assert.doesNotMatch(y,/neon-api|migrations apply|DATABASE_URL.*psql|wrangler secret put/);
});
