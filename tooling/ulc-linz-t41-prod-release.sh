#!/usr/bin/env bash
# T41: explicit operator-only, one-shot production bridge -> signed SQL -> FULL Worker.
# Never run this script from source PR checks. No Stage/Neon user-data copies.
set -euo pipefail
cd "$GITHUB_WORKSPACE"

TARGET=appbasis-ulc-linz-production
STAGE=appbasis-ulc-linz
PROD_URL=https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev
STAGE_URL=https://appbasis-ulc-linz.martin-irrgeher.workers.dev
T40_LIVE_VERSION=924f4b14-8e79-4aaa-b180-1bdcfbd51c33
T43_SOURCE_SHA=866ec6d2e9a3505a1326dd28a7179edcdda69c8e
T29_SQL_BLOB=0b0a26eeae159cc576af298ba04eefad01d6d9ce
DATA="$RUNNER_TEMP/t41-release-state"
CF_API="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID"
mkdir -p "$DATA"

stop(){ echo "T41 STOP: $*" >&2; exit 1; }
cf_get(){
  curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 30 \
    --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$1" > "$2"
}
gh_get(){
  curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 30 \
    --header "Authorization: Bearer $GH_TOKEN" "$1" > "$2"
}
main_fence(){
  gh_get "https://api.github.com/repos/$GITHUB_REPOSITORY/branches/main" "$DATA/main.json"
  jq -e --arg sha "$GITHUB_SHA" '.commit.sha==$sha' "$DATA/main.json" >/dev/null ||
    stop "main changed after operator GO"
}
traffic(){
  cf_get "$CF_API/workers/scripts/$1/deployments" "$2"
  jq -e '.success==true and (.result.deployments[0].versions | length)==1
    and .result.deployments[0].versions[0].percentage==100' "$2" >/dev/null ||
    stop "$1 not on one version at exactly 100 percent"
}
version(){ jq -er '.result.deployments[0].versions[0].version_id' "$1"; }
hyperdrive_fence(){
  # Hyperdrive origin can be edited in place without moving Worker version:
  # prevent a post-preflight endpoint redirect before Bridge/SQL/Full writes.
  test -s "$DATA/app-hyperdrive.json" && test -s "$DATA/security-log-hyperdrive.json" &&
    test -s "$DATA/binding-ids.json" || stop "verified Production Hyperdrive baseline missing"
  local app_id log_id
  app_id="$(jq -er '.applicationHyperdriveId' "$DATA/binding-ids.json")"
  log_id="$(jq -er '.securityLogHyperdriveId' "$DATA/binding-ids.json")"
  cf_get "$CF_API/hyperdrive/configs/$app_id" "$DATA/current-app-hyperdrive.json"
  cf_get "$CF_API/hyperdrive/configs/$log_id" "$DATA/current-security-log-hyperdrive.json"
  node --input-type=module <<'NODE'
import {readFile} from "node:fs/promises";
const dir=process.env.RUNNER_TEMP+"/t41-release-state/";
const read=async n=>JSON.parse(await readFile(dir+n+".json","utf8"));
function contract(raw){
 if(raw?.success!==true||!raw.result?.origin||!raw.result?.caching)
  throw Error("T41 STOP: Hyperdrive readback missing");
 const {id,name,origin,caching}=raw.result;
 return {id,name,scheme:origin.scheme,host:origin.host,port:Number(origin.port??5432),
  database:origin.database,user:origin.user,cachingDisabled:caching.disabled};
}
for(const [before,now] of [
 ["app-hyperdrive","current-app-hyperdrive"],
 ["security-log-hyperdrive","current-security-log-hyperdrive"],
]){
 if(JSON.stringify(contract(await read(before)))!==JSON.stringify(contract(await read(now))))
  throw Error("T41 STOP: Live Production Hyperdrive binding origin/config drifted after preflight");
}
NODE
}
fence(){
  main_fence
  traffic "$TARGET" "$DATA/prod-current.json"
  traffic "$STAGE" "$DATA/stage-current.json"
  test "$(version "$DATA/prod-current.json")" = "$1" || stop "PROD live version drift"
  test "$(version "$DATA/stage-current.json")" = "$(cat "$DATA/stage-version-id")" ||
    stop "TESTVERSION changed"
  hyperdrive_fence
}
check_backup(){
  [[ "$BACKUP_RUN_ID" =~ ^[0-9]{6,15}$ ]] || stop "backup run ID invalid"
  gh_get "https://api.github.com/repos/$GITHUB_REPOSITORY/actions/runs/$BACKUP_RUN_ID" "$DATA/backup-run.json"
  # K2 workflow_dispatch apply=false is success but uploads NOTHING.
  # Require step-level proof of an actual encrypted R2 upload or a verified object.
  gh_get "https://api.github.com/repos/$GITHUB_REPOSITORY/actions/runs/$BACKUP_RUN_ID/jobs?per_page=100&page=1" \
    "$DATA/backup-jobs.json"
  node --input-type=module <<'NODE'
import {readFile} from "node:fs/promises";
import {verifyT41EncryptedBackupJobs} from "./tooling/ulc-linz-t41-production-evidence.mjs";
const dir=process.env.RUNNER_TEMP+"/t41-release-state/";
const run=JSON.parse(await readFile(dir+"backup-run.json","utf8"));
const jobs=JSON.parse(await readFile(dir+"backup-jobs.json","utf8"));
const proof=verifyT41EncryptedBackupJobs({run,jobs});
console.log("T41 encrypted K2 backup actual EU-R2 evidence PASS ("+proof.evidence+"); not apply=false.");
NODE
}
read_prod_db(){
  node --input-type=module <<'NODE'
import {createPostgresDatabase} from "./packages/database/src/node-runtime.mjs";
const db=createPostgresDatabase(process.env.ULC_LINZ_PRODUCTION_DATABASE_URL);
try {
 const r=(await db.client.begin(async tx=>{
  await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
  return tx.unsafe([
   "SELECT current_database() AS database_name,current_user AS role_name,",
   "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,",
   "to_regclass('public.ulc_linz_exercise_option') IS NOT NULL AS options_present,",
   "(SELECT count(*)::int FROM public.appbasis_exercise_catalog_item) AS standard_count,",
   "(SELECT count(*)::int FROM public.ulc_linz_exercise_catalog_item) AS legacy_count,",
   "(SELECT md5(coalesce(string_agg(id::text,'|' ORDER BY id::text),''))",
   " FROM public.appbasis_exercise_catalog_item) AS standard_id_fingerprint,",
   "(SELECT md5(coalesce(string_agg(id::text,'|' ORDER BY id::text),''))",
   " FROM public.ulc_linz_exercise_catalog_item) AS legacy_id_fingerprint,",
   "has_table_privilege(current_user,'public.ulc_linz_exercise_catalog_item','UPDATE') AS a,",
   "has_table_privilege(current_user,'public.appbasis_exercise_catalog_item','UPDATE') AS b,",
   "has_table_privilege(current_user,'public.ulc_linz_exercise_parameter','UPDATE') AS c,",
   "has_table_privilege(current_user,'public.appbasis_exercise_catalog_parameter','UPDATE') AS d",
  ].join(" "));
 }))[0];
 if(!r||r.database_name!=="neondb"||r.role_name!=="ulc_linz_application"||
  !r.a||!r.b||!r.c||!r.d)throw Error("T41 STOP: wrong Production app role/catalog ACL");
 console.log(JSON.stringify(r));
}finally{await db.client.end().catch(()=>{});}
NODE
}
check_credential_contract(){
  for key in CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_TOKEN CLOUDFLARE_API_WRITE_TOKEN \
    ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET ULC_LINZ_PRODUCTION_DATABASE_URL \
    ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL; do
    # Under set -e, a failing printenv in command substitution exits silently
    # before the explicit STOP below. Use safe indirect expansion instead.
    value="${!key-}"
    test -n "$value" || stop "missing protected environment credential $key"
    echo "::add-mask::$value"
  done
  node --input-type=module <<'NODE'
import {verifyT41ExactProductionUrls} from "./tooling/ulc-linz-t41-production-evidence.mjs";
const proof=verifyT41ExactProductionUrls({
 applicationUrl:process.env.ULC_LINZ_PRODUCTION_DATABASE_URL,
 migrationUrl:process.env.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL,
 securityLogUrl:process.env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL,
});
if(!proof.exactProductionOriginVerified)throw Error("T41 STOP: wrong Production Neon origin");
const s=process.env.ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET;
if(!s||s.length<32||s.trim()!==s)throw Error("T41 STOP: invalid live auth secret");
// Exact non-secret HMAC from successful T40 release #47865346679.
// Refuse to rotate real user sessions as a side effect of the catalog release.
const {createHmac}=await import("node:crypto");
const fp=createHmac("sha256",s)
 .update("appbasis:ulc-linz:production:better-auth-secret:v1").digest("hex");
if(fp!=="0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100")
 throw Error("T41 STOP: current Production auth secret does not match signed T40");

NODE
}

