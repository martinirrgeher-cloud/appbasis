/**
 * T11 candidate-only attestation. Not a replacement for the historical T10
 * source pins and NEVER authorizes a live SQL migration or Worker deployment.
 * All evidence sources are exact Git blobs; an unreviewed code change fails.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFile, lstat } from "node:fs/promises";
import { join, resolve } from "node:path";

const SOURCE_PATHS = Object.freeze(["apps/ulc-linz/worker/postgres.ts","apps/ulc-linz/worker/training-documentation-http.ts","apps/ulc-linz/worker/training-documentation-group-scope.ts","apps/ulc-linz/worker/training-documentation-write-actor.ts","apps/ulc-linz/worker/training-documentation-service.ts","apps/ulc-linz/worker/training-documentation-ui.ts","apps/ulc-linz/worker/training-documentation-access.ts","apps/ulc-linz/worker/production-protected.ts","apps/ulc-linz/worker/training-documentation-production-readiness.ts","modules/training-documentation/src/training-documentation.ts","modules/training-documentation/src/repository.ts","modules/training-documentation/src/postgres-repository.ts","modules/training-documentation/migrations/0002_unplanned_training_documentation.sql","apps/ulc-linz/appbasis.database.json","modules/training-documentation/appbasis.module.json","apps/ulc-linz/privacy/m5-data-inventory.json"]);
const TEST_PATHS = Object.freeze(["apps/ulc-linz/test/training-documentation-group-scope.test.ts","apps/ulc-linz/test/training-documentation-write-actor.test.ts","apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts","apps/ulc-linz/test/training-documentation-ui.test.ts","apps/ulc-linz/test/training-documentation-service.test.ts","apps/ulc-linz/test/production-protected.test.ts","apps/ulc-linz/test/t10-scoped-lifecycle-evidence.test.ts","modules/training-documentation/test/unplanned-documentation.postgres.e2e.ts","modules/training-documentation/test/training-documentation.test.ts"]);
const HISTORIC = Object.freeze({path:"apps/ulc-linz/production-scoped-module-lifecycle.json",
  gitBlobSha:"8a6519a3241496f2a70162b3074e95de7c378cdb"});
const SCOPE = "private-members-only-six-module-pilot-no-private-minor-media";
const MIGRATION = "modules/training-documentation/migrations/0002_unplanned_training_documentation.sql";
// K03b: this is an OLD T11 release attestation. The newer canonical runtime
// may evolve, but T11 must still attest its original, exactly reviewed blob.
// Never accept a newly supplied blob ID or silently re-pin this evidence.
const T11_REVIEWED_COMMIT="39e2be22c5340dc01519404d17a3987274f938c1";
const T11_ORIGINAL_POSTGRES = Object.freeze({
  path:"apps/ulc-linz/worker/postgres.ts",
  gitBlobSha:"bc5e22aaef1305d0cbae0820aacacf70c57d46a1",
});
const HISTORICAL_T11_SOURCE_PATHS=new Set([...SOURCE_PATHS,...TEST_PATHS]);
// T11's T10 scope regression was corrected in the explicitly versioned
// 2026-12-04 follow-up, which atomically updated its attestation manifest.
// Keep BOTH immutable Git provenances: original T11 test and reviewed follow-up.
// Do not treat this as a permission to update any other historical pin.
const T11_T10_FOLLOWUP=Object.freeze({
  path:"apps/ulc-linz/test/t10-scoped-lifecycle-evidence.test.ts",
  commit:"f1c80017bbd93f3766cfc6c3cc9037affc339b06",
  originalBlobSha:"dbaee8f7de735b78978a9654b66dddada984025e",
  reviewedBlobSha:"ea3db8ef1527a5bab7bb689f8efdfbb8871d980e",
});

const deny = message => {throw new Error("ULC T11 candidate review denied: "+message);};
const isRecord = value => Boolean(value) && typeof value==="object" && !Array.isArray(value);
const keys = (value, names) => isRecord(value) &&
  JSON.stringify(Object.keys(value).sort())===JSON.stringify([...names].sort());
const one = (source, fragment) => {
  if (!source.includes(fragment)) deny("required protective invariant missing");
};
async function pinnedFile(root, ref) {
  if (!keys(ref, ["path","gitBlobSha"]) ||
      typeof ref.path!=="string" ||
      !/^[a-zA-Z0-9._/-]{3,250}$/.test(ref.path) ||
      ref.path.split("/").some(part=>!part||part==="."||part==="..") ||
      typeof ref.gitBlobSha!=="string" || !/^[a-f0-9]{40}$/.test(ref.gitBlobSha)) {
    deny("invalid pinned evidence reference");
  }
  let absolute=resolve(root);
  for(const part of ref.path.split("/")){
    absolute=join(absolute,part);
    const st=await lstat(absolute).catch(()=>deny("evidence path absent"));
    if(st.isSymbolicLink()) deny("symlink evidence forbidden");
    if(part===ref.path.split("/").at(-1) && !st.isFile()) deny("evidence is not a file");
  }
  let bytes=await readFile(absolute);
  const blobSha=value=>createHash("sha1")
    .update("blob "+value.length+"\0","utf8").update(value).digest("hex");
  if(HISTORICAL_T11_SOURCE_PATHS.has(ref.path)) {
    // Review the COMPLETE historical T11 file set from the immutable,
    // reviewed candidate commit. The current canonical modules may evolve
    // without re-signing old T11 evidence. Keep current-path regular-file
    // and no-symlink checks above for all 25 source/test files.
    const original=spawnSync("git",["show",T11_REVIEWED_COMMIT+":"+ref.path],
      {cwd:resolve(root),encoding:null,maxBuffer:4_000_000});
    if(original.error||original.status!==0||
       !Buffer.isBuffer(original.stdout)) deny("historical T11 Git blob unavailable");
    bytes=original.stdout;
    if(ref.path===T11_ORIGINAL_POSTGRES.path &&
       blobSha(bytes)!==T11_ORIGINAL_POSTGRES.gitBlobSha)
      deny("historical T11 Postgres code drift");
    if(ref.path===T11_T10_FOLLOWUP.path){
      if(blobSha(bytes)!==T11_T10_FOLLOWUP.originalBlobSha)
        deny("original T11 T10 regression provenance drift");
      const followup=spawnSync("git",
        ["show",T11_T10_FOLLOWUP.commit+":"+ref.path],
        {cwd:resolve(root),encoding:null,maxBuffer:4_000_000});
      if(followup.error||followup.status!==0||
         !Buffer.isBuffer(followup.stdout))
        deny("reviewed T11 T10 follow-up unavailable");
      bytes=followup.stdout;
      if(blobSha(bytes)!==T11_T10_FOLLOWUP.reviewedBlobSha)
        deny("reviewed T11 T10 follow-up drift");
    }
  }
  if(blobSha(bytes)!==ref.gitBlobSha) deny("pinned file drift: "+ref.path);
  return bytes.toString("utf8");
}

function expectedRefs(refs, paths) {
  if(!Array.isArray(refs) || refs.length!==paths.length ||
    JSON.stringify(refs.map(x=>x?.path))!==JSON.stringify(paths)) deny("reviewed evidence path set changed");
}

export async function verifyUlcT11DocumentationCandidate(root, supplied=null) {
  const repositoryRoot=resolve(root);
  const evidence=supplied ?? JSON.parse(await readFile(join(repositoryRoot,
    "apps/ulc-linz/privacy/t11-documentation-candidate-attestation.json"),"utf8"));
  if(!keys(evidence,["schemaVersion","appId","attestationId","scope","candidateOnly",
        "limitations","historicT10","reviewedSource","reviewedTests"]) ||
     evidence.schemaVersion!==1 || evidence.appId!=="ulc-linz" ||
     evidence.attestationId!=="t11-documentation-candidate-20261204" ||
     evidence.scope!==SCOPE || evidence.candidateOnly!==true) deny("T11 app/scope mismatch");
  const conditions={
    deployment:"not-authorized",productionMigration:"not-authorized",
    livePostGet:"not-verified",privacyLegalDecision:"not-a-new-approval",
    privateMedia:"disabled",historicalRestore:"promotion-denied",
    historicalT10:"preserved-not-repinned"
  };
  if(!keys(evidence.limitations,Object.keys(conditions)) ||
      Object.keys(conditions).some(k=>evidence.limitations[k]!==conditions[k]))
    deny("release or privacy restriction widened");
  if(!keys(evidence.historicT10,["path","gitBlobSha"]) ||
      JSON.stringify(evidence.historicT10)!==JSON.stringify(HISTORIC)) deny("T10 history altered");
  const old=JSON.parse(await pinnedFile(repositoryRoot,evidence.historicT10));
  if(old.appId!=="ulc-linz" || old.scope!==SCOPE ||
     old.scopeLimitations?.privateMedia!=="disabled" ||
     old.scopeLimitations?.unverifiedHistoricalRestore!=="promotion-denied" ||
     old.scopeLimitations?.actorAndAudit!=="manual-stop") deny("historical T10 scope drift");
  expectedRefs(evidence.reviewedSource,SOURCE_PATHS);
  expectedRefs(evidence.reviewedTests,TEST_PATHS);
  const sources=new Map();
  for(const ref of evidence.reviewedSource) sources.set(ref.path,await pinnedFile(repositoryRoot,ref));
  for(const ref of evidence.reviewedTests) await pinnedFile(repositoryRoot,ref);
  const text=path=>sources.get(path) ?? deny("unreviewed security source");
  const http=text("apps/ulc-linz/worker/training-documentation-http.ts");
  if(http.split("trainingDocumentationGroupScope.canAccessSubject(").length!==4)
    deny("HTTP day/start/mutation group checks incomplete");
  one(http, "runtime.trainingDocumentationGroupScope.listVisible(");
  one(http, "access.actorPrincipalId");
  one(http, "subjectId !== access.subjectId");
  one(http, "status: 201");
  const group=text("apps/ulc-linz/worker/training-documentation-group-scope.ts");
  for(const phrase of ["source_role","ended_at IS NULL","trainer.is_active = true",
    "g.is_active = true","appbasis_trainer_group_membership",
    "ag.started_on <= CURRENT_DATE","ag.ended_on >= CURRENT_DATE"])
    one(group,phrase);
  const actor=text("apps/ulc-linz/worker/training-documentation-write-actor.ts");
  for(const phrase of ["FOR SHARE","FOR SHARE OF ag, athlete, g, tg, trainer",
    "appbasis_permission_principal_revoke","ulc_linz_membership",
    "appbasis_trainer_group_membership","authenticatedIdentityId"])
    one(actor,phrase);
  const postgres=text("apps/ulc-linz/worker/postgres.ts");
  one(postgres,"writeGuard: assertUlcLiveTrainingDocumentationActor");
  one(postgres,"createUlcDocumentationGroupScope(applicationSql)");
  const repository=text("modules/training-documentation/src/postgres-repository.ts");
  if(repository.split("this.#writeGuard(transaction,").length < 3)
    deny("transactional guard must cover initial and revision writes");
  const sql=text(MIGRATION);
  for(const phrase of ["ALTER COLUMN source_plan_id DROP NOT NULL",
    "ALTER COLUMN source_plan_revision DROP NOT NULL","source_plan_id IS NULL",
    "source_plan_revision IS NULL","source_plan_id IS NOT NULL",
    "source_plan_revision IS NOT NULL"]) one(sql,phrase);
  if(/\b(?:DROP\s+TABLE|TRUNCATE|DELETE\s+FROM|UPDATE\s+)\b/i.test(sql))
    deny("non-additive destructive SQL in T11 migration");
  const protectedEntry=text("apps/ulc-linz/worker/production-protected.ts");
  for(const phrase of ["exerciseCatalogMediaStore: null",
    "standard-module-protected-production","protected-production-verified-subject",
    "trainingDocumentationRuntimeMode: \"protected-production\"",
    "require-live-training-actor-transaction"]) one(protectedEntry,phrase);
  const manifest=JSON.parse(text("apps/ulc-linz/appbasis.database.json"));
  const paths=manifest?.owners?.flatMap(x=>x.migrations??[]) ?? [];
  const doc=manifest?.owners?.find(x=>x.id==="training-documentation");
  if(manifest.application!=="ulc-linz" || manifest.owners?.length!==8 ||
     paths.length!==48 || new Set(paths).size!==48 ||
     doc?.schemaVersion!==3 || doc.migrations?.length!==3 ||
     doc.migrations[2]!==MIGRATION)
    deny("canonical 48-migration documentation-v3 manifest mismatch");
  const module=JSON.parse(text("modules/training-documentation/appbasis.module.json"));
  if(module.moduleId!=="training-documentation" ||
      module.database?.schemaVersion!==3 ||
      JSON.stringify(module.database.migrations)!==JSON.stringify(doc.migrations))
    deny("module migration manifest mismatch");
  const inventory=JSON.parse(text("apps/ulc-linz/privacy/m5-data-inventory.json"));
  const owner=inventory.persistentOwners?.find(x=>x.id==="training-documentation");
  if(owner?.schemaVersion!==3 || inventory.repositorySchemaReview?.declaredMigrationCount!==48 ||
    !inventory.repositorySchemaReview?.newlyRecordedMigrations?.includes(MIGRATION) ||
    inventory.repositorySchemaReview?.readiness!=="blocked-do-not-interpret-as-operator-approval")
      deny("privacy inventory or operator stop guard missing");
  for(const id of ["exercise-catalog","training-blocks","training-documentation"]){
    const generic=JSON.parse(await readFile(join(repositoryRoot,"modules",id,"appbasis.production.json"),"utf8"));
    if(generic.status!=="blocked" || generic.requirements?.lifecycle!=="blocked" ||
        generic.evidence?.lifecycle?.length!==0) deny("unreviewed standard-module promotion");
  }
  return Object.freeze({
    status:"candidate-technical-only",verifiedSourceCount:SOURCE_PATHS.length,
    verifiedTestCount:TEST_PATHS.length,manifestMigrationCount:48,
    legalApproved:false,deploymentAuthorized:false,productionMigrationAuthorized:false,
    liveFunctionalAcceptance:false
  });
}
