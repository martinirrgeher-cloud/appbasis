/** Read-only foundation for regular post-V28 source admission. A schema
 * receipt is evidence of activation, never authorization to release. */
import {V28_MIGRATION_BASE,V28_MIGRATION_ENV,assertV28MigrationReceipt} from "./ulc-linz-production-only-v28-migration.mjs";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {selectRecoveryPRRunInventory} from "./ulc-linz-production-only-review-recovery.mjs";
import {V28_REGULAR_MAX_PENDING_SQUASHES} from "./ulc-linz-production-only-v28-api-budget.mjs";
export const V28_ACTIVATION=Object.freeze({
  policySha:"af0cf985abbaf7f0a10c541231e54c037301e124",policyPr:1077,
  receiptId:8953908571,runId:52711987270,jobId:163136256244,
  migrationSha256:"2bf7137dfbbaaeb78128b241caf088a028bb1860c3c91942868d3067ab17a95a",
  aclSha256:"772a443f521190eedf66bc502303c10826b5cc820a7aea7f40e7fec4a64a8199",
  catalogSha256:"f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9",
});
const must=(v,why)=>{if(!v)throw Error("V28 UPDATE STOP: "+why);};
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const OWNER="martinirrgeher-cloud";
export function verifyV28ActivationAnchor({workerReceipt,workerPayload,receipt,statuses,run,jobs}={}){
  assertV28MigrationReceipt({receipt:workerReceipt,payload:workerPayload});
  const a=V28_ACTIVATION,b=V28_MIGRATION_BASE;
  const p=typeof receipt?.payload==="string"?JSON.parse(receipt.payload):receipt?.payload;
  must(receipt?.id===a.receiptId&&receipt.sha===a.policySha&&receipt.environment===V28_MIGRATION_ENV&&
    receipt.creator?.login==="github-actions[bot]"&&p?.policySha===a.policySha&&p.policyPr===a.policyPr&&
    sha(p.policyReviewedHead)&&p.runId===a.runId&&p.kind==="ulc-v28-schema-migration"&&
    p.workerReceiptId===b.receiptId&&p.workerSourceSha===b.sourceSha&&p.productionVersion===b.productionVersion&&
    p.stageVersion===b.stageVersion&&p.schema==="V28"&&p.status==="committed-runtime-verified"&&
    p.preTables===81&&p.postTables===82&&p.migrationSha256===a.migrationSha256&&p.aclSha256===a.aclSha256&&
    p.catalogSha256===a.catalogSha256&&p.aclChanges===true&&p.workerUploads===0&&p.trafficChanges===0&&
    p.roleChanges===0&&p.secretChanges===0&&p.allowsRelease===false&&p.allowsLegacyRollback===false&&
    p.allowsRestorePromotion===false&&p.fullErasureVerified===false,"exact signed schema activation receipt required");
  must(Array.isArray(statuses)&&statuses[0]?.state==="success"&&statuses[0]?.creator?.login==="github-actions[bot]",
    "schema activation success status absent");
  must(run?.id===a.runId&&run.head_sha===a.policySha&&run.head_branch==="main"&&run.run_attempt===1&&
    run.event==="workflow_dispatch"&&run.status==="completed"&&run.conclusion==="success"&&
    run.actor?.login===OWNER&&run.path===".github/workflows/ulc-linz-production-only-release.yml","schema activation run drift");
  const job=jobs?.jobs?.[0];
  must(jobs?.jobs?.length===1&&job?.id===a.jobId&&job.name==="production-only-worker"&&
    job.run_attempt===1&&job.conclusion==="success"&&Array.isArray(job.steps),"schema activation job drift");
  const step=(prefix,conclusion)=>{
    const matches=job.steps.filter(s=>s.name?.startsWith(prefix));
    return matches.length===1&&matches[0].status==="completed"&&matches[0].conclusion===conclusion;
  };
  must(step("AP24 atomic V28 database migration only and sign separate schema receipt","success")&&
    step("Upload single NEW Production Worker version","skipped")&&
    step("Immutable pre-deploy source/live fence; deploy ONLY checked Production version","skipped")&&
    step("Sign independent Permanent Production-only LIVE receipt","skipped"),"schema-only execution was not isolated from Worker writes");
  return Object.freeze({schema:"V28",schemaReceiptId:a.receiptId,sourceAnchor:a.policySha,
    actualLiveSource:b.sourceSha,actualLiveReceiptId:b.receiptId,allowsRelease:false,allowsMigration:false});
}