check_immutable_bindings(){
  node --input-type=module - "$DATA/prod-original.json" "$1" <<'NODE'
import {readFile} from "node:fs/promises";
const original=JSON.parse(await readFile(process.argv[2],"utf8"));
const uploaded=JSON.parse(await readFile(process.argv[3],"utf8"));
const normalized=x=>{
 if(x?.success!==true||!Array.isArray(x?.result?.resources?.bindings))
  throw Error("T41 STOP: incomplete version bindings");
 return x.result.resources.bindings.map(b=>({
  name:b.name,type:b.type,
  id:b.type==="hyperdrive"?b.id:null,
  text:b.type==="plain_text"&&b.name!=="APPBASIS_BUILD_SHA"?b.text:null,
 })).sort((a,b)=>a.name.localeCompare(b.name));
};
const old=normalized(original),next=normalized(uploaded);
if(JSON.stringify(old)!==JSON.stringify(next))
 throw Error("T41 STOP: Production auth, hyperdrive, routing or retained vars changed");
if(next.filter(x=>x.name==="BETTER_AUTH_SECRET"&&x.type==="secret_text").length!==1)
 throw Error("T41 STOP: Better-Auth secret binding lost");
NODE
}
upload_candidate(){
  local kind="$1" root="$2"
  # Upload does NOT move production traffic.
  (
    set -euo pipefail
    local tmp
    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    SECRET_FILE="$tmp/production-auth.json" node --input-type=module <<'NODE'
import {writeFile} from "node:fs/promises";
const auth=process.env.ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET;
if(!auth||auth.length<32||auth.trim()!==auth)
 throw Error("T41 STOP: production auth secret missing or malformed");
await writeFile(process.env.SECRET_FILE,JSON.stringify({BETTER_AUTH_SECRET:auth})+"\n",
 {flag:"wx",mode:0o600});
NODE
    cd "$root/apps/reference"
    WRANGLER_OUTPUT_FILE_PATH="$tmp/upload.json" CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN" \
      pnpm exec wrangler versions upload --cwd ../ulc-linz \
      --config wrangler.t41-production.generated.json --name appbasis-ulc-linz-production \
      --secrets-file "$tmp/production-auth.json" --strict \
      --tag "ulc-linz-t41-$kind" \
      --message "T41 $kind authorized full cutover $GITHUB_SHA" \
      --experimental-provision=false --experimental-auto-create=false
    new="$(jq -er 'select(.type=="version-upload") | .version_id' "$tmp/upload.json" | tail -n 1)"
    test -n "$new" || stop "Wrangler did not provide uploaded version"
    printf '%s\n' "$new" > "$DATA/$kind-version-id"
  )
  local vid
  vid="$(cat "$DATA/$kind-version-id")"
  test -n "$vid" || stop "Uploaded version missing"
  cf_get "$CF_API/workers/scripts/$TARGET/versions/$vid" "$DATA/$kind-version.json"
  check_immutable_bindings "$DATA/$kind-version.json"
}
deploy_checked(){
  local kind="$1" root="$2" vid="$3"
  test "$TARGET" = appbasis-ulc-linz-production || stop "wrong production Worker"
  (
    cd "$root/apps/reference"
    CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN" \
      pnpm exec wrangler versions deploy "$vid@100%" \
      --name appbasis-ulc-linz-production \
      --message "T41 $kind checked $GITHUB_SHA" \
      --experimental-provision=false --experimental-auto-create=false -y
  )
  local ready=0
  for n in $(seq 1 16); do
    traffic "$TARGET" "$DATA/$kind-after-prod.json"
    if test "$(version "$DATA/$kind-after-prod.json")" = "$vid"; then ready=1;break;fi
    if test "$n" -lt 16; then sleep 2; fi
  done
  test "$ready" = 1 || stop "new Production version not verified @100"
  traffic "$STAGE" "$DATA/$kind-after-stage.json"
  test "$(version "$DATA/$kind-after-stage.json")" = "$(cat "$DATA/stage-version-id")" ||
    stop "TESTVERSION changed in Production cutover"
}
case "$1" in
  preflight)
    test "$GITHUB_REF" = refs/heads/main && test "$GITHUB_RUN_ATTEMPT" = 1 ||
      stop "not first operator dispatch on main"
    test "$CONFIRMATION" = RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER ||
      stop "new Production database + Worker GO missing"
    [[ "$EXPECTED_HEAD_SHA" =~ ^[a-f0-9]{40}$ ]] &&
      test "$EXPECTED_HEAD_SHA" = "$GITHUB_SHA" || stop "operator SHA mismatch"
    test "$RECOVERY_ATTESTATION" = T41-ISOLATED-RECOVERY-REVIEWED ||
      stop "separate Production recovery evidence attestation missing"
    main_fence
    check_credential_contract
    check_backup
    test "$(git hash-object tooling/ulc-linz-t29-exercise-options-migration.sql)" = "$T29_SQL_BLOB" ||
      stop "pinned transactional migration source modified"
    for name in "$TARGET" "$STAGE"; do
      cf_get "$CF_API/workers/workers/$name" "$DATA/worker-$name.json"
      jq -e --arg name "$name" '.success==true and .result.name==$name
        and .result.subdomain.enabled==true and .result.subdomain.previews_enabled==false
        and (.result.references.domains | length)==0' "$DATA/worker-$name.json" >/dev/null ||
        stop "Worker routing drift: $name"
      traffic "$name" "$DATA/before-$name.json"
    done
    test "$(version "$DATA/before-$TARGET.json")" = "$T40_LIVE_VERSION" ||
      stop "current Production is not signed T40 version at 100 percent"
    version "$DATA/before-$STAGE.json" > "$DATA/stage-version-id"
    cf_get "$CF_API/workers/scripts/$STAGE/versions/$(cat "$DATA/stage-version-id")" \
      "$DATA/stage-original.json"
    cf_get "$CF_API/workers/scripts/$TARGET/versions/$T40_LIVE_VERSION" \
      "$DATA/prod-original.json"
    jq -e --arg sha "$T43_SOURCE_SHA" '.success==true and
      ([.result.resources.bindings[] |
        select(.name=="APPBASIS_BUILD_SHA" and .type=="plain_text" and .text==$sha)]|length)==1 and
      ([.result.resources.bindings[] |
        select(.name=="BETTER_AUTH_SECRET" and .type=="secret_text")]|length)==1' \
      "$DATA/stage-original.json" >/dev/null || stop "Stage not the signed T43 v3 import-preview release"
    jq -e '.success==true and
      ([.result.resources.bindings[] |
        select(.name=="BETTER_AUTH_SECRET" and .type=="secret_text")]|length)==1 and
      ([.result.resources.bindings[] |
        select(.name=="APPBASIS_BASE_URL" and .type=="plain_text" and .text=="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev")]|length)==1' \
      "$DATA/prod-original.json" >/dev/null || stop "Production auth or canonical origin drift"
    VERSION_ID="$T40_LIVE_VERSION" \
      node tooling/ulc-linz-m6-private-runtime-refresh.mjs binding-ids \
      "$DATA/prod-original.json" > "$DATA/binding-ids.json"
    app_id="$(jq -er '.applicationHyperdriveId' "$DATA/binding-ids.json")"
    log_id="$(jq -er '.securityLogHyperdriveId' "$DATA/binding-ids.json")"
    test -n "$app_id" && test -n "$log_id" && test "$app_id" != "$log_id" ||
      stop "original Production Hyperdrives invalid"
    echo "::add-mask::$app_id"
    echo "::add-mask::$log_id"
    # Link the actual LIVE T40 Hyperdrive IDs to the EXACT pinned Neon
    # origin and role before any Provider write. Never trust only two SQL URLs.
    cf_get "$CF_API/hyperdrive/configs/$app_id" "$DATA/app-hyperdrive.json"
    cf_get "$CF_API/hyperdrive/configs/$log_id" "$DATA/security-log-hyperdrive.json"
    node --input-type=module <<'NODE'
