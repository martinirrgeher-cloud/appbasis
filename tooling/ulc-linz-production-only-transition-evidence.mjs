// AP26.4b – source-only contract for additive schema transitions.
// The evaluator validates scope and completeness of reported observations,
// not their authenticity. It never authorizes a release, migration or restore.
import {createHash} from "node:crypto";
import {projectUlcSchemaCatalog,reviewedUlcInventoryIdentity} from "./ulc-linz-production-only-schema-catalog.mjs";
import {verifyK2RestoreAdmission} from "./ulc-linz-production-only-restore-admission.mjs";
import {ulcSchemaInventoryProfiles} from "../apps/ulc-linz/worker/schema-inventory-contract.ts";

const sha=/^[a-f0-9]{40}$/, digest=/^[a-f0-9]{64}$/;
const hash=value=>createHash("sha256").update(value).digest("hex");
const must=(value,reason)=>{if(!value)throw Error("SCHEMA TRANSITION STOP: "+reason);};
const isDigest=value=>typeof value==="string"&&digest.test(value);
const isSha=value=>typeof value==="string"&&sha.test(value);
const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const exactKeys=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const safeId=value=>Number.isSafeInteger(value)&&value>0;
const canonicalTime=value=>typeof value==="string"&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

// Stable semantic IDs, independent of the schema version or test filename.
// No optional/skip result for a persistent additive transition.
const checks=Object.freeze({
  "pre:inventory":"pre",
  "pre:object-shape":"pre",
  "pre:legacy-runtime":"pre",
  "post:inventory":"post",
  "post:object-shape":"post",
  "post:structure-drift-denied":"post",
  "post:runtime-acl":"post",
  "post:unauthorized-acl-denied":"post",
  "post:tenant-fence":"post",
  "post:tenant-race-denied":"post",
  "post:privacy-export":"post",
  "post:privacy-retention":"post",
  "post:privacy-erasure-all-owners":"post",
  "post:privacy-foreign-scope-denied":"post",
  "post:compatible-runtime":"post",
  "post:unsealed-feature-denied":"post",
  "backup:authenticated-archive":"post",
  "restore:inventory":"restore",
  "restore:object-shape":"restore",
  "restore:row-parity":"restore",
  "restore:acl-and-tenant-fence":"restore",
  "restore:erasure-reconciliation":"restore",
  "restore:compatible-runtime":"restore",
  "recovery:verified-compatible-build":"recovery",
});
export const ULC_TRANSITION_CHECKS=Object.freeze(Object.entries(checks).map(([id,phase])=>Object.freeze({id,phase})));
const compiledIds=new Set(["pre:legacy-runtime","post:compatible-runtime","restore:compatible-runtime","restore:acl-and-tenant-fence"]);
const inventoryIds=new Set(["pre:inventory","post:inventory","restore:inventory"]);

// The pre/post inventory is derived from the exact pinned SQL and compatibility
// bytes via the existing AP26.4a catalogue; no caller-provided expected counts.
export function buildUlcTransitionPlan({read,registry,sourceSha,fromVersion,toVersion}={}){
  must(isSha(sourceSha)&&Number.isSafeInteger(fromVersion)&&toVersion===fromVersion+1,"invalid source or transition");
  const profiles=ulcSchemaInventoryProfiles(registry);
  const target=profiles.find(p=>p.version===toVersion);
  must(target&&profiles.some(p=>p.version===fromVersion),"unsupported modern transition");
  const catalog=projectUlcSchemaCatalog(read,registry,toVersion);
  const bytes=read(target.contractPath);
  must((typeof bytes==="string"||Buffer.isBuffer(bytes))&&hash(bytes)===target.contractSha256,"contract changed after projection");
  const contract=JSON.parse(bytes.toString());
  const migration=contract.migration;
  must(isDigest(migration.sha256),"missing migration digest");
  const pre=reviewedUlcInventoryIdentity(catalog,fromVersion),post=reviewedUlcInventoryIdentity(catalog,toVersion);
  const body={
    formatVersion:1,sourceSha,fromVersion,toVersion,
    contractSha256:target.contractSha256,migrationSha256:migration.sha256,
    preInventorySha256:pre.inventorySha256,postInventorySha256:post.inventorySha256,
    preTables:pre.tableCount,postTables:post.tableCount,
  };
  return Object.freeze({...body,planSha256:hash(JSON.stringify(body))});
}

