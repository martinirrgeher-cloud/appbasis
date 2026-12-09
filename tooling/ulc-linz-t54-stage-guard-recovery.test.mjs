import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  RELEASE_WORKFLOW,CANDIDATE_REVISION,CANDIDATE_FEATURE,
  assertT54StageDeletePrivileges,assertT54RecoveryVerifiedPostflight,
} from "./ulc-linz-t54-stage-guard-recovery.mjs";
import {
  T54_STAGE_WORKFLOW,T54_STAGE_REVISION,
} from "./ulc-linz-t54-stage-guard-recovery-provenance.mjs";

const path=file=>new URL("../"+file,import.meta.url);
const script=()=>readFile(path("tooling/ulc-linz-t54-stage-guard-recovery.mjs"),"utf8");
const workflow=()=>readFile(path(".github/workflows/ulc-linz-t54-stage-guard-recovery.yml"),"utf8");

test("T54 release accepts only the new operator dispatch and separate receipt",async()=>{
 const code=await script(),wf=await workflow();
 assert.equal(RELEASE_WORKFLOW,"ulc-linz-t54-stage-guard-recovery.yml");
 assert.equal(T54_STAGE_WORKFLOW,".github/workflows/"+RELEASE_WORKFLOW);
 assert.equal(CANDIDATE_REVISION,T54_STAGE_REVISION);
 assert.equal(CANDIDATE_FEATURE,"ulc-t54-option-lifecycle-and-units");
 for(const fragment of [
  'readEffectiveStageReleaseRecord',
  'assertNoPriorT54StageGuardRecoveryEvidence',
  'recordT54StageGuardRecoveryEvidence',
  'await requireNoPriorT54Publication()',
  'prior.stageEvidenceId===old.previous.stageEvidenceId',
  'prior.stageVersion===old.previous.stageVersion',
  'root=await assembleT54VocabularyCandidate({keepBuild:true})',
  'root.requiresTrainingPlanSchemaVersion===3',
  'root.requiresSeparateStagePermissionGo===true',
  'root.requiresSeparateProductionPermissionGo===true',
  'assertT54StageDeletePrivileges(row)',
  'data-exercise-options-toggle',
  'data-exercise-options-delete',
  'data-exercise-options-edit-unit-submit',
  'BASE_T52_RUNTIME_MARKER',
  '"test/t54-exercise-options-lifecycle.test.ts"',
  '"test/t54-training-block-category-gate.test.ts"',
  '"test/t54-standard-module-inactive-duplicates.test.ts"',
  'verifyGreenMainCI',
  'verifyPreviousRuntime',
  'verifyCandidateAdvance',
 ])assert.ok(code.includes(fragment),"missing T54 stage gate: "+fragment);
 assert.match(wf,/workflow_dispatch:/);
 assert.match(wf,/github\.ref == 'refs\/heads\/main'/);
 assert.match(wf,/environment: generated-preview-ulc-linz/);
 assert.match(wf,/cancel-in-progress: false/);
 assert.match(wf,/test "\$GITHUB_RUN_ATTEMPT" = "1"/);
 assert.doesNotMatch(wf,/^\s+inputs:\s*$/m);
 assert.equal((wf.match(/^  t54-stage-guard-recovery-only:/gm)||[]).length,1);
 for(const name of [
  "Require exact Stage guard recovery operator run, main and first attempt",
  "T54 guard recovery source integrity and signed T52 provenance tests OFFLINE",
  "T54 guard recovery signed T52-live and Stage DELETE privilege preflight READ ONLY",
  "T54 guard recovery full-worker build and Wrangler DRY-RUN OFFLINE",
  "T54 guard recovery deploy TESTVERSION ONLY and verify Production",
  "Record separate signed T54 guard recovery success; Production ledger untouched",
 ])assert.ok(wf.includes(name),"missing Workflow step "+name);
});