// Inherit the historical V27 SQL and role fences against the actual 82-table successor.
import {V27_DATABASE_SHAPE_SQL} from "./ulc-linz-v27-release-readiness.mjs";
import {ulcV28RestoreIntegritySql} from "./ulc-linz-k2-backup-plan.mjs";
import {V27_PROTECTED_RETENTION_ROLE} from "./ulc-linz-v27-protected-acl.mjs";
const tables=["ulc_linz_athlete_module_scope","ulc_linz_athlete_identity_reservation","ulc_linz_user_role_change"];
const privileges=["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"];
export async function assertV28InheritedDatabaseReadOnly(tx,{phase,databaseName,ownerRole,runtimeRole,backupRole,retentionRole}){
  must(phase==="post"&&databaseName==="neondb","explicit production binding");
  const roles=[ownerRole,runtimeRole,backupRole,retentionRole];
  must(roles.every(r=>typeof r==="string"&&/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(r))&&new Set(roles).size===4&&retentionRole===V27_PROTECTED_RETENTION_ROLE,"distinct verified roles required");
  const mode=await tx.unsafe("SHOW transaction_read_only");
  must(mode.length===1&&mode[0]?.transaction_read_only==="on","read-only transaction required");
  const rows=await tx.unsafe(V27_DATABASE_SHAPE_SQL);
  const x=rows[0];
  must(rows.length===1&&x?.database_name===databaseName&&x.runtime_role===runtimeRole&&x.v26===true&&
    Number(x.tables)===82&&x.v27===true&&x.v27_runtime===true,"exact V26/V27 structure");
  const integrity=await tx.unsafe(ulcV28RestoreIntegritySql(databaseName));
  must(integrity.length===1&&integrity[0]?.restored_integrity_ok===true,"historical owner/fence integrity");
  const roleRows=await tx.unsafe(`SELECT rolname,rolsuper,rolcreaterole,rolbypassrls FROM pg_roles WHERE rolname IN ($1,$2,$3,$4)`,roles);
  must(roleRows.length===4&&roleRows.every(r=>r.rolname===ownerRole||(!r.rolsuper&&!r.rolcreaterole&&!r.rolbypassrls)),"non-owner role authority drift");
  const owner=await tx.unsafe("SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog')");
  must(owner.length===1&&owner[0]?.owner===ownerRole,"schema owner mismatch");
  const roleLinks=await tx.unsafe(`SELECT NOT EXISTS(SELECT 1 FROM unnest(string_to_array($1,',')) a
      CROSS JOIN unnest(string_to_array($1,',')) b WHERE a<>b AND a<>$2 AND pg_has_role(a,b,'MEMBER')) AS separate`,[roles.join(","),ownerRole]);
  must(roleLinks.length===1&&roleLinks[0]?.separate===true,"privileged role inheritance");
  for(const table of tables){
    const rel="public."+table;
    const acl=await tx.unsafe(`SELECT NOT EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
      WHERE c.oid=to_regclass($1) AND (a.grantee=0 OR (a.grantee<>c.relowner AND (a.is_grantable OR pg_get_userbyid(a.grantee) NOT IN ($2,$3,$4))))) AS clean`,[rel,runtimeRole,backupRole,retentionRole]);
    must(acl.length===1&&acl[0]?.clean===true,"PUBLIC or grant-option drift");
    for(const [role,allowed] of [[runtimeRole,["SELECT","INSERT"]],[backupRole,["SELECT"]],[retentionRole,table===tables[1]?["SELECT"]:["SELECT","UPDATE","DELETE"]]]){
      const flags=await tx.unsafe("SELECT p,has_table_privilege($1,to_regclass($2),p) AS allowed FROM unnest(string_to_array($3,',')) p",[role,rel,privileges.join(",")]);
      must(flags.length===privileges.length&&flags.every(f=>f.allowed===allowed.includes(f.p)),"effective table ACL drift");
    }
  }
  return {status:"post-migration-read-only-pass",tables:82,allowsRelease:false};
}

