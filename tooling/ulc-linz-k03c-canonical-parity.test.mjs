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
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assembleT54VocabularyCandidate } from "./ulc-linz-t54-option-overlay.mjs";
import { cleanupT52IndividualSets } from "./ulc-linz-t52-individual-sets.mjs";

const WORKER = "apps/ulc-linz/worker/";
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
      "previous?.revision.category??null",
      "vocabulary.withWriteLock(",
    ],
  },
  {
    name: "block category editor does not reoffer unrelated retired names",
    file: "training-blocks-ui.ts",
    markers: [
      "const existing = [...new Set([",
      "    current,",
      '![ "all", "uncategorized"',
    ],
  },
  {
    name: "block service is wired to the same option vocabulary",
    file: "postgres.ts",
    markers: [
      "exerciseCatalogOptions",
      "vocabulary:exerciseCatalogOptions",
    ],
  },
]);

// A regular ASCII space inside the original category filter is NOT part
// of the API contract; use precise non-whitespace tokens for that check.
CONTRACTS[7].markers[2] = '"uncategorized", "__new__"';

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
    }
    verified.push(contract.name);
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
  assert.ok(!trees.canonical.get("training-documentation-production-readiness.ts")
    .includes(DELETE_ALLOWED), "Production documentation unexpectedly allows option DELETE");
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
  const normal = {canonical,stage:new Map(canonical),production:new Map(canonical)};
  assert.equal(assertK03cSharedFeatureContracts(normal).length,CONTRACTS.length);
  const missing = new Map(canonical);
  missing.set("exercise-catalog-options.ts",
    missing.get("exercise-catalog-options.ts").replace(
      "DELETE FROM public.ulc_linz_exercise_option","DELETE_DISABLED"));
  assert.throws(()=>assertK03cSharedFeatureContracts({...normal,stage:missing}),
    /K03c parity drift/);
  const unwired = new Map(canonical);
  unwired.set("postgres.ts",
    unwired.get("postgres.ts").replace(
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
  let proof;
  try {
    proof = await assembleT54VocabularyCandidate({keepBuild:true});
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
    if(proof) await cleanupT52IndividualSets(proof);
  }
});
