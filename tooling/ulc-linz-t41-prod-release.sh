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
T39_SOURCE_SHA=9183cfd1041b1b1b2e293ef4e532d1fc1dcc6c14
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
fence(){
  main_fence
  traffic "$TARGET" "$DATA/prod-current.json"
  traffic "$STAGE" "$DATA/stage-current.json"
  test "$(version "$DATA/prod-current.json")" = "$1" || stop "PROD live version drift"
  test "$(version "$DATA/stage-current.json")" = "$(cat "$DATA/stage-version-id")" ||
    stop "TESTVERSION changed"
}
check_backup(){
  [[ "$BACKUP_RUN_ID" =~ ^[0-9]{6,15}$ ]] || stop "backup run ID invalid"
  gh_get "https://api.github.com/repos/$GITHUB_REPOSITORY/actions/runs/$BACKUP_RUN_ID" "$DATA/backup-run.json"
  node --input-type=module <<'NODE'
import {readFile} from "node:fs/promises";
const x=JSON.parse(await readFile(process.env.RUNNER_TEMP+"/t41-release-state/backup-run.json","utf8"));
const age=Date.now()-Date.parse(x.created_at);
if(x.status!=="completed"||x.conclusion!=="success"||
 !x.path?.endsWith("/ulc-linz-k2-encrypted-backup.yml")||
 x.head_branch!=="main"||!["schedule","workflow_dispatch"].includes(x.event)||
 !Number.isFinite(age)||age<0||age>48*60*60*1000)
 throw Error("T41 STOP: fresh successful encrypted Production backup missing");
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
    value="$(printenv "$key")"
    test -n "$value" || stop "missing protected environment credential $key"
    echo "::add-mask::$value"
  done
  node --input-type=module <<'NODE'
const prod=new URL(process.env.ULC_LINZ_PRODUCTION_DATABASE_URL);
const mig=new URL(process.env.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL);
const audit=new URL(process.env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL);
const canon=h=>h.replace(/-pooler(?=\.)/,"");
for(const v of [prod,mig,audit]){
 if(!["postgres:","postgresql:"].includes(v.protocol)||!v.password||
  !v.hostname.endsWith(".neon.tech"))throw Error("T41 STOP: malformed Production Neon URL");
}
if(prod.username!=="ulc_linz_application"||mig.username!=="neondb_owner"||
 prod.pathname!=="/neondb"||mig.pathname!=="/neondb"||
 canon(prod.hostname)!==canon(mig.hostname))
 throw Error("T41 STOP: migration URL not the owner of the SAME live Neon Production endpoint");
const s=process.env.ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET;
if(!s||s.length<32||s.trim()!==s)throw Error("T41 STOP: invalid live auth secret");
NODE
}