import {readFile} from "node:fs/promises";
import {verifyT41BoundProductionHyperdrives,verifyT41ExactProductionUrls} from "./tooling/ulc-linz-t41-production-evidence.mjs";
const dir=process.env.RUNNER_TEMP+"/t41-release-state/";
const app=JSON.parse(await readFile(dir+"app-hyperdrive.json","utf8"));
const audit=JSON.parse(await readFile(dir+"security-log-hyperdrive.json","utf8"));
const ids=JSON.parse(await readFile(dir+"binding-ids.json","utf8"));
if(app.success!==true||audit.success!==true)
 throw Error("T41 STOP: bound Production Hyperdrive configs unavailable");
verifyT41ExactProductionUrls({
 applicationUrl:process.env.ULC_LINZ_PRODUCTION_DATABASE_URL,
 migrationUrl:process.env.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL,
 securityLogUrl:process.env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL,
});
verifyT41BoundProductionHyperdrives({
 applicationUrl:process.env.ULC_LINZ_PRODUCTION_DATABASE_URL,
 securityLogUrl:process.env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL,
 applicationHyperdriveId:ids.applicationHyperdriveId,
 securityLogHyperdriveId:ids.securityLogHyperdriveId,
 applicationConfig:app.result,
 securityLogConfig:audit.result,
});
console.log("T41 bound T40 PROD app/audit Hyperdrives both match exact signed Neon Production origin: PASS");
NODE
    printf 'HYPERDRIVE_ID=%s\nSECURITY_LOG_HYPERDRIVE_ID=%s\n' \
      "$app_id" "$log_id" >> "$GITHUB_ENV"
    read_prod_db > "$DATA/database-before.json"
    jq -e '.table_count==69 and .options_present==false' \
      "$DATA/database-before.json" >/dev/null || stop "not original 69-table Production"
    echo "T41 read-only Production/Stage/backup/owner/DB preflight PASS" >> "$GITHUB_STEP_SUMMARY"
    ;;
  build)
    node --test --test-concurrency=1 \
      tooling/ulc-linz-t41-prod-catalog-candidate.test.mjs \
      tooling/ulc-linz-t41-prod-catalog-bridge.test.mjs \
      tooling/ulc-linz-t38-single-sheet-overlay.test.mjs
    node --input-type=module <<'NODE'
