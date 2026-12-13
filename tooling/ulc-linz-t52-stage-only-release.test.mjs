import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT52StageCandidate,RELEASE_WORKFLOW,CANDIDATE_REVISION,
  CANDIDATE_FEATURE,CANDIDATE_RUNTIME_MARKER} from "./ulc-linz-t52-stage-only-release.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

const source=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("T52 historical runner retains fail-closed stage, production and evidence fences",async()=>{
  const release=await source("tooling/ulc-linz-t52-stage-only-release.mjs");
  const production=await source(".github/workflows/ulc-linz-production-only-release.yml");
  assert.equal(RELEASE_WORKFLOW,"ulc-linz-t52-stage-only-release.yml");
  assert.match(release,/recordT52StageOnlyEvidence/);
  // Protect both initial read-only preflight and the last fence immediately
  // before the single permitted Stage mutation. No second T52 publication.
  assert.match(release,/assertNoPriorT52StageOnlyEvidence/);
  assert.equal((release.match(/await requireNoPriorT52Publication\(\)/g)||[]).length,2);
  assert.match(release,/async function preflight\(\)\{[\s\S]*?await requireNoPriorT52Publication\(\);/);
  assert.match(release,/async function fence\(\)\{[\s\S]*?await requireNoPriorT52Publication\(\);/);
  assert.match(release,/assembleT52IndividualSets\(\{keepBuild:true\}\)/);
  assert.match(release,/set_details_column_count===1/);
  assert.match(release,/set_details_check_count===1/);
  assert.match(release,/row\?\.set_read===true/);
  assert.match(release,/previousRecord\(\)/);
  assert.match(release,/await deployment\(PROD\)===old\.prod/);
  assert.match(release,/T52_MARKER/);
  assert.match(release,/--experimental-provision=false/);
  assert.match(release,/--experimental-auto-create=false/);
  assert.doesNotMatch(release,/CLOUDFLARE_API_WRITE_TOKEN|sql_statements|UPDATE appbasis_training_plan|CREATE ROLE/);
  assert.match(production,/production-only-worker:/);
  assert.match(production,/ULC-PRODUCTION-ONLY-APPROVED/);
  assert.match(production,/environment: m4-dr/);
});
test("T52 signed Stage candidate overlays exact v3 code, not any live SQL/48-file manifest",async()=>{
  let proof;
  try{
    proof=await assembleT52StageCandidate();
    assert.equal(proof.candidateFeature,CANDIDATE_FEATURE);
    assert.equal(proof.candidateRevision,CANDIDATE_REVISION);
    assert.match(proof.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(proof.databaseMigrations,0);
    assert.equal(proof.providerWrites,0);
    for(const root of [proof.stageRoot,proof.productionRoot]){
      const ui=await readFile(join(root,"apps/ulc-linz/worker/ui.ts"),"utf8");
      const plan=await readFile(join(root,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const doc=await readFile(join(root,"apps/ulc-linz/worker/training-documentation-service.ts"),"utf8");
      const manifest=JSON.parse(await readFile(join(root,"apps/ulc-linz/appbasis.database.json")));
      assert.match(ui,new RegExp(CANDIDATE_RUNTIME_MARKER));
      assert.match(plan,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
      assert.match(doc,/UlcTrainingDocumentationDetailedSetsUnsupportedError/);
      assert.equal(manifest.owners.flatMap(owner=>owner.migrations).length,48);
    }
  }finally{if(proof)await cleanupT52IndividualSets(proof);}
});
