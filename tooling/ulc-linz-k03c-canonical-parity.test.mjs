/**
 * K03c / NO DEPLOY: evidence of the overlapping T54 feature contracts in
 * the canonical Worker and both immutable T52→T54 reconstructed Workers.
 *
 * This is a conservative SOURCE contract, not functional equivalence or
 * permission to replace the signed historical release/rollback procedures.
 * No cloud/provider APIs, SQL, credentials, migrations or releases.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assembleT54VocabularyCandidate } from "./ulc-linz-t54-option-overlay.mjs";
import { cleanupT52IndividualSets } from "./ulc-linz-t52-individual-sets.mjs";

const WORKER = "apps/ulc-linz/worker/";
// Immutable reviewed K04 merge, before the first canonical Stage cutover.
// Reconstruct *historical* T54 in its own worktree so T15's old exact blob
// attestation stays active instead of blocking every new canonical code fix.
const SIGNED_REPLAY_BASE = "774b3c575e0729c79e34dc605db5544c90fab35d";
const SIGNED_OLD_ENTRYPOINT = "ce613073a9f1f89bb80f6111c276aded88a02b83";
const CONTRACTS = Object.freeze([
  {
    name: "option lifecycle, stable revision/CAS, reference-protected deletion",
    file: "exercise-catalog-options.ts",
    markers: [
      'action:"updateUnit"',
      'SET unit=$5,revision=revision+1',
      'SET is_active=$5,revision=revision+1',
      "LOCK TABLE public.ulc_linz_exercise_catalog_item,",
      "DELETE FROM public.ulc_linz_exercise_option",
      "wasPreviouslyAssigned:boolean",
      "FOR UPDATE",
    ],
  },
  {
    name: "catalog and central masterdata option editor",
    file: "exercise-catalog-options-ui.ts",
    markers: [
      "data-exercise-options-source",
      "data-exercise-options-edit-unit-submit",
      "data-exercise-options-toggle",
      "data-exercise-options-delete",
      "Wieder aktivieren",
    ],
  },
  {
    name: "catalog service legacy retention under the option lock",
    file: "exercise-catalog-service.ts",
    markers: [
      "previous?: UlcExerciseCatalogRecord | null",
      "assertUlcExerciseItemVocabulary(input,allowed,previous??undefined)",
      "const previous=await repository.read(organizationId,identityId,exerciseId);",
      "options.withWriteLock(",
    ],
  },
  {
    name: "historical standard catalog vocabulary",
    file: "exercise-catalog-runtime.ts",
    markers: [
      "const selected=await this.#vocabulary.list(organizationId);",
    ],
  },
  {
    name: "stored inactive category and materials in the catalog UI",
    file: "exercise-catalog-ui.ts",
    markers: [
      "const selected=exerciseCatalogSelectedSnapshot?.categoryKey;",
      'option.isActive||option.label===selected',
      'o.isActive||preserved.has(o.label)',
      "unit: previous.unit,",
    ],
  },
  {
    name: "one-sheet import allows inactive options only on same old row",
    file: "exercise-catalog-single-sheet.ts",
    markers: [
      "const stored=catalog.items.find(item=>NORMALIZE(item.name)===NORMALIZE(name));",
      "const retained=(kind:UlcExerciseOption",
      "stored?.equipment.includes(o.label)===true",
    ],
  },
  {
    name: "block writes serialized against option deactivation",
    file: "training-blocks-service.ts",
    markers: [
      "withCategoryWriteLock",
      "retainedCategory:string|null=null",
      "vocabulary.withWriteLock(",
    ],
  },
  {
    name: "block category editor does not reoffer unrelated retired names",
    file: "training-blocks-ui.ts",
    markers: [
      "const existing = [...new Set([",
      "    current,",
      '"uncategorized", "__new__"',
    ],
  },
  {
    name: "block service is wired to the same option vocabulary",
    file: "postgres.ts",
    markers: [
      "exerciseCatalogOptions",
    ],
  },
]);

const READINESS = Object.freeze([
  "exercise-catalog-protected-runtime-readiness.ts",
  "training-block-verified-runtime-readiness.ts",
  "training-documentation-production-readiness.ts",
]);
const DELETE_ALLOWED =
  "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')";
const TRUNCATE_DENIED =
  "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')";
const LEGACY_DENIAL =
  "NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";

// Do not mistake the presence of a DELETE statement for *protected* deletion.
// The exact reference scan and conflict abort must precede the delete while
// holding the shared catalog/block targets locked for the whole transaction.
export function assertK03cProtectedOptionDeletion(source,mode) {
  const lock=source.indexOf("LOCK TABLE public.ulc_linz_exercise_catalog_item,");
  const refs=source.indexOf("const references=await tx.unsafe([");
  const guard=source.indexOf("if(references.length!==1||references[0]?.in_use!==false)");
  const abort=source.indexOf("throw new UlcExerciseOptionConflictError();",guard);
  const remove=source.indexOf("DELETE FROM public.ulc_linz_exercise_option",refs);
  assert.ok(lock>=0&&refs>lock&&guard>refs&&abort>guard&&remove>abort,
    "K03c reference-protected DELETE guard/lock ordering drift: "+mode);
  const query=source.slice(refs,guard);
  for(const reference of [
    "public.ulc_linz_exercise_catalog_item",
    "public.appbasis_exercise_catalog_item",
    "public.ulc_linz_exercise_parameter",
    "public.appbasis_exercise_catalog_parameter",
    "public.ulc_linz_exercise_option child",
    "public.appbasis_training_block_revision b",
    "public.appbasis_training_block_revision_item_parameter bp",
    ") AS in_use",
  ])assert.ok(query.includes(reference),
    "K03c option reference scan missing in "+mode+": "+reference);
  // A conditional alone is not enough: it must reject the reference in-use
  // result and conflict, never succeed on a missing or true use indicator.
  assert.match(source.slice(guard,remove),
    /if\(references\.length!==1\|\|references\[0\]\?\.in_use!==false\)\s*throw new UlcExerciseOptionConflictError\(\);/,
    "K03c fail-closed option reference abort missing: "+mode);
}

export function assertK03cSharedFeatureContracts(trees) {
  assert.deepEqual(Object.keys(trees).sort(), ["canonical","production","stage"]);
  const verified = [];
  for (const contract of CONTRACTS) {
    for (const [mode, files] of Object.entries(trees)) {
      const source = files.get(contract.file);
      assert.equal(typeof source, "string", contract.file + " missing in " + mode);
      for (const marker of contract.markers)
        assert.ok(source.includes(marker),
          "K03c parity drift in " + mode + "/" + contract.file +
          " (" + contract.name + "): " + marker);
      if (contract.file === "training-blocks-service.ts") {
        if (mode === "canonical") {
          const start = source.indexOf("    async update(");
          const end = source.indexOf("    deactivate(", start);
          assert.ok(start >= 0 && end > start,
            "K03c canonical block update boundary missing");
          const update = source.slice(start, end);
          // TB-01B reuses the already validated, current block. The domain
          // update and PostgreSQL CAS still verify the revision atomically.
          for (const marker of [
            "return withCategoryWriteLock(organizationId,async()=>{",
            "const previous = await assertUpdatePrecondition(",
            "if (previous === undefined) return undefined;",
            "previous.revision.category ?? null",
            "return blocks.update(",
          ]) assert.ok(update.includes(marker),
            "K03c canonical protected block update drift: " + marker);
          assert.ok(!update.includes("await blocks.findCurrent("),
            "K03c canonical update reintroduced a second full block read");
        } else {
          // Immutable signed T54 Stage/Production must retain their exact
          // historical category-precondition contract.
          assert.ok(source.includes("previous?.revision.category??null"),
            "K03c signed " + mode + " original category guard missing");
        }
      }
    }
    verified.push(contract.name);
  }
  for(const [mode, files] of Object.entries(trees)) {
    assertK03cProtectedOptionDeletion(files.get("exercise-catalog-options.ts"),mode);
    assert.match(files.get("postgres.ts"), /vocabulary:\s*exerciseCatalogOptions/,
      mode + " must wire the option vocabulary into block writes");
  }
  return verified;
}

export function assertK03cAdmissionBoundaries(trees) {
  const canonicalPostgres = trees.canonical.get("postgres.ts");
  const canonicalRouter = trees.canonical.get("index.ts");
  const canonicalUi = trees.canonical.get("exercise-catalog-ui.ts");
  assert.equal(typeof canonicalPostgres, "string");
  assert.equal(typeof canonicalRouter, "string");
  assert.equal(typeof canonicalUi, "string");

  // Canonical source MUST stay backwards compatible and opt-in only.
  for (const marker of [
    'options.exerciseOptionsPreviewActivation ===',
    '"t54-verified-isolated-preview"',
    "options.exerciseOptionsPreviewActivation !== undefined && !t54Preview",
    'options.exerciseCatalogRuntimeMode !== "standard-module-protected-preview"',
    'options.trainingBlockUsageMode !== "isolated-preview-verified-subject"',
    "const exerciseCatalogOptions=t54Preview",
    "exerciseCatalogOptions===undefined?{}:{vocabulary:exerciseCatalogOptions}",
    "assertUlcProtectedCatalogT54PreviewReadiness(applicationSql)",
    "assertUlcProtectedCatalogProductionReadiness(applicationSql)",
  ]) assert.ok(canonicalPostgres.includes(marker), "canonical activation drift: " + marker);
  assert.ok(canonicalUi.includes("if (exerciseCatalogOptionManagementEnabled())"),
    "legacy catalog detail may start demanding a T54 vocabulary");
  assert.ok(canonicalUi.includes("return exerciseCatalogFeatures.optionManagement === true;"),
    "legacy editor must not activate T54 by default");

  // Authorize by the specific module, and return 401/403 before any 503.
  const start = canonicalRouter.indexOf("async function exerciseCatalogOptionsHttpResponse(");
  const end = canonicalRouter.indexOf("\nasync function ", start + 10);
  assert.ok(start >= 0, "options handler missing");
  const handler = canonicalRouter.slice(start, end >= 0 ? end : undefined);
  const auth = handler.indexOf("if(access instanceof Response)return access;");
  const unavailable = handler.indexOf("if(!runtime.exerciseCatalogOptions)");
  assert.ok(auth >= 0 && unavailable > auth,
    "options capability must check authorization BEFORE runtime unavailable");
  for (const marker of [
    'location==="catalog"',
    "authorizeExerciseCatalogRequest(",
    "authorizeAthletesRequest(",
  ]) assert.ok(handler.includes(marker), "module authorization drift: " + marker);

  // The signed T54 Stage alone receives a DELETE (but never TRUNCATE) grant.
  // Signed Production and canonical default modes must still REFUSE DELETE.
  for (const file of READINESS) {
    for (const mode of ["canonical", "production", "stage"])
      assert.equal(typeof trees[mode].get(file), "string",
        mode + "/" + file + " missing");
    const stage = trees.stage.get(file);
    const production = trees.production.get(file);
    const canonical = trees.canonical.get(file);
    assert.ok(stage.includes(DELETE_ALLOWED) && stage.includes(TRUNCATE_DENIED),
      "signed Stage DELETE-but-not-TRUNCATE guard absent: " + file);
    assert.ok(production.includes(LEGACY_DENIAL),
      "signed Production DELETE denial absent: " + file);
    assert.ok(canonical.includes(LEGACY_DENIAL),
      "canonical default DELETE denial absent: " + file);
  }
  for (const file of READINESS.slice(0, 2)) {
    const source = trees.canonical.get(file);
    assert.ok(source.includes("t54PreviewDelete && environment !== \"preview\""),
      "canonical T54 DELETE branch must be Preview-only: " + file);
    assert.ok(source.includes(DELETE_ALLOWED) &&
      source.includes(TRUNCATE_DENIED),
      "canonical Preview DELETE conditions missing: " + file);
  }
  const canonicalDoc=trees.canonical.get("training-documentation-production-readiness.ts");
  // The canonical JS now contains BOTH mutually exclusive admission clauses.
  // Never confuse Stage-only DELETE with an unconditional Production grant.
  assert.ok(canonicalDoc.includes('target!=="production" ? [') &&
      canonicalDoc.includes('assertUlcTrainingDocumentationT54ProductionReadiness') &&
      canonicalDoc.includes(DELETE_ALLOWED) &&
      canonicalDoc.includes(TRUNCATE_DENIED) &&
      canonicalDoc.includes(LEGACY_DENIAL) &&
      canonicalDoc.includes('row?.database_name !== (target==="stage" ?') &&
      canonicalDoc.includes('target!=="production" && row?.public_tables!==70') &&
      canonicalDoc.includes('assertUlcTrainingDocumentationT54StageReadiness'),
    "canonical Stage/Production documentation guards are not isolated");
}

async function workerFiles(root) {
  const paths = [...new Set([
    ...CONTRACTS.map(item=>item.file),
    ...READINESS,
    "index.ts",
  ])];
  return new Map(await Promise.all(paths.map(async file=>[
    file, await readFile(join(root, WORKER, file),"utf8"),
  ])));
}

test("K03c negative controls reject deleted canonical or signed safety requirements", async()=>{
  const root = process.cwd();
  const canonical = await workerFiles(root);
  // Negative-control fixture reconstructs the signed historical category
  // expression, which intentionally differs from the optimized canonical.
  const signed = new Map(canonical);
  signed.set("training-blocks-service.ts",
    signed.get("training-blocks-service.ts").replace(
      "previous.revision.category ?? null", "previous?.revision.category??null"));
  const normal = { canonical, stage: signed, production: new Map(signed) };
  assert.equal(assertK03cSharedFeatureContracts(normal).length,CONTRACTS.length);
  const damagedSigned = new Map(signed);
  damagedSigned.set("training-blocks-service.ts",
    damagedSigned.get("training-blocks-service.ts").replace(
      "previous?.revision.category??null", "null"));
  assert.throws(() => assertK03cSharedFeatureContracts({
    ...normal, stage: damagedSigned,
  }), /K03c signed stage original category guard missing/);
  const unguardedBlock = new Map(canonical);
  unguardedBlock.set("training-blocks-service.ts",
    unguardedBlock.get("training-blocks-service.ts").replace(
      "previous.revision.category ?? null", "null"));
  assert.throws(() => assertK03cSharedFeatureContracts({
    ...normal, canonical: unguardedBlock,
  }), /K03c canonical protected block update drift/);
  const redundantBlockRead = new Map(canonical);
  redundantBlockRead.set("training-blocks-service.ts",
    redundantBlockRead.get("training-blocks-service.ts").replace(
      "if (previous === undefined) return undefined;",
      "if (previous === undefined) return undefined; await blocks.findCurrent(organizationId, blockId);"));
  assert.throws(() => assertK03cSharedFeatureContracts({
    ...normal, canonical: redundantBlockRead,
  }), /K03c canonical update reintroduced a second full block read/);
  const missing = new Map(canonical);
  missing.set("exercise-catalog-options.ts",
    missing.get("exercise-catalog-options.ts").replace(
      "DELETE FROM public.ulc_linz_exercise_option","DELETE_DISABLED"));
  assert.throws(()=>assertK03cSharedFeatureContracts({...normal,stage:missing}),
    /K03c parity drift/);
  const unguarded = new Map(canonical);
  unguarded.set("exercise-catalog-options.ts",
    unguarded.get("exercise-catalog-options.ts").replace(
      "if(references.length!==1||references[0]?.in_use!==false)",
      "if(false)"));
  assert.throws(()=>assertK03cSharedFeatureContracts({
    ...normal,canonical:unguarded,
  }),/K03c (reference-protected DELETE|fail-closed option reference)/);
  const unwired = new Map(canonical);
  unwired.set("postgres.ts",
    unwired.get("postgres.ts").replaceAll(
      '"t54-verified-isolated-preview"', '"unreviewed-toggle"'));
  assert.throws(()=>assertK03cAdmissionBoundaries({
    ...normal,canonical:unwired,
  }),/canonical activation drift/);
});

test("K03c canonical Worker and both signed T54 source trees share guarded feature contracts (NO PROVIDER)", async()=>{
  for (const name of ["CLOUDFLARE_API_TOKEN","APPBASIS_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_DATABASE_URL"]) {
    assert.ok(!process.env[name],name+" forbidden in parity test environment");
  }
  const root=process.cwd();
  const temp=await mkdtemp(join(tmpdir(),"ulc-k03c-signed-replay-"));
  const old=join(temp,"approved-k04-baseline");
  let proof,attached=false;
  const git=(...args)=>{
    const x=spawnSync("git",args,{cwd:root,encoding:"utf8",timeout:120000});
    assert.equal(x.status,0,"immutable git replay failed: "+String(x.stderr).slice(-600));
    return x.stdout.trim();
  };
  try {
    assert.equal(git("rev-parse",SIGNED_REPLAY_BASE+":"+WORKER+"production-protected.ts"),
      SIGNED_OLD_ENTRYPOINT,
      "historical entrypoint no longer matches pinned signed replay source");
    git("worktree","add","--detach",old,SIGNED_REPLAY_BASE);
    attached=true;
    // The historical builders read HEAD from cwd. Never alter the PR source.
    process.chdir(old);
    proof = await assembleT54VocabularyCandidate({keepBuild:true});
    process.chdir(root);
    assert.equal(proof.providerWrites,0);
    assert.equal(proof.databaseMigrations,0);
    assert.equal(proof.deployApproved,false);
    assert.equal(proof.requiresSeparateStagePermissionGo,true);
    assert.equal(proof.requiresSeparateProductionPermissionGo,true);
    assert.match(proof.candidateDigest,/^[a-f0-9]{64}$/);
    const trees = {
      canonical:await workerFiles(process.cwd()),
      stage:await workerFiles(proof.stageRoot),
      production:await workerFiles(proof.productionRoot),
    };
    const common=assertK03cSharedFeatureContracts(trees);
    assertK03cAdmissionBoundaries(trees);
    console.log("K03c SOURCE parity PASS: "+
      common.length+" shared feature contracts, legacy opt-in/auth, "+
      "Stage DELETE but never TRUNCATE, strict Production default");
  } finally {
    process.chdir(root);
    try {
      if(proof) await cleanupT52IndividualSets(proof);
    } finally {
      if(attached) git("worktree","remove","--force",old);
      await rm(temp,{recursive:true,force:true});
    }
  }
});