import {writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT41ProductionBridge} from "./tooling/ulc-linz-t41-prod-catalog-bridge.mjs";
import {assembleT41CatalogCandidate} from "./tooling/ulc-linz-t41-prod-catalog-candidate.mjs";
import {writeGeneratedProductionWranglerConfig} from "./tooling/generated-production-deploy-config.mjs";
const d=process.env.RUNNER_TEMP+"/t41-release-state";
const ids=JSON.parse(await readFile(d+"/binding-ids.json","utf8"));
const b=await assembleT41ProductionBridge({keepBuild:true});
await writeFile(d+"/bridge-owned.json",JSON.stringify(b),{flag:"wx",mode:0o600});
const f=await assembleT41CatalogCandidate({keepBuild:true});
await writeFile(d+"/full-owned.json",JSON.stringify(f),{flag:"wx",mode:0o600});
for(const root of [b.root,f.productionRoot]){
 const path=join(root,"apps/ulc-linz/wrangler.t41-production.generated.json");
 await writeGeneratedProductionWranglerConfig({
   appId:"ulc-linz",hyperdriveId:ids.applicationHyperdriveId,
   securityLogHyperdriveId:ids.securityLogHyperdriveId,
   baseURL:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
   entrypoint:"./worker/production-protected.ts",outputPath:path,
 });
 const c=JSON.parse(await readFile(path,"utf8"));
 if(c.name!=="appbasis-ulc-linz-production"||c.keep_vars!==true||
    c.preview_urls!==false||c.hyperdrive?.length!==2||c.r2_buckets!==undefined)
   throw Error("T41 STOP: wrong Production Wrangler config");
 c.workers_dev=true; // existing canonical workers.dev Production origin
 await writeFile(path,JSON.stringify(c,null,2)+"\n",{mode:0o600});
}
NODE
    for kind in bridge full; do
      if test "$kind" = bridge; then
        root="$(jq -er '.root' "$DATA/bridge-owned.json")"
        fixture="$GITHUB_WORKSPACE/tooling/fixtures/ulc-linz-t31-bridge-maintenance.test.ts"
        test "$(git hash-object "$fixture")" = 403ef174a05e523e2bca98af52756150eec6ccb2 ||
          stop "reviewed 503-bridge behavior test altered"
        test ! -f "$root/apps/ulc-linz/test/t31-bridge-maintenance.test.ts"
        cp -- "$fixture" "$root/apps/ulc-linz/test/t31-bridge-maintenance.test.ts"
      else
        root="$(jq -er '.productionRoot' "$DATA/full-owned.json")"
        node "$GITHUB_WORKSPACE/tooling/ulc-linz-t30-test-fixture.mjs" "$root"
      fi
      (
        cd "$root"
        pnpm install --frozen-lockfile
        pnpm --filter @appbasis/training-documentation typecheck
        pnpm --filter @appbasis/app-ulc-linz typecheck
        if test "$kind" = bridge; then
          pnpm --filter @appbasis/app-ulc-linz exec vitest run \
            test/t31-bridge-maintenance.test.ts \
            test/environment-indicator-ui.test.ts \
            test/production-protected.test.ts \
            test/permission-independent-signout-ui.test.ts
          pnpm --filter @appbasis/app-ulc-linz exec vitest run test/worker.test.ts \
            --testNamePattern="^(?!.*(E6F[123]|[cC]atalog|[mM]edia)).*"
        else
          pnpm --filter @appbasis/app-ulc-linz exec vitest run \
            test/environment-indicator-ui.test.ts \
            test/exercise-catalog-options.test.ts \
            test/exercise-catalog-service.test.ts \
            test/exercise-catalog-ui.test.ts \
            test/exercise-catalog-runtime.test.ts \
            test/exercise-catalog-single-sheet.test.ts \
            test/training-plans-ui.test.ts \
            test/permission-independent-signout-ui.test.ts \
            test/production-protected.test.ts test/worker.test.ts
        fi
        cd apps/reference
        env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID \
          pnpm exec wrangler versions upload --cwd ../ulc-linz \
          --config wrangler.t41-production.generated.json \
          --name appbasis-ulc-linz-production --strict --dry-run \
          --experimental-provision=false --experimental-auto-create=false
      )
    done
    echo "T41 signed BRIDGE and FULL Worker compiled and dry-run PASS; no provider write" >> "$GITHUB_STEP_SUMMARY"
    ;;
  bridge)
    # First explicit Provider mutation: only after all read-only gates and
    # BOTH source candidates compiled and passed their full offline tests.
    fence "$T40_LIVE_VERSION"
    root="$(jq -er '.root' "$DATA/bridge-owned.json")"
    upload_candidate bridge "$root"
    fence "$T40_LIVE_VERSION" # uploaded version must NOT change 100% live traffic
    deploy_checked bridge "$root" "$(cat "$DATA/bridge-version-id")"
    status="$(curl --silent --show-error --connect-timeout 10 --max-time 25 \
      -X POST -o /dev/null -w '%{http_code}' \
      "$PROD_URL/api/modules/exercise-catalog")"
    test "$status" = 503 ||
      stop "temporary Production catalog-write maintenance must return HTTP 503"
    echo "T41 Production 69/70 bridge @100, catalog writes temporarily blocked" >> "$GITHUB_STEP_SUMMARY"
    ;;
  schema)
    # Never attempt migration before the exact bridge is live @100.
    fence "$(cat "$DATA/bridge-version-id")"
    check_backup
    test "$(git hash-object tooling/ulc-linz-t29-exercise-options-migration.sql)" = "$T29_SQL_BLOB" ||
      stop "signed T29 schema migration was altered"
    read_prod_db > "$DATA/database-pre-schema.json"
    jq -e '.table_count==69 and .options_present==false' \
      "$DATA/database-pre-schema.json" >/dev/null || stop "not exact original 69-table Production"
    command -v psql >/dev/null || stop "PostgreSQL client missing"
    actual_role="$(env -u PGHOST -u PGHOSTADDR -u PGPORT -u PGUSER -u PGDATABASE -u PGSERVICE -u PGSERVICEFILE -u PGPASSWORD -u PGPASSFILE PGCONNECT_TIMEOUT=10 psql -X -v ON_ERROR_STOP=1 \
      --dbname="$ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL" \
      -Atc "SELECT current_database()||':'||current_user")"
    test "$actual_role" = neondb:neondb_owner || stop "wrong Production owner connection"
    env -u PGHOST -u PGHOSTADDR -u PGPORT -u PGUSER -u PGDATABASE -u PGSERVICE -u PGSERVICEFILE -u PGPASSWORD -u PGPASSFILE \
      PGCONNECT_TIMEOUT=10 PGOPTIONS="-c statement_timeout=60000 -c lock_timeout=5000" \
      psql -X -v ON_ERROR_STOP=1 \
      --dbname="$ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL" \
      --file=tooling/ulc-linz-t29-exercise-options-migration.sql
    # SQL COMMIT occurred. On ANY failure below the BRIDGE remains active.
    # No automatic down-migration, replay, retry or traffic rollback.
    read_prod_db > "$DATA/database-post-schema.json"
    jq -e --slurpfile before "$DATA/database-pre-schema.json" '
      .table_count==70 and .options_present==true and
      .standard_count==$before[0].standard_count and
      .legacy_count==$before[0].legacy_count and
      .standard_id_fingerprint==$before[0].standard_id_fingerprint and
      .legacy_id_fingerprint==$before[0].legacy_id_fingerprint' \
      "$DATA/database-post-schema.json" >/dev/null ||
      stop "70-table or existing exercise counts disagree after migration"
    node --input-type=module <<'NODE'