// Explicit read-only catalogue query for an isolated test adapter. Returns no
// application rows. The caller owns DB isolation and connection lifecycle.
export const ULC_TRANSITION_INVENTORY_SQL="SELECT tablename::text AS name FROM pg_catalog.pg_tables WHERE schemaname='public' ORDER BY tablename::text COLLATE \"C\"";
function observedInventory(tables){
  if(!Array.isArray(tables)||tables.length===0||tables.some(n=>typeof n!=="string"||!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n))||new Set(tables).size!==tables.length)return null;
  return {count:tables.length,sha256:hash([...tables].sort().join("\n"))};
}
export function normalizeUlcTransitionInventory(rows){
  must(Array.isArray(rows)&&rows.every(r=>exactKeys(r,["name"])),"invalid catalogue rows");
  const names=rows.map(r=>r.name);
  must(observedInventory(names),"invalid catalogue inventory");
  return Object.freeze(names);
}

const planKeys=["formatVersion","sourceSha","fromVersion","toVersion","contractSha256","migrationSha256","preInventorySha256","postInventorySha256","preTables","postTables"];
function validPlan(plan){
  return exactKeys(plan,[...planKeys,"planSha256"])&&plan.formatVersion===1&&isSha(plan.sourceSha)&&
    safeId(plan.fromVersion)&&plan.toVersion===plan.fromVersion+1&&safeId(plan.preTables)&&safeId(plan.postTables)&&
    plan.postTables>plan.preTables&&planKeys.filter(k=>k.endsWith("Sha256")).every(k=>isDigest(plan[k]))&&
    plan.planSha256===hash(JSON.stringify(Object.fromEntries(planKeys.map(k=>[k,plan[k]]))));
}
const receiptKeys=["checkId","phase","scope","sourceSha","planSha256","environmentSha256","runId","jobId","proofSha256","observedAt","status"];
// All observations belong to the same explicitly bound isolated rehearsal.
// A separate protected verifier must authenticate run/job/proof references;
// this function is deliberately NOT a substitute for that verifier.
export function assessUlcTransitionObservations({plan,observations,environmentSha256,runId,jobId,now,scope="isolated-postgres"}={}){
  must(validPlan(plan),"invalid transition plan");
  must(["isolated-postgres","isolated-compiled-http"].includes(scope),"unsupported observation scope");
  must(isDigest(environmentSha256)&&safeId(runId)&&safeId(jobId)&&Number.isFinite(now),"invalid rehearsal binding or clock");
  const results=[];
  const rows=Array.isArray(observations)?observations:[];
  const unknown=rows.some(row=>!record(row)||typeof row.checkId!=="string"||!Object.hasOwn(checks,row.checkId)||scope==="isolated-compiled-http"&&!compiledIds.has(row.checkId));
  for(const {id,phase} of ULC_TRANSITION_CHECKS){
    const matches=rows.filter(row=>row?.checkId===id);
    const row=matches[0];
    let reason=null;
    if(matches.length!==1)reason=matches.length?"DUPLICATE_CHECK":"MISSING_CHECK";
    else if(!exactKeys(row,inventoryIds.has(id)?[...receiptKeys,"tables"]:receiptKeys)||
      row.phase!==phase||row.scope!==scope||scope==="isolated-compiled-http"&&!compiledIds.has(id)||row.sourceSha!==plan.sourceSha||
      row.planSha256!==plan.planSha256||row.environmentSha256!==environmentSha256||
      row.runId!==runId||row.jobId!==jobId||!isDigest(row.proofSha256)||
      !canonicalTime(row.observedAt)||Date.parse(row.observedAt)>now)reason="INVALID_OR_FOREIGN_EVIDENCE";
    else if(row.status!=="PASS")reason="CHECK_NOT_PASSED";
    else if(inventoryIds.has(id)){
      const inventory=observedInventory(row.tables);
      const pre=phase==="pre";
      if(!inventory||inventory.count!==(pre?plan.preTables:plan.postTables)||
        inventory.sha256!==(pre?plan.preInventorySha256:plan.postInventorySha256))reason="INVENTORY_MISMATCH";
    }
    results.push(Object.freeze({id,phase,status:reason?"blocked":"reported-pass",reason,
      sourceSha:plan.sourceSha,evidenceRef:reason?null:Object.freeze({runId,jobId,proofSha256:row.proofSha256,observedAt:row.observedAt})}));
  }
  if(unknown)results.push(Object.freeze({id:"inventory:unknown-check",phase:"contract",status:"blocked",reason:"UNKNOWN_CHECK",sourceSha:plan.sourceSha,evidenceRef:null}));
  return Object.freeze({status:results.some(r=>r.status==="blocked")?"blocked":"reported-complete",
    sourceSha:plan.sourceSha,planSha256:plan.planSha256,scope,
    evaluatedAt:new Date(now).toISOString(),checks:Object.freeze(results),
    evidenceAuthenticated:false,operationalAdmissionVerified:false,allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false});
}

