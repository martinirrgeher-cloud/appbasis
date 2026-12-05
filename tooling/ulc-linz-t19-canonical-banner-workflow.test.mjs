import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const y=readFileSync(new URL("../.github/workflows/ulc-linz-t19-canonical-production-banner-release.yml",import.meta.url),"utf8");
const step=(name,until)=>{
 const i=y.indexOf("      - name: "+name);
 assert.ok(i>=0,"missing step "+name);
 const j=until?y.indexOf("      - name: "+until,i+8):y.length;
 assert.ok(j>i,"step ordering drift "+name);
 return y.slice(i,j);
};
test("T19 manual exact-head main-only first attempt with explicit intent; not a generic deploy",()=>{
 for(const token of [
  "workflow_dispatch:","if: github.ref == 'refs/heads/main'",
  "expected_head_sha:","$EXPECTED_HEAD_SHA","$GITHUB_SHA",
  'test "$GITHUB_RUN_ATTEMPT" = 1',
  "CHECK-ULC-T19-BANNER","DEPLOY-ULC-T19-BANNER","RESUME-ULC-T19-BANNER",
  "fetch-depth: 0","environment: m4-dr",
  "group: m6-ulc-production-runtime-config",
 ]) assert.ok(y.includes(token),token);
 assert.doesNotMatch(y,/push:|pull_request:|schedule:/);
});
test("T19 preserves exact T18 live source with only the reviewed environment marker and test",()=>{
 const build=step("Rebuild exact live T18 plus ONLY reviewed production environment indicator",
  "Install pinned toolchain");
 for(const token of [
   "ulc-linz-t19-canonical-banner-release.mjs manifest",
   "ulc-linz-t19-canonical-banner-release.mjs source",
   "filesCopied == 46",
   "t18LivePreserved == true",
   "correctedRuntimeFiles == 2",
   "regressionTests == 1",
   "reviewedFiles == 4",
   "supportingFiles == 1",
   "reviewedEnvSource == \"851f2c8a3c820927aa40bec30350bda073f27953\"",
   "databaseMigrations == 0",
   "unreviewedRuntimeFiles == 0",
 ]) assert.ok(build.includes(token),token);
 const check=step("Typecheck and regress T19 production banner, T18 user list, T17 privacy, T16 UX, calendar, rights and logout",
  "Validate production secrets and derive fingerprints");
 for(const token of [
   "test/environment-indicator-ui.test.ts",
   "test/technical-admin-list-live.test.ts",
   "test/privacy-notice-login-link.test.ts",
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
   "ulc-linz-t19-canonical-banner-release.mjs state",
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
  "ulc-linz-t19-canonical-banner-release.mjs state",
  "new-binding-ids.json",
  "'.applicationHyperdriveId == $app and .securityLogHyperdriveId == $security'",
 ]) assert.ok(beforeDeploy.includes(token),token);
 const deploy=step("Deploy ONLY the separately verified uploaded version to 100 percent",
                    "Independently verify live Worker");
 assert.ok(deploy.includes("if: inputs.mode == 'deploy' || inputs.mode == 'resume'"));
 assert.ok(deploy.includes('pnpm exec wrangler versions deploy "$NEW_VERSION@100%"'));
 assert.ok(deploy.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
 const post=step("Independently verify live Worker, no added domains, and 100 percent exact version");
 assert.ok(post.includes("ulc-linz-t19-canonical-banner-release.mjs state"));
 assert.ok(post.includes('phase=deployed'));
 assert.ok(post.includes("actual-binding-ids.json"));
 assert.ok(post.includes('"$PILOT_BASE_URL/datenschutz"'));
 assert.ok(post.includes('"$PILOT_BASE_URL/"'));
 assert.ok(post.includes('id="login-form"'));
 assert.ok(post.includes('href="/datenschutz"'));
 assert.ok(post.includes('id="ulc-environment-indicator"'));
 assert.ok(post.includes('appbasis-ulc-linz-production.martin-irrgeher.workers.dev'));
 assert.ok(post.includes("Stand: 5. Dezember 2026."));
 assert.ok(post.includes("Old T17 mail-delivery promise regressed after T19 deployment"));
 assert.ok(post.includes("Personen ohne eigenen App-Zugang"));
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
