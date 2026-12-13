import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  RELEASE_WORKFLOW,CANDIDATE_REVISION,CANDIDATE_FEATURE,
} from "./ulc-linz-t54-stage-only-release.mjs";
import {
  T54_STAGE_WORKFLOW,T54_STAGE_REVISION,
} from "./ulc-linz-t54-stage-provenance.mjs";

const path=file=>new URL("../"+file,import.meta.url);
const script=()=>readFile(path("tooling/ulc-linz-t54-stage-only-release.mjs"),"utf8");

test("T54 historical stage runner retains signed source and evidence guards",async()=>{
 const code=await script();
 assert.equal(RELEASE_WORKFLOW,"ulc-linz-t54-stage-only-release.yml");
 assert.equal(T54_STAGE_WORKFLOW,".github/workflows/"+RELEASE_WORKFLOW);
 assert.equal(CANDIDATE_REVISION,T54_STAGE_REVISION);
 assert.equal(CANDIDATE_FEATURE,"ulc-t54-option-lifecycle-and-units");
 for(const fragment of [
  'readEffectiveStageReleaseRecord',
  'assertNoPriorT54StageEvidence',
  'recordT54StageOnlyEvidence',
  'await requireNoPriorT54Publication()',
  'prior.stageEvidenceId===old.previous.stageEvidenceId',
  'prior.stageVersion===old.previous.stageVersion',
  'root=await assembleT54VocabularyCandidate({keepBuild:true})',
  'root.requiresTrainingPlanSchemaVersion===3',
  'root.requiresSeparateStagePermissionGo===true',
  'root.requiresSeparateProductionPermissionGo===true',
  'row.del===true',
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
});

test("T54 historical stage runner permits one isolated Stage mutation, never Production or SQL",async()=>{
 const code=await script();
 const deployTargets=code.match(/"--name",STAGE,/g)||[];
 assert.equal(deployTargets.length,1,"Stage deploy must be an explicit single path");
 assert.doesNotMatch(code,/--name",PROD|--name","appbasis-ulc-linz-production"/);
 assert.doesNotMatch(code,/\bGRANT\s+DELETE\b/i);
 assert.doesNotMatch(code,/\bDELETE\s+FROM\b/i);
 assert.doesNotMatch(code,/\bALTER\s+TABLE\b/i);
 assert.doesNotMatch(code,/\bDROP\s+TABLE\b/i);
 assert.doesNotMatch(code,/workers\/scripts\/"\+PROD\+"\/deployments"\),\s*\{method:/);
 assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
 assert.match(code,/verifyPreviousRuntime/);
 assert.match(code,/productionVersion:prod/);
 assert.match(code,/prod===old.prod/);
 assert.match(code,/normalizedBindings\(raw\)/);
 assert.match(code,/no SQL/);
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

// TP-03: reconstruct the immutable T54 tests from the canonical copies,
// never from a second tracked historical snapshot.
test("TP-03 pinned T54 tests reproduce exact historical bytes without duplicate archives",async()=>{
  const {mkdtemp,readFile:readBytes,rm}=await import("node:fs/promises");
  const {tmpdir}=await import("node:os");
  const {join}=await import("node:path");
  const {existsSync}=await import("node:fs");
  const {overlayT54SignedTests,assertT54SignedTestBytes,T54_SIGNED_TESTS}=
    await import("./ulc-linz-t54-signed-test-fixtures.mjs");
  const temp=await mkdtemp(join(tmpdir(),"ulc-tp03-t54-"));
  try{
    assert.equal(T54_SIGNED_TESTS.length,3);
    await overlayT54SignedTests(temp);
    for(const x of T54_SIGNED_TESTS){
      const original=await readBytes(new URL("../"+x.source,import.meta.url));
      const copied=await readBytes(join(temp,"apps/ulc-linz/test",x.target));
      assert.deepEqual(copied,original,"historical test changed: "+x.name);
      assertT54SignedTestBytes(copied,x.blobSha);
      assert.throws(()=>assertT54SignedTestBytes(
        Buffer.concat([copied,Buffer.from("\\n// drift")]),x.blobSha),
        /signed test source drift/);
      assert.equal(existsSync(new URL("../tooling/ulc-linz-t54-fixtures/"+
        x.name+".test.ts",import.meta.url)),false,
        "retired duplicate T54 fixture must not reappear");
    }
    const runner=await script();
    assert.match(runner,/overlayT54SignedTests\\(root.stageRoot\\)/);
    const offline=await readFile(path("tooling/ulc-linz-t54-option-offline-check.mjs"),"utf8");
    assert.match(offline,/overlayT54SignedTests\\(root\\)/);
  }finally{await rm(temp,{recursive:true,force:true});}
});