// Combine two independently validated scopes, never pretend their database
// environments are identical. A duplicate positive or mismatched run is a STOP.
// This is still a reported diagnostic, not operational evidence authentication.
export function combineUlcIsolatedTransitionReports({plan,postgres,compiled,runId,jobId}={}){
  must(validPlan(plan)&&safeId(runId)&&safeId(jobId),"invalid combined rehearsal binding");
  for(const [report,scope] of [[postgres,"isolated-postgres"],[compiled,"isolated-compiled-http"]]){
    must(report?.sourceSha===plan.sourceSha&&report.planSha256===plan.planSha256&&report.scope===scope&&
      report.evidenceAuthenticated===false&&report.allowsRelease===false&&report.allowsMigration===false&&
      report.allowsRestorePromotion===false&&Array.isArray(report.checks)&&report.checks.length===ULC_TRANSITION_CHECKS.length,
      "invalid or expanded scoped report");
    for(const {id,phase} of ULC_TRANSITION_CHECKS){
      const matches=report.checks.filter(row=>row.id===id);
      must(matches.length===1&&matches[0].phase===phase&&matches[0].sourceSha===plan.sourceSha,"invalid scoped check");
      const row=matches[0];
      if(row.status==="reported-pass")must((scope!=="isolated-compiled-http"||compiledIds.has(id))&&
        row.evidenceRef?.runId===runId&&row.evidenceRef.jobId===jobId&&isDigest(row.evidenceRef.proofSha256),"foreign or expanded scoped check");
      else must(row.status==="blocked","invalid scoped status");
    }
  }
  const combined=ULC_TRANSITION_CHECKS.map(({id})=>{
    const a=postgres.checks.find(c=>c.id===id),b=compiled.checks.find(c=>c.id===id);
    must(!(a.status==="reported-pass"&&b.status==="reported-pass"),"duplicate scoped PASS");
    must(b.status!=="reported-pass"||a.reason==="MISSING_CHECK","compiled scope cannot mask invalid PostgreSQL evidence");
    const chosen=b.status==="reported-pass"?b:a;
    return Object.freeze({...chosen,evidenceScope:chosen.status==="reported-pass"?
      (chosen===b?compiled.scope:postgres.scope):null});
  });
  return Object.freeze({...postgres,scope:"isolated-transition",checks:Object.freeze(combined),
    status:combined.some(c=>c.status==="blocked")?"blocked":"reported-complete",
    evidenceAuthenticated:false,operationalAdmissionVerified:false,allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false});
}

// Reuse the canonical K2 authenticated-marker/age/source verifier unchanged.
// Its current scope is explicitly limited; the generic architecture must not
// promote its structural result into proof of original ACLs, data or erasure.
export function assessUlcOperationalRestore(input){
  const verified=verifyK2RestoreAdmission(input);
  const binding=Object.freeze({
    runId:verified.runId,jobId:verified.jobId,proofSha256:verified.proofSha256,
    sourceSha:verified.runnerSha,expiresAt:verified.expiresAt,
  });
  const result=(id,verified,reason)=>Object.freeze({id,scope:"operational-k2",status:verified?"verified-limited":"blocked",
    reason:verified?null:reason,evidenceRef:binding});
  const checks=Object.freeze([
    result("restore:protected-k2-archive",true,null),
    result("restore:exact-current-schema",verified.exactCurrentSchemaParityProven,"EXACT_SCHEMA_PARITY_NOT_PROVEN"),
    result("restore:row-parity",verified.sourceRowParityProven,"ROW_PARITY_NOT_PROVEN"),
    result("restore:original-acl-parity",verified.originalAclParityProven,"ORIGINAL_ACL_PARITY_NOT_PROVEN"),
    result("restore:erasure-reconciliation",verified.legalDeletionReconciliationProven,"ERASURE_RECONCILIATION_NOT_PROVEN"),
  ]);
  return Object.freeze({status:"blocked",evaluatedAt:verified.evaluatedAt,checks,
    operationalAdmissionVerified:false,allowsRelease:false,allowsRestorePromotion:false});
}
