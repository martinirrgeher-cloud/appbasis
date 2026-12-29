/**
 * B36: fast canonical source-safety regression with synthetic negative controls.
 * Does not reconstruct historic signed Stage/Production releases.
 * No provider access, database changes or releases.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import "./ulc-linz-b36-runtime-delete-predicate.test.mjs";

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
      "const retained=(kind:UlcExerciseOption",
      "o.isActive||(stored&&predicate(o))",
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
      if (contract.file === "exercise-catalog-single-sheet.ts") {
        const markers = mode === "canonical" ? [
          'const similarities=planUlcImportSimilarities(sources,catalog.items);',
          'const planned=similarities.get("excel-zeile-"+row.rowNumber);',
          'const source=planned.source;',
          'const stored=source?.kind==="existing"?catalog.items.find(item=>item.id===source.id):undefined;',
        ] : [
          'const stored=catalog.items.find(item=>NORMALIZE(item.name)===NORMALIZE(name));',
        ];
        for (const marker of markers) assert.ok(source.includes(marker),
          "K03c same-row inactive option guard missing in " + mode + ": " + marker);
      }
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
    // Retain the historical positional prefix, but discover additive shared
    // probes from the actual metadata projections. Their names must be
    // forwarded in BOTH admission calls, with no omission or duplication.
    // The existing native behavior matrix and real PG role tests prove the
    // decision itself; this guard only checks the module's wiring.
    const calls=[...canonical.matchAll(/\b(isUlcCurrentSchemaAccepted|isUlcT54SchemaAccepted)\(([^()]*)\)/g)];
    const requiredFields=["public_tables","t29_option_schema_ready","videolab_schema_ready",
      "videolab_selection_ready","videolab_statistics_ready","role_profiles_ready","ap15_schema_ready",
      "v27_schema_ready","public_table_inventory_sha256"].map(field=>"row?."+field);
    const projected=[...canonical.matchAll(/(?:\$\{[A-Z0-9_]+\}|[A-Z0-9_]+\s*\+\s*")\s+AS\s+([a-z0-9_]+),/g)]
      .map(match=>"row?."+match[1]);
    const expected=new Set([...requiredFields,...projected]);
    const metadataCalls=calls.map(call=>{
      const args=call[2].split(",").map(arg=>arg.trim());
      return call[1]==="isUlcT54SchemaAccepted"?args.slice(1):args;
    });
    const validCalls=calls.length===2&&new Set(calls.map(call=>call[1])).size===2&&
      metadataCalls.every(metadata=>metadata.length===expected.size&&
        new Set(metadata).size===expected.size&&metadata.every(arg=>expected.has(arg))&&
        requiredFields.every((field,i)=>metadata[i]===field))&&
      metadataCalls[0].every((arg,i)=>arg===metadataCalls[1][i]);
    assert.ok(canonical.includes("ULC_AP15_SCHEMA_PROBE_SQL") &&
      canonical.includes("AS ap15_schema_ready,") &&
      canonical.includes("ULC_V27_RUNTIME_PROBE_SQL") && canonical.includes("AS v27_schema_ready,") &&
      canonical.includes("ULC_PUBLIC_TABLE_INVENTORY_SQL") &&
      canonical.includes("AS public_table_inventory_sha256,") && validCalls,
      "canonical AP15 schema guard absent: " + file);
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
      canonicalDoc.includes('target!=="production" && !isUlcT54SchemaAccepted(target==="stage"?"preview":"production",') &&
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

test("B36 canonical source guards reject simulated unsafe Stage/Production variants", async()=>{
  const root = process.cwd();
  const canonical = await workerFiles(root);
  // Negative-control fixture reconstructs the signed historical category
  // expression, which intentionally differs from the optimized canonical.
  const signed = new Map(canonical);
  signed.set("training-blocks-service.ts",
    signed.get("training-blocks-service.ts").replace(
      "previous.revision.category ?? null", "previous?.revision.category??null"));
  // AP7 canonical selects a stored row by the typed, unambiguous plan.
  // Keep the historical signed lookup as a separate synthetic control.
  signed.set("exercise-catalog-single-sheet.ts",
    signed.get("exercise-catalog-single-sheet.ts").replace(
      'const stored=source?.kind==="existing"?catalog.items.find(item=>item.id===source.id):undefined;',
      'const stored=catalog.items.find(item=>NORMALIZE(item.name)===NORMALIZE(name));'));
  const normal = { canonical, stage: signed, production: new Map(signed) };
  assert.equal(assertK03cSharedFeatureContracts(normal).length,CONTRACTS.length);

  // B36 P1 recovery: the canonical admission contract MUST also succeed
  // on the unmodified live canonical sources before negative fixtures are
  // tested. Merely asserting that "unwired" fails never checked auth order.
  assert.doesNotThrow(()=>assertK03cAdmissionBoundaries(normal),
    "live canonical activation/authorization/Stage+Production guards must pass");
  const noAuth = new Map(canonical);
  const authGate = "if(access instanceof Response)return access;";
  assert.ok(noAuth.get("index.ts").includes(authGate),
    "canonical exercised authorization gate missing");
  noAuth.set("index.ts",noAuth.get("index.ts").replace(authGate,
    "/* B36-P1 negative fixture: authorization branch deliberately removed */"));
  assert.throws(()=>assertK03cAdmissionBoundaries({
    ...normal,canonical:noAuth,
  }),/options capability must check authorization BEFORE runtime unavailable/);

  const firstReadiness = READINESS[0];
  const noStageTruncateGuard = new Map(signed);
  assert.ok(noStageTruncateGuard.get(firstReadiness).includes(TRUNCATE_DENIED));
  noStageTruncateGuard.set(firstReadiness,
    noStageTruncateGuard.get(firstReadiness).replace(TRUNCATE_DENIED,"TRUE"));
  assert.throws(()=>assertK03cAdmissionBoundaries({
    ...normal,stage:noStageTruncateGuard,
  }),/signed Stage DELETE-but-not-TRUNCATE guard absent/);

  const noProductionDeleteDenial = new Map(signed);
  assert.ok(noProductionDeleteDenial.get(firstReadiness).includes(LEGACY_DENIAL));
  noProductionDeleteDenial.set(firstReadiness,
    noProductionDeleteDenial.get(firstReadiness).replace(LEGACY_DENIAL,"TRUE"));
  assert.throws(()=>assertK03cAdmissionBoundaries({
    ...normal,production:noProductionDeleteDenial,
  }),/signed Production DELETE denial absent/);

  const noCanonicalDeleteDenial = new Map(canonical);
  noCanonicalDeleteDenial.set(firstReadiness,
    noCanonicalDeleteDenial.get(firstReadiness).replace(LEGACY_DENIAL,"TRUE"));
  assert.throws(()=>assertK03cAdmissionBoundaries({
    ...normal,canonical:noCanonicalDeleteDenial,
  }),/canonical default DELETE denial absent/);

  // Negative controls independently remove each required schema input
  // from every protected entrypoint. A single correct call cannot mask a
  // second call that has dropped a probe or the exact inventory.
  for(const file of READINESS){
    const projected=[...canonical.get(file).matchAll(/(?:\$\{[A-Z0-9_]+\}|[A-Z0-9_]+\s*\+\s*")\s+AS\s+([a-z0-9_]+),/g)].map(match=>match[1]);
    for(const field of new Set(["ap15_schema_ready","v27_schema_ready","public_table_inventory_sha256",...projected])){
      const mutated=new Map(canonical);
      const original=mutated.get(file);
      const absent=original.replace(", row?."+field,"");
      assert.notEqual(absent,original,"schema control mutation ineffective: "+file+"/"+field);
      mutated.set(file,absent);
      assert.throws(()=>assertK03cAdmissionBoundaries({
        ...normal,canonical:mutated,
      }),/canonical AP15 schema guard absent/,file+"/"+field);
    }
    const missingIdentityProjection=new Map(canonical);
    const original=missingIdentityProjection.get(file);
    const absent=original.replace("AS public_table_inventory_sha256,","AS wrong_inventory_field,");
    assert.notEqual(absent,original,"identity projection mutation ineffective: "+file);
    missingIdentityProjection.set(file,absent);
    assert.throws(()=>assertK03cAdmissionBoundaries({
      ...normal,canonical:missingIdentityProjection,
    }),/canonical AP15 schema guard absent/);
  }

  const wrongStoredExercise = new Map(canonical);
  wrongStoredExercise.set("exercise-catalog-single-sheet.ts",
    wrongStoredExercise.get("exercise-catalog-single-sheet.ts").replace(
      'const stored=source?.kind==="existing"?catalog.items.find(item=>item.id===source.id):undefined;',
      'const stored=catalog.items[0];'));
  assert.throws(()=>assertK03cSharedFeatureContracts({
    ...normal,canonical:wrongStoredExercise,
  }),/K03c same-row inactive option guard missing in canonical/);
  const unguardedInactiveOption = new Map(canonical);
  unguardedInactiveOption.set("exercise-catalog-single-sheet.ts",
    unguardedInactiveOption.get("exercise-catalog-single-sheet.ts").replace(
      "o.isActive||(stored&&predicate(o))","true"));
  assert.throws(()=>assertK03cSharedFeatureContracts({
    ...normal,canonical:unguardedInactiveOption,
  }),/K03c parity drift/);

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
