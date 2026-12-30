/** Exact one-time V27 Worker-first admission; never applies migration or ACL. */
import {AP18_UPLOAD} from "./ulc-linz-production-only-ap18-recovery.mjs";
import {ap18ExactPaths} from "./ulc-linz-production-only-ap18.mjs";
import {verifyV27SourceContract,assertV27DatabaseReadOnly} from "./ulc-linz-v27-release-readiness.mjs";
import {V27_PROTECTED_RETENTION_ROLE,V27_RETENTION_BASE_ACL,V27_TABLES,buildV27ProtectedAclPlan} from "./ulc-linz-v27-protected-acl.mjs";
const SHA=/^[a-f0-9]{40}$/;
const must=(v,why)=>{if(!v)throw Error("V27 admission STOP: "+why);};
export const V27_MODE="reviewed-v27-worker-first";
export const V27_BRANCH="athletenrechte-source";
export const V27_PR=1038;
export const V27_REVIEWED_HEAD="252c82d6e48e9b5b51345edbab39021246ac08a9";
export const V27_REVIEWED_TREE="bebf47a7ee92e47f19c70b5ad9da6bac627e98ba";
export const V27_BASE=Object.freeze({
  sourceSha:"daacf4d06594dc6c8a1f81fff210a73b2152daac",
  productionVersion:AP18_UPLOAD.version,deploymentReceiptId:8770927282,
  runId:51161418017,environment:"ulc-linz-production-only-evidence",
});
const paths=s=>s.split("\n").map(x=>Object.freeze({status:x[0],path:x.slice(2)}));
export const V27_SOURCE_PATHS=Object.freeze(paths(`M .github/workflows/m5-ulc-protected-lifecycle-operations.yml
A apps/ulc-linz/proposals/athlete-module-access/README.md
A apps/ulc-linz/proposals/athlete-module-access/acl-contract.json
A apps/ulc-linz/proposals/athlete-module-access/compatibility.json
A apps/ulc-linz/proposals/athlete-module-access/migrations/0026_ulc_linz_athlete_module_scope.sql
A apps/ulc-linz/proposals/athlete-module-access/privacy-overlay.json
A apps/ulc-linz/test/athlete-module-scope.test.ts
A apps/ulc-linz/test/athlete-role-change-flow.ts
A apps/ulc-linz/test/athlete-subject-scope-sql.test.ts
A apps/ulc-linz/test/athlete-v27-migration-contract.test.ts
A apps/ulc-linz/test/athlete-v27-privacy-flow.ts
A apps/ulc-linz/test/athlete-videolab-access.test.ts
A apps/ulc-linz/test/athlete-videolab-flow.ts
M apps/ulc-linz/test/technical-admin-list-hidden.test.ts
M apps/ulc-linz/test/user-admin-invitations-ui.test.ts
M apps/ulc-linz/test/user-admin-ui.test.ts
M apps/ulc-linz/test/videolab-postgres.postgres.e2e.test.ts
A apps/ulc-linz/worker/athlete-module-scope.ts
A apps/ulc-linz/worker/athlete-subject-scope-sql.ts
M apps/ulc-linz/worker/athlete-user-provisioning.ts
A apps/ulc-linz/worker/athlete-v27-export.ts
A apps/ulc-linz/worker/athlete-v27-privacy.ts
A apps/ulc-linz/worker/athlete-videolab-access.ts
A apps/ulc-linz/worker/athlete-videolab-http.ts
M apps/ulc-linz/worker/index.ts
M apps/ulc-linz/worker/postgres.ts
M apps/ulc-linz/worker/protected-lifecycle-credential-operation.ts
M apps/ulc-linz/worker/protected-lifecycle-operations.ts
A apps/ulc-linz/worker/protected-retention-binding.ts
M apps/ulc-linz/worker/retention.ts
M apps/ulc-linz/worker/scope-persistence.ts
M apps/ulc-linz/worker/ui.ts
M apps/ulc-linz/worker/user-admin-ui.ts
A apps/ulc-linz/worker/user-role-change.ts
M apps/ulc-linz/worker/videolab-http.ts
M apps/ulc-linz/worker/videolab-postgres.ts
M package.json
M tooling/ULC-LINZ-RELEASE.md
M tooling/ulc-linz-k2-backup-plan.mjs
M tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs
M tooling/ulc-linz-m5-lifecycle-executor-binding.mjs
A tooling/ulc-linz-v27-protected-acl.mjs
A tooling/ulc-linz-v27-protected-acl.test.mjs
A tooling/ulc-linz-v27-release-readiness.mjs
A tooling/ulc-linz-v27-release-readiness.test.mjs
A tooling/ulc-linz-v27-restore-shape.mjs
A tooling/ulc-linz-v27-retention-hyperdrive.mjs`));
export const V27_POLICY_PATHS=Object.freeze(paths(`M .github/workflows/ulc-linz-production-only-release.yml
M tooling/ulc-linz-production-only-ap13.mjs
A tooling/ulc-linz-production-only-v27.mjs
A tooling/ulc-linz-production-only-v27.test.mjs
M tooling/ulc-linz-production-only-release.mjs
M tooling/ulc-linz-release-v2-admission.mjs
M tooling/ulc-linz-release-v2-admission.test.mjs
M tooling/ulc-linz-production-only-workflow.test.mjs
M tooling/ULC-LINZ-RELEASE.md
M apps/ulc-linz/proposals/athlete-module-access/compatibility.json
M apps/ulc-linz/test/athlete-v27-migration-contract.test.ts
M apps/ulc-linz/test/ap15-schema-readiness.test.ts
M apps/ulc-linz/tsconfig.json
M apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts
M apps/ulc-linz/worker/videolab-schema-readiness.ts
M apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts
M apps/ulc-linz/worker/training-block-verified-runtime-readiness.ts
M apps/ulc-linz/worker/training-documentation-production-readiness.ts
A apps/ulc-linz/worker/v27-schema-contract.ts
M tooling/ulc-linz-v27-release-readiness.mjs
M tooling/ulc-linz-v27-release-readiness.test.mjs
M tooling/ulc-linz-v27-restore-shape.mjs
M tooling/ulc-linz-b36-runtime-delete-predicate.test.mjs
M tooling/ulc-linz-k03c-canonical-parity.test.mjs`));
export const V27_FINAL_PATHS=Object.freeze([...new Map([...V27_POLICY_PATHS,...V27_SOURCE_PATHS].map(x=>[x.path,x])).values()]);
const roles=Object.freeze({databaseName:"neondb",ownerRole:"neondb_owner",runtimeRole:"ulc_linz_application",backupRole:"ulc_linz_backup",retentionRole:V27_PROTECTED_RETENTION_ROLE});
export const V27_ROLES=roles;
export function verifyV27Admission({baseline,mainSha,pr,compare,changes,confirmation,evidence}={}){
  must(Object.entries(V27_BASE).every(([k,v])=>baseline?.[k]===v)&&SHA.test(mainSha||"")&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&
    pr?.number===V27_PR&&pr.head?.ref===V27_BRANCH&&pr.head.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
    pr.head.repo.owner?.login==="martinirrgeher-cloud"&&pr.user?.login==="martinirrgeher-cloud"&&pr.base?.ref==="main"&&
    pr.merged===true&&pr.merge_commit_sha===mainSha&&typeof pr.merged_at==="string"&&
    SHA.test(pr.head.sha||"")&&pr.head.sha!==V27_REVIEWED_HEAD&&
    compare?.status==="ahead"&&compare.total_commits===1&&compare.commits?.length===1&&
    compare.commits[0]?.sha===mainSha&&compare.commits[0]?.parents?.length===1&&compare.commits[0].parents[0].sha===V27_BASE.sourceSha,
    "exact predecessor, final PR, direct squash and SHA GO");
  must(evidence?.verifiedRecoveryReceipt===true&&evidence.verifiedFinalPRGates===true&&
    evidence.finalPolicyRequired===true&&evidence.uniqueFinalPR===true&&evidence.verifiedFinalSourceTree===true&&
    evidence.verifiedOriginalTree===true&&evidence.verifiedContract===true&&
    evidence.reviewBase===V27_BASE.sourceSha&&evidence.squashParent===V27_BASE.sourceSha&&
    ap18ExactPaths(evidence.policyChanges,V27_POLICY_PATHS)&&ap18ExactPaths(changes,V27_FINAL_PATHS),
    "exact source/contract/CI/policy inventory drift");
  return true;
}

