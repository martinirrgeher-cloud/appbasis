/**
 * T11 versioned protection overlay for the exact private ULC six-module app.
 * This is a new scope review, not a rewrite or silent acceptance of old T10
 * source hashes. Validating it does NOT dispatch, apply SQL or authorize deploy.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFile, lstat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { verifyUlcT11DocumentationCandidate } from "./ulc-linz-t11-candidate-attestation.mjs";

const SCOPE = "private-members-only-six-module-pilot-no-private-minor-media";
const HISTORIC = "apps/ulc-linz/production-scoped-module-lifecycle.json";
const CANDIDATE = "apps/ulc-linz/privacy/t11-documentation-candidate-attestation.json";
const GO = "apps/ulc-linz/privacy/t11-documentation-release-go-20261204.json";
const REVIEWED_OVERRIDE = new Set([
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/training-documentation-write-actor.ts",
  "modules/training-documentation/src/postgres-repository.ts",
]);
const MODULES = ["exercise-catalog","training-blocks","training-documentation"];
const T11_REVIEWED_COMMIT="39e2be22c5340dc01519404d17a3987274f938c1";
const T11_REVIEWED_POSTGRES_PATH="apps/ulc-linz/worker/postgres.ts";
const T11_REVIEWED_POSTGRES_BLOB="bc5e22aaef1305d0cbae0820aacacf70c57d46a1";
function deny(reason){throw new Error("ULC T11 production protection denied: "+reason);}
function exact(value,keys){
 return value && typeof value==="object"&&!Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort())===JSON.stringify([...keys].sort());
}
async function shaBlob(root,path) {
 const bytes=await readFile(join(root,path)).catch(()=>deny("missing protected source: "+path));
 return createHash("sha1").update("blob "+bytes.length+"\0","utf8").update(bytes).digest("hex");
}
// Historical T10→T11 review: reconstruct all previous release evidence from
// the SAME reviewed T11 commit, not mutable main. Retain the exact old T10
// Git blobs and allow ONLY the three explicitly reviewed T11 replacements.
// These hashes make no claim about current runtime readiness or deployment.
function reviewedT11SourceSha(root,path) {
  if(typeof path!=="string"||!/^[-a-zA-Z0-9._/]+$/.test(path)||
     path.split("/").some(part=>!part||part==="."||part===".."))
    deny("invalid historical evidence path");
  const source=spawnSync("git",
    ["show",T11_REVIEWED_COMMIT+":"+path],
    {cwd:root,encoding:null,maxBuffer:4_000_000});
  if(source.error||source.status!==0||!Buffer.isBuffer(source.stdout))
    deny("historical T11 reviewed source unavailable: "+path);
  const bytes=source.stdout;
  const sha=createHash("sha1")
    .update("blob "+bytes.length+"\0","utf8").update(bytes).digest("hex");
  if(path===T11_REVIEWED_POSTGRES_PATH&&sha!==T11_REVIEWED_POSTGRES_BLOB)
    deny("historical T11 reviewed Postgres SHA drift");
  return sha;
}

export async function verifyUlcT11ProtectedProductionComposition(repositoryRoot, supplied=null){
 const root=resolve(repositoryRoot);
 // The pinned candidate verifier validates all new code, SQL, app manifest,
 // privacy schema and tests independently, including 12 negative cases.
 const technical=await verifyUlcT11DocumentationCandidate(root);
 if(technical.status!=="candidate-technical-only" || technical.verifiedSourceCount!==16 ||
    technical.verifiedTestCount!==9 || technical.deploymentAuthorized ||
    technical.productionMigrationAuthorized || technical.legalApproved) {
   deny("independent T11 security attestation incomplete");
 }
 const go=supplied ?? JSON.parse(await readFile(join(root,GO),"utf8"));
 if(!exact(go,["schemaVersion","appId","scope","releaseId","operatorGo",
     "candidateCommit","baseMainCommit","target","migration","bounds",
     "verifiedPreflight","approvedWork"]) || go.schemaVersion!==1 ||
     go.appId!=="ulc-linz" || go.scope!==SCOPE ||
     go.releaseId!=="ulc-t11-documentation-20261204" ||
     go.candidateCommit!=="39e2be22c5340dc01519404d17a3987274f938c1" ||
     go.baseMainCommit!=="dc2b7aa1d59dd7702f7062255cd85fc5866c56f1" ||
     go.approvedWork!=="documentation-planless-and-trainer-current-group-scope-only") {
   deny("operator scope or source candidate drift");
 }
 if(!exact(go.operatorGo,["decision","source","recordedOn","recordedIssue","recordedIssueCommentId"]) ||
    go.operatorGo.decision!=="go" || go.operatorGo.source!=="operator-in-chat" ||
    go.operatorGo.recordedOn!=="2026-12-04" ||
    go.operatorGo.recordedIssue!==716 ||
    go.operatorGo.recordedIssueCommentId!==7415211652) {
   deny("no pinned explicit operator authorization");
 }
 if(!exact(go.target,["neonProjectId","branchId","database","cloudflareWorker"]) ||
    go.target.neonProjectId!=="bold-dew-01343606" ||
    go.target.branchId!=="br-muddy-heart-b1vtydvc" ||
    go.target.database!=="neondb" ||
    go.target.cloudflareWorker!=="appbasis-ulc-linz-production") {
   deny("unapproved release destination");
 }
 if(!exact(go.migration,["path","gitBlobSha","mode","isolatedPreflight","productionApplied"]) ||
     go.migration.path!=="modules/training-documentation/migrations/0002_unplanned_training_documentation.sql" ||
     go.migration.gitBlobSha!=="0f8828228ea347c88bbfd6ef911b202a8f266632" ||
     go.migration.mode!=="additive-only" ||
     go.migration.isolatedPreflight!=="passed-and-discarded" ||
     go.migration.productionApplied!==false ||
     await shaBlob(root,go.migration.path)!==go.migration.gitBlobSha) {
   deny("unreviewed or unverified production DDL");
 }
 const bounds={
   privateMedia:"disabled",historicalRestore:"promotion-denied",
   genericModuleLifecycles:"blocked",productionRelease:"separate-deploy-gate-required",
   historicalT10:"preserved"
 };
 if(!exact(go.bounds,Object.keys(bounds)) ||
     Object.keys(bounds).some(k=>go.bounds[k]!==bounds[k])) {
   deny("release boundaries widened");
 }
 const runs={
   isolatedNeonBranchDeleted:true,backupRunId:47266257510,
   backupEvidenceRunId:47269519077,offlineRestoreRunId:47204717275,
   postgresE2eRunId:47358312529
 };
 if(!exact(go.verifiedPreflight,Object.keys(runs)) ||
     Object.keys(runs).some(k=>go.verifiedPreflight[k]!==runs[k])) {
   deny("backup, restore or SQL preflight provenance changed");
 }
 const legacy=JSON.parse(await readFile(join(root,HISTORIC),"utf8"));
 const attest=JSON.parse(await readFile(join(root,CANDIDATE),"utf8"));
 if(attest.historicT10?.path!==HISTORIC ||
    await shaBlob(root,HISTORIC)!==attest.historicT10.gitBlobSha ||
    legacy.appId!=="ulc-linz" || legacy.scope!==SCOPE ||
    legacy.scopeLimitations?.privateMedia!=="disabled" ||
    legacy.scopeLimitations?.unverifiedHistoricalRestore!=="promotion-denied" ||
    legacy.scopeLimitations?.ambiguousFreeText!=="manual-stop" ||
    legacy.scopeLimitations?.actorAndAudit!=="manual-stop") {
   deny("historical T10 recorded source or stop conditions changed");
 }
 if(JSON.stringify(legacy.moduleLifecycle.map(x=>x.moduleId))!==
    JSON.stringify(MODULES) || legacy.runtimeGuardEvidence.length!==10 ||
    legacy.productionEntrypoint?.path!=="apps/ulc-linz/worker/production-protected.ts") {
   deny("historical T10 scope or runtime binding changed");
 }
 const newRefs=new Map(
   [...attest.reviewedSource,...attest.reviewedTests].map(x=>[x.path,x.gitBlobSha])
 );
 const oldRefs=[legacy.productionEntrypoint,legacy.productionEntrypointTest,
    ...legacy.runtimeGuardEvidence,...legacy.moduleLifecycle.flatMap(x=>x.evidence)];
 const changed=[];
 for(const ref of oldRefs){
   // The current canonical file may evolve; it must still exist as a
   // regular source, but historical T10/T11 provenance is from the exact
   // reviewed T11 commit. Missing or symlinked live files fail closed.
   const live=await lstat(join(root,ref.path)).catch(()=>
      deny("historical source path missing: "+ref.path));
   if(!live.isFile()||live.isSymbolicLink())
     deny("historical source path is not a regular file: "+ref.path);
   const reviewed=reviewedT11SourceSha(root,ref.path);
   const replaced=reviewed!==ref.gitBlobSha;
   if(replaced){
     if(!REVIEWED_OVERRIDE.has(ref.path) || newRefs.get(ref.path)!==reviewed)
       deny("legacy T10 source changed outside explicitly reviewed T11 code: "+ref.path);
     changed.push(ref.path);
   }
 }
 if(changed.length!==REVIEWED_OVERRIDE.size ||
    changed.some(x=>!REVIEWED_OVERRIDE.has(x))){
   deny("source replacement set not exact");
 }
 return Object.freeze({
   appId:"ulc-linz", scope:SCOPE,
   verifiedModuleIds:Object.freeze([...MODULES]),
   version:"T11-protected-20261204",
   historicalT10Preserved:true,restrictedSourceReplacements:Object.freeze([...changed]),
   releaseScopeGoRecorded:true,
   // A Git evidence check is not database target verification or cloud deploy.
   legalApproved:false,deploymentAuthorized:false,productionMigrationAuthorized:false,
   privateMediaAllowed:false,oldRestorePromotionAllowed:false
 });
}
