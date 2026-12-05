import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const y=readFileSync(new URL("../.github/workflows/ulc-linz-t16-mobile-attendance-release.yml",import.meta.url),"utf8");
const step=(name,until)=>{
 const i=y.indexOf("      - name: "+name);
 assert.ok(i>=0,"missing step "+name);
 const j=until?y.indexOf("      - name: "+until,i+8):y.length;
 assert.ok(j>i,"step ordering drift "+name);
 return y.slice(i,j);
};
test("T16 manual exact-head main-only first attempt with explicit intent; not a generic deploy",()=>{
 for(const token of [
  "workflow_dispatch:","if: github.ref == 'refs/heads/main'",
  "expected_head_sha:","$EXPECTED_HEAD_SHA","$GITHUB_SHA",
  'test "$GITHUB_RUN_ATTEMPT" = 1',
  "CHECK-ULC-T16-UX","DEPLOY-ULC-T16-UX","RESUME-ULC-T16-UX",
  "fetch-depth: 0","environment: m4-dr",
  "group: m6-ulc-production-runtime-config",
 ]) assert.ok(y.includes(token),token);
 assert.doesNotMatch(y,/push:|pull_request:|schedule:/);
});
test("T16 preserves exact T15 live source plus two byte-pinned UI runtime files",()=>{
 const build=step("Rebuild exact live T15 plus ONLY two pinned attendance UI files",
  "Install pinned toolchain");
 for(const token of [
   "ulc-linz-t16-mobile-ux-release.mjs manifest",
   "ulc-linz-t16-mobile-ux-release.mjs source",
   "filesCopied == 36",
   "t15LivePreserved == true",
   "correctedRuntimeFiles == 2",
   "regressionTests == 3",
   "reviewedFiles == 5",
   "databaseMigrations == 0",
   "unreviewedRuntimeFiles == 0",
 ]) assert.ok(build.includes(token),token);
 const check=step("Typecheck and regress T16 mobile UX, T15 calendar, rights, documentation and logout",
  "Validate production secrets and derive fingerprints");
 for(const token of [
   "test/attendance-mobile-ux.test.ts","test/emergency-contact-g03.test.ts",
   "test/t15-production-calendar-admission.test.ts","test/production-protected.test.ts",
   "test/registration-calendar-activation.test.ts","test/registration-calendar-http.test.ts",
   "test/shared-group-calendar-weekdays-ui.test.ts","test/attendance-calendar.test.ts",
   "test/kids-training-calendar-navigation.test.ts","test/worker.test.ts",
   "test/user-admin-invitations-ui.test.ts","test/user-admin-access-roles.test.ts",
   "test/permission-independent-signout-ui.test.ts","test/training-documentation-group-scope.test.ts",
   "typecheck",
 ]) assert.ok(check.includes(token),token);
});
test("preflight and binding guard run before any upload, registration table writes or traffic switch",()=>{
 const beforeUpload=y.split("      - name: Upload only one new version without deploying it")[0];
 for(const token of [
   "ulc-linz-t16-mobile-ux-release.mjs state",
   "EXPECTED_BASE_VERSION=",
   "ulc-linz-m6-private-runtime-refresh.mjs binding-ids",
   "config.workers_dev=true",
   "config.preview_urls !== false",
   "config.keep_vars !== true",
   "PILOT_ORIGIN_FINGERPRINT",
   "AUTH_SECRET_FINGERPRINT",
 ]) assert.ok(beforeUpload.includes(token),token);
 assert.doesNotMatch(beforeUpload,
  /pnpm exec wrangler versions upload|pnpm exec wrangler versions deploy|wrangler secret put|ALTER TABLE|DROP TABLE|INSERT INTO ulc_linz_registration_calendar/);
});
test("upload one version only in deploy mode and check identical binding IDs before 100% switch",()=>{
 const upload=step("Upload only one new version without deploying it",
                    "Confirm upload did not change live traffic or pilot access");
 assert.ok(upload.includes("if: inputs.mode == 'deploy'"));
 assert.ok(upload.includes("wrangler versions upload"));
 assert.ok(upload.includes("--experimental-provision=false --experimental-auto-create=false"));
 assert.ok(!upload.includes("inputs.mode == 'resume'"));
 const beforeDeploy=step("Confirm upload did not change live traffic or pilot access",
 "Require unchanged main immediately before exact version deploy");
 for(const token of [
  "ulc-linz-t16-mobile-ux-release.mjs state",
  "new-binding-ids.json",
  "'.applicationHyperdriveId == $app and .securityLogHyperdriveId == $security'",
 ]) assert.ok(beforeDeploy.includes(token),token);
 const deploy=step("Deploy ONLY the separately verified uploaded version to 100 percent",
                    "Independently verify live Worker");
 assert.ok(deploy.includes("if: inputs.mode == 'deploy' || inputs.mode == 'resume'"));
 assert.ok(deploy.includes('pnpm exec wrangler versions deploy "$NEW_VERSION@100%"'));
 assert.ok(deploy.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
 const post=step("Independently verify live Worker, no added domains, and 100 percent exact version");
 assert.ok(post.includes("ulc-linz-t16-mobile-ux-release.mjs state"));
 assert.ok(post.includes('phase=deployed'));
 assert.ok(post.includes("actual-binding-ids.json"));
 assert.ok(post.includes('"$PILOT_BASE_URL/datenschutz"'));
 assert.ok(post.includes('anonymous_status'));
 assert.ok(post.includes('registration-calendar?groupId=unassigned-calendar-smoke'));
 assert.ok(post.includes('401|403)'));
});
test("no old one-shot T11/T13/T14 deploy, database migration, secret writes or generic standard release",()=>{
 assert.doesNotMatch(y,/m6-ulc-production-runtime-refresh-config\.yml|m6-ulc-private-production-refresh-deploy\.yml/);
 assert.doesNotMatch(y,/ulc-linz-t11-live-release\.mjs (plan|source|state)/);
 assert.doesNotMatch(y,/ulc-linz-t13-ui-release\.mjs (plan|source|state)/);
 assert.doesNotMatch(y,/ulc-linz-t14-calendar-release\.mjs (manifest|source|state)/);
 assert.doesNotMatch(y,/neon-api|migrations apply|DATABASE_URL.*psql|wrangler secret put|pnpm exec wrangler deploy/);
});