/** All existing lifecycle grants are verified, not inferred from the new-table
 * ACLs. The sole column grant is the harmless description column for row locks.
 * No table/sequence ownership, role inheritance, grant options or broad grants. */
export async function assertV27RetentionAcl(tx,{phase,v28=false}){
  must(["pre","post"].includes(phase)&&(!v28||phase==="post"),"explicit DB phase");
  const mode=await tx.unsafe("SHOW transaction_read_only");
  must(mode.length===1&&mode[0].transaction_read_only==="on","retention ACL requires read-only transaction");
  const t=V27_PROTECTED_RETENTION_ROLE;
  const f=await tx.unsafe(`SELECT
    EXISTS(SELECT 1 FROM pg_roles WHERE rolname=$1 AND rolcanlogin AND NOT rolinherit AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) AND
    NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname=$1)
    AND NOT has_schema_privilege($1,'public','CREATE')
    AND has_schema_privilege($1,'public','USAGE')
    AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND pg_has_role($1,c.relowner,'MEMBER')) AS ready`,[t]);
  must(f.length===1&&f[0].ready===true,"retention login/ownership/role inheritance");
  const expect={...V27_RETENTION_BASE_ACL};
  if(phase==="post")for(const table of V27_TABLES)expect[table]=table.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
  if(v28)expect.ulc_linz_athlete_module_delegation=["SELECT","DELETE"];
  const flags=await tx.unsafe(`SELECT c.relname,p,has_table_privilege($1,c.oid,p) AS allowed,
    has_table_privilege($1,c.oid,p||' WITH GRANT OPTION') AS grantable
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
    WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')`,[t]);
  must(Object.keys(expect).every(table=>flags.filter(f=>f.relname===table).length===8)&&flags.every(f=>
    f.allowed===(expect[f.relname]??[]).includes(f.p)&&f.grantable===false),"retention effective table ACL drift");
  const attrs=await tx.unsafe(`SELECT c.relname,a.attname,acl.privilege_type,acl.is_grantable
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN LATERAL aclexplode(a.attacl) acl WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped
      AND (acl.grantee=0 OR acl.grantee=(SELECT oid FROM pg_roles WHERE rolname=$1))`,[t]);
  must(attrs.length===(v28?2:1)&&attrs.every(a=>a.privilege_type==="UPDATE"&&a.is_grantable===false)&&
    attrs.filter(a=>a.relname==="appbasis_permission_role"&&a.attname==="description").length===1&&
    (!v28||attrs.filter(a=>a.relname==="ulc_linz_athlete_module_delegation"&&a.attname==="actor_principal_id").length===1),"retention column ACL drift");
  const seq=await tx.unsafe(`SELECT c.relname,p,has_sequence_privilege($1,c.oid,p) AS allowed,
    has_sequence_privilege($1,c.oid,p||' WITH GRANT OPTION') AS grantable
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN unnest(ARRAY['USAGE','SELECT','UPDATE']) p WHERE n.nspname='public' AND c.relkind='S'`,[t]);
  const names=["ulc_linz_lifecycle_audit_event_id_seq","appbasis_permission_administration_audit_event_id_seq"];
  must(names.every(n=>seq.filter(f=>f.relname===n).length===3)&&seq.every(f=>f.allowed===(names.includes(f.relname)&&f.p==="USAGE")&&f.grantable===false),"retention sequence ACL drift");
  return true;
}
export async function verifyV27ReleaseDatabase(tx,phase){
  verifyV27SourceContract();
  return await verifyV27DatabaseAndAcl(tx,phase);
}
// Dedicated authenticated V28 Worker-first path. V27 generic source checks
// remain strict and all existing SQL/ACL checks are shared without change.
export async function verifyV27ReleaseDatabaseForV28WorkerFirst(tx){
  const {verifyV28WorkerFirstV27SourceContract}=await import("./ulc-linz-production-only-v28-predecessor-source.mjs");
  verifyV28WorkerFirstV27SourceContract();
  return await verifyV27DatabaseAndAcl(tx,"post");
}
export async function verifyV27ReleaseDatabaseForV28Update(tx){
  const {verifyV28WorkerFirstV27SourceContract}=await import("./ulc-linz-production-only-v28-predecessor-source.mjs");
  verifyV28WorkerFirstV27SourceContract();
  const proof=await verifyV27DatabaseAndAcl(tx,"post",true);
  const {assertV28RuntimePost}=await import("./ulc-linz-production-only-v28-migration.mjs");
  await assertV28RuntimePost(tx);
  return proof;
}
async function verifyV27DatabaseAndAcl(tx,phase,v28=false){
  const read=v28?(await import("./ulc-linz-production-only-v28-update.mjs")).assertV28InheritedDatabaseReadOnly:assertV27DatabaseReadOnly;
  const proof=await read(tx,{...roles,phase});
  await assertV27RetentionAcl(tx,{phase,v28});
  if(phase==="post"){
    const rows=await tx.unsafe(`SELECT count(*)::int=3 AND bool_and(
      NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM unnest(string_to_array($2,',')) r
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
        WHERE has_table_privilege(r,c.oid,p||' WITH GRANT OPTION'))
      ) AS ready FROM pg_class c WHERE c.relnamespace='public'::regnamespace
      AND c.relname=ANY(string_to_array($1,','))`,[V27_TABLES.join(","),[roles.runtimeRole,roles.backupRole,roles.retentionRole].join(",")]);
    must(rows.length===1&&rows[0].ready===true,"V27 column or inherited grant-option drift");
  }
  return proof;
}
/** Only the exact separately approved migration plan is handed to the operator.
 * No SQL execution authority. Reverify receipt + backup + restore externally. */
export function planV27Migration({mainSha,workerReceiptVerified,preflight,backupRestoreVerified,confirmation}={}){
  must(SHA.test(mainSha||"")&&confirmation==="ULC-V27-MIGRATION-APPROVED:"+mainSha&&
    workerReceiptVerified===true&&backupRestoreVerified===true&&preflight?.status==="pre-migration-read-only-pass"&&
    preflight.tables===78&&preflight.allowsRelease===false,"migration requires signed Worker, isolated backup/restore and separate SHA GO");
  const contract=verifyV27SourceContract();
  return Object.freeze({status:"source-only",automaticApply:false,mainSha,migration:contract.migration,
    acl:buildV27ProtectedAclPlan(roles).migrationGrants});
}