import {createHash} from "node:crypto";
export function verifyV28UpdateBuildEvidence({head,run,job,log}={}){
  must(sha(head)&&run?.head_sha===head&&run.conclusion==="success"&&job?.run_id===run.id&&
    job.conclusion==="success"&&job.run_attempt===1&&typeof log==="string","exact canonical CI evidence required");
  const lines=log.split(/\r?\n/).filter(l=>l.includes("ULC CANONICAL JS EVIDENCE "));
  must(lines.length===1,"canonical JS evidence missing or repeated");
  const x=JSON.parse(lines[0].slice(lines[0].indexOf("ULC CANONICAL JS EVIDENCE ")+"ULC CANONICAL JS EVIDENCE ".length));
  must(x.head===head&&Array.isArray(x.files)&&x.files.length===1&&x.files[0]?.path==="canonical-protected.js"&&
    /^[a-f0-9]{64}$/.test(x.files[0]?.hash),"exact canonical JS inventory drift");
  return Object.freeze({status:"verified-isolated",reviewHead:head,runId:run.id,jobId:job.id,
    candidateJsFileSha256:x.files[0].hash,candidateJsManifestSha256:createHash("sha256").update(JSON.stringify(x.files)).digest("hex")});
}
export function verifyV28UnifiedRightsEvidence({head,run,job,log}={}){
  const step="Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18";
  must(sha(head)&&run?.head_sha===head&&run.conclusion==="success"&&job?.run_id===run.id&&
    job.name==="Identity PostgreSQL E2E"&&job.conclusion==="success"&&job.run_attempt===1&&typeof log==="string"&&
    job.steps?.filter(s=>s.name===step).length===1&&job.steps.some(s=>s.name===step&&s.conclusion==="success"&&s.status==="completed"),
    "exact isolated PostgreSQL CI evidence required");
  const marker="AP24.1 UNIFIED RIGHTS REAL PG EVIDENCE ";
  const lines=log.split(/\r?\n/).filter(l=>l.includes(marker));
  must(lines.length===1,"unified rights fixture skipped or ambiguous");
  const x=JSON.parse(lines[0].slice(lines[0].indexOf(marker)+marker.length,lines[0].lastIndexOf("}")+1));
  const keys=["bothRoles","atomicRollback","scopedTarget","staleRejected","revocation","foreignDenied","masterdataReadScope","attendanceRoster","inactiveTrainerSharedAndDelegated"];
  must(x&&Object.keys(x).length===keys.length&&keys.every(k=>x[k]===true),"unified rights fixture incomplete");
  return Object.freeze({runId:run.id,jobId:job.id,reviewHead:head});
}
export function signedV28LiveCompiled(payload){
  must(sha(payload?.v28CompiledReviewHead)&&/^[a-f0-9]{64}$/.test(payload?.v28CompiledJsFileSha256??""),
    "signed live executable hash missing");
  return Object.freeze({status:"verified-isolated",reviewHead:payload.v28CompiledReviewHead,candidateJsFileSha256:payload.v28CompiledJsFileSha256});
}
export function regularV28SourceAnchor({activation,live,payload}={}){
  must(activation?.schema==="V28"&&activation.schemaReceiptId===V28_ACTIVATION.receiptId&&sha(live?.sourceSha),"verified activation required");
  if(live.sourceSha===V28_MIGRATION_BASE.sourceSha){
    must(live.deploymentReceiptId===V28_MIGRATION_BASE.receiptId&&payload?.v28SchemaAtRelease==="V27","first post-migration release baseline drift");
    return activation.sourceAnchor;
  }
  must(payload?.v28SchemaAtRelease==="V28"&&payload.v28SchemaReceiptId===activation.schemaReceiptId&&
    payload.v28WorkerFirstSourceSha===activation.actualLiveSource&&payload.allowsMigration===false&&payload.allowsLegacyRollback===false,
    "signed regular V28 receipt lineage drift");
  return live.sourceSha;
}
/** Fail closed on executable authorization surfaces, including indirect
 * module/core dependencies. No filename allowlist of individual rights
 * adapters can silently omit a new runtime adapter. */