import {createPostgresDatabase} from "./packages/database/src/node-runtime.mjs";
const db=createPostgresDatabase(process.env.ULC_LINZ_PRODUCTION_DATABASE_URL);
try{
 const r=(await db.client.unsafe([
  "SELECT current_database() AS database_name,current_user AS role_name,",
  "has_table_privilege(current_user,'public.ulc_linz_exercise_option','SELECT') AS read,",
  "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,",
  "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,",
  "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del,",
  "(SELECT count(*)::int FROM public.ulc_linz_exercise_option WHERE organization_id='ulc-linz') AS options",
 ].join(" ")))[0];
 if(!r||r.database_name!=="neondb"||r.role_name!=="ulc_linz_application"||
  !r.read||!r.ins||!r.upd||r.del||r.options<1)
  throw Error("T41 STOP: Production option seed/GRANT/least privilege invalid after SQL");
}finally{await db.client.end().catch(()=>{});}
NODE
    fence "$(cat "$DATA/bridge-version-id")"
    echo "T41 Production signed SQL 69-to-70 committed; bridge still @100" >> "$GITHUB_STEP_SUMMARY"
    ;;
  final)
    fence "$(cat "$DATA/bridge-version-id")"
    read_prod_db > "$DATA/database-before-full.json"
    jq -e '.table_count==70 and .options_present==true' "$DATA/database-before-full.json" >/dev/null ||
      stop "final catalog Worker requires exact 70-table Production"
    root="$(jq -er '.productionRoot' "$DATA/full-owned.json")"
    test -f "$root/apps/ulc-linz/worker/exercise-catalog-options.ts"
    test -f "$root/apps/ulc-linz/worker/exercise-catalog-single-sheet.ts"
    upload_candidate full "$root"
    fence "$(cat "$DATA/bridge-version-id")" # upload alone must not alter live traffic
    deploy_checked full "$root" "$(cat "$DATA/full-version-id")"
    cf_get "$CF_API/workers/scripts/$TARGET/versions/$(cat "$DATA/full-version-id")" \
      "$DATA/full-live-version.json"
    check_immutable_bindings "$DATA/full-live-version.json"
    curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 25 \
      -H "Cache-Control: no-cache" "$PROD_URL/" > "$DATA/prod.html"
    curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 25 \
      -H "Cache-Control: no-cache" "$PROD_URL/app.js" > "$DATA/prod.js"
    grep -F 'id="login-form"' "$DATA/prod.html" >/dev/null ||
      stop "Production login form disappeared"
    grep -F 'banner.hidden = true;' "$DATA/prod.js" >/dev/null ||
      stop "quiet Production banner regressed"
    if grep -F 'label.textContent = "PRODUKTIV"' "$DATA/prod.js" >/dev/null; then
      stop "old PRODUKTIV label reappeared"
    fi
    grep -F 'data-exercise-options-source' "$DATA/prod.js" >/dev/null ||
      stop "new editable catalog options UI missing"
    grep -F 'Importvorlage' "$DATA/prod.js" >/dev/null ||
      stop "Excel import template UI missing after full Worker"
    for path in /api/modules/exercise-catalog/options /api/modules/training-plans /api/modules/training-documentation; do
      status="$(curl --silent --show-error --connect-timeout 10 --max-time 20 \
        -o /dev/null -w '%{http_code}' "$PROD_URL$path")"
      case "$status" in 401|403) : ;; *) stop "unauthenticated route $path returned $status";; esac
    done
    curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 25 \
      "$PROD_URL/datenschutz" > "$DATA/privacy.html"
    grep -F 'Personen ohne eigenen App-Zugang' "$DATA/privacy.html" >/dev/null ||
      stop "Production privacy page regressed"
    curl --fail-with-body --silent --show-error --connect-timeout 10 --max-time 25 \
      -H "Cache-Control: no-cache" "$STAGE_URL/app.js" > "$DATA/stage.js"
    grep -F 'label.textContent = "TESTVERSION"' "$DATA/stage.js" >/dev/null ||
      stop "TESTVERSION label lost"
    fence "$(cat "$DATA/full-version-id")"
    echo "T41 FULL catalog Worker @100; Production 70 tables, auth/privacy PASS; Stage unchanged" >> "$GITHUB_STEP_SUMMARY"
    echo "Authenticated UI operator acceptance remains a separate explicit user check" >> "$GITHUB_STEP_SUMMARY"
    ;;
  cleanup)
    # Only temporary source worktrees: NEVER delete Provider resources or data.
    node --input-type=module <<'NODE'
import {readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {cleanupT41ProductionBridge} from "./tooling/ulc-linz-t41-prod-catalog-bridge.mjs";
import {cleanupT41CatalogCandidate} from "./tooling/ulc-linz-t41-prod-catalog-candidate.mjs";
const dir=process.env.RUNNER_TEMP+"/t41-release-state";
for(const [file,fn] of [
 ["bridge-owned.json",cleanupT41ProductionBridge],
 ["full-owned.json",cleanupT41CatalogCandidate],
]){
 const p=join(dir,file);
 try{await fn(JSON.parse(await readFile(p,"utf8")));await rm(p);}
 catch(e){if(e.code!=="ENOENT")throw e;}
}
NODE
    ;;
  *)
    stop "unknown T41 phase"
    ;;
esac