test("T54 workflow has exactly one guarded Stage Worker mutation, never Production or SQL",async()=>{
 const code=await script(),wf=await workflow();
 const deployTargets=code.match(/"--name",STAGE,/g)||[];
 assert.equal(deployTargets.length,1,"Stage deploy must be an explicit single path");
 assert.doesNotMatch(code,/--name",PROD|--name","appbasis-ulc-linz-production"/);
 assert.doesNotMatch(code,/\bGRANT\s+DELETE\b/i);
 assert.doesNotMatch(code,/\bDELETE\s+FROM\b/i);
 assert.doesNotMatch(code,/\bALTER\s+TABLE\b/i);
 assert.doesNotMatch(code,/\bDROP\s+TABLE\b/i);
 assert.doesNotMatch(code,/workers\/scripts\/"\+PROD\+"\/deployments"\),\s*\{method:/);
 assert.doesNotMatch(wf,/\bprod(?:uction)?-deploy\b/i);
 assert.doesNotMatch(wf,/APPBASIS_PRODUCTION_DATABASE_URL/);
 assert.doesNotMatch(wf,/environment: ulc-linz-production/);
 assert.doesNotMatch(wf,/\brun:.*\bpsql\b/i);
 assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
 assert.match(code,/verifyPreviousRuntime/);
 assert.match(code,/productionVersion:prod/);
 assert.match(code,/assertT54RecoveryVerifiedPostflight\(/);
 assert.match(code,/await deployment\(PROD\)===verified\.productionVersion/);
 assert.match(code,/normalizedBindings\(raw\)/);
 assert.match(code,/no SQL/);
 assert.match(wf,/deployments: write/);
});

test("T54 build is signed and cannot silently erase the working T52 Stage editor",async()=>{
 const code=await script();
 for(const marker of [
  'assembleT54VocabularyCandidate({keepBuild:true})',
  'root.candidateRevision===CANDIDATE_REVISION',
  'root.providerWrites===0',
  'root.databaseMigrations===0',
  'root.deployApproved===false',
  'verifyCandidateAdvance',
  'T52_INDIVIDUAL_TRAINING_SETS_V1',
  'T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1',
  'T46_ALPHABETISCHE_DROPDOWNS_V1',
  'T47_CATALOG_DEPENDENT_FILTERS_V1',
  'T48_FILTERED_XLSX_EXPORT_V1',
  'appbasis.exercise-catalog.exchange/v3',
  'BASE_T52_RUNTIME_MARKER',
 ])assert.ok(code.includes(marker),"missing preserved baseline "+marker);
 assert.match(code,/--dry-run/);
 assert.match(code,/experimental-provision=false/);
 assert.match(code,/experimental-auto-create=false/);
 assert.doesNotMatch(code,/assertNoPriorT52StageOnlyEvidence/);
 assert.doesNotMatch(code,/recordT52StageOnlyEvidence/);
});

test("T54 Stage API privacy and unchanged Worker secrets checked after deployment",async()=>{
 const code=await script();
 for(const endpoint of [
  '/api/modules/exercise-catalog/options',
  '/api/modules/training-plans',
  '/api/modules/training-documentation',
 ])assert.ok(code.includes(endpoint));
 assert.match(code,/must\(\[401,403\]\.includes\(r\.status\)/);
 assert.match(code,/JSON\.stringify\(newer\)===JSON\.stringify\(old\.old\)/);
 assert.match(code,/APPBASIS_BUILD_SHA/);
 assert.match(code,/BETTER_AUTH_SECRET/);
 assert.match(code,/SECURITY_LOG_HYPERDRIVE/);
 assert.match(code,/APPBASIS_RUNTIME_ENVIRONMENT/);
 assert.match(code,/T54 STAGE LIVE @100% option lifecycle and T52 sets/);
});


test("T54 Stage permission preflight rejects TRUNCATE, no DELETE or unknown values",async()=>{
 const code=await script();
 assert.match(code,/"has_table_privilege\(current_user,'public\.ulc_linz_exercise_option','TRUNCATE'\) AS trunc"/);
 assert.match(code,/assertT54StageDeletePrivileges\(row\)/);
 assert.doesNotThrow(()=>assertT54StageDeletePrivileges({del:true,trunc:false}));
 for(const row of [
   null,{}, {del:false,trunc:false},{del:true,trunc:true},
   {del:true,trunc:"false"},{del:"true",trunc:false},
   {del:true,trunc:undefined},
 ]){
   assert.throws(()=>assertT54StageDeletePrivileges(row),
     /T54 STAGE RECOVERY STOP/,JSON.stringify(row));
 }
});

test("T54 signed recovery receipt must use the exact Worker version that passed all three HTTP checks",async()=>{
 const code=await script();
 assert.match(code,/writeFile\(path\("postflight\.json"\)/);
 assert.match(code, /\{flag:"wx",mode:0o600\}/);
 assert.match(code,/JSON\.parse\(await readFile\(path\("postflight\.json"\),"utf8"\)\)/);
 assert.match(code,/await deployment\(STAGE\)===verified\.stageVersion/);
 assert.match(code,/assertT54RecoveryVerifiedPostflight\(/);
 const checked={
   stageVersion:"11111111-1111-4111-8111-111111111111",
   productionVersion:"33333333-3333-4333-8333-333333333333",
   buildSha:"a".repeat(40),candidateDigest:"c".repeat(64),
   endpoints:["/api/modules/exercise-catalog/options",
     "/api/modules/training-plans","/api/modules/training-documentation"],
 };
 const context={
   proof:checked,stage:checked.stageVersion,prod:checked.productionVersion,
   previousStage:"22222222-2222-4222-8222-222222222222",
   expectedProd:checked.productionVersion,buildSha:checked.buildSha,
   candidateDigest:checked.candidateDigest,
 };
 assert.doesNotThrow(()=>assertT54RecoveryVerifiedPostflight(context));
 for(const changed of [
   {stage:"44444444-4444-4444-8444-444444444444"},
   {prod:"44444444-4444-4444-8444-444444444444"},
   {previousStage:checked.stageVersion},
   {buildSha:"d".repeat(40)},
   {candidateDigest:"e".repeat(64)},
   {proof:{...checked,stageVersion:"44444444-4444-4444-8444-444444444444"}},
   {proof:{...checked,endpoints:checked.endpoints.slice(1)}},
   {proof:{...checked,buildSha:"d".repeat(40)}},
   {proof:null},
 ]){
   assert.throws(()=>assertT54RecoveryVerifiedPostflight({...context,...changed}),
     /Recovery postflight proof does not match exact live Worker version/);
 }
});