export function requiresV28FunctionalAcceptance(files){
  const classification=classifyReleaseChanges(files);
  return classification.risk==="CRITICAL" || files.some(({path})=>
    /^(?:apps\/ulc-linz\/worker\/|packages\/|modules\/)/.test(path));
}
export function verifyV28FunctionalAcceptance({comments,head,pr}={}){
  must(sha(head)&&pr&&Number.isSafeInteger(pr.number)&&Array.isArray(comments)&&comments.length<100,"functional acceptance evidence incomplete");
  const line="ULC V28 FACHABNAHME PASS: "+head;
  // With an external review, put the acceptance on its own line INSIDE
  // the single owner attestation, preserving the existing recorder contract.
  const matches=comments.filter(c=>c.user?.login===OWNER&&c.user.type==="User"&&c.author_association==="OWNER"&&
    c.issue_url?.endsWith("/issues/"+pr.number)&&c.updated_at===c.created_at&&
    Date.parse(c.created_at)>=Date.parse(pr.created_at)&&Date.parse(c.created_at)<Date.parse(pr.merged_at)&&
    c.body?.split(/\r?\n/).filter(l=>l.trim()===line).length===1);
  must(matches.length===1,"owner functional acceptance on exact reviewed PR HEAD required before merge/deployment");
  return true;
}

// Enumerate the complete pending first-parent chain before reading any
// segment evidence. No merge commit, skipped squash or rewritten anchor.
export function regularV28SquashChain({baseSha,headSha,git,maintenanceBridge=false}={}){
  must(sha(baseSha)&&sha(headSha)&&baseSha!==headSha&&typeof git==="function"&&
    git("merge-base","--all",baseSha,headSha)===baseSha,"exact V28 source ancestry required");
  const commits=git("rev-list","--first-parent","--reverse",baseSha+".."+headSha).split("\n").filter(Boolean);
  must(commits.length>=1&&commits.length<=(maintenanceBridge===true?32:V28_REGULAR_MAX_PENDING_SQUASHES)&&commits.at(-1)===headSha&&
    commits.every(sha)&&new Set(commits).size===commits.length,"V28 pending chain outside bounded corridor");
  let previousSha=baseSha;
  return commits.map(mergedSha=>{
    must(git("show","-s","--format=%P",mergedSha)===previousSha,"V28 source segment is not one linear squash");
    const segment=Object.freeze({previousSha,mergedSha});
    previousSha=mergedSha;
    return segment;
  });
}

// Branch-qualified GitHub inventory is essential: a successor PR may
// intentionally reuse the exact same HEAD on a different branch. The
// retained historical PR-lifetime validator still rejects repeats on the
// selected PR, missing/mixed branch history, and ambiguous ownership.
export async function readRegularV28PRChecks({pr,branchPrs,github,requireCanonical=true,requirePolicy=true}={}){
  must(sha(pr?.head?.sha)&&typeof pr.head.ref==="string"&&pr.head.ref.length>0&&typeof github==="function","PR workflow identity missing");
  const configs={ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",policy:"ulc-linz-production-only-source-policy.yml",canonical:"ulc-linz-k03c-canonical-build.yml"};
  return Object.fromEntries(await Promise.all(Object.entries(configs).map(async([key,file])=>{
    const raw=await github("/actions/workflows/"+file+"/runs?event=pull_request&head_sha="+pr.head.sha+"&branch="+encodeURIComponent(pr.head.ref)+"&per_page=100&page=1");
    const inventory=selectRecoveryPRRunInventory({pr,branchPrs,inventory:raw});
    const optional=(key==="canonical"&&!requireCanonical)||(key==="policy"&&!requirePolicy);
    if(optional&&inventory.total_count===0)return [key,{inventory,jobs:{total_count:0,jobs:[]}}];
    must(inventory.total_count===1,"exactly one PR-specific V28 workflow required: "+key);
    const run=inventory.workflow_runs[0];
    must(Number.isSafeInteger(run.id)&&run.id>0,"invalid V28 workflow run id");
    return [key,{inventory,jobs:await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1")}];
  })));
}
