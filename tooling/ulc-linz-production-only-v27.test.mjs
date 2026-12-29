import test from "node:test";
import assert from "node:assert/strict";
import {currentV27WorkflowMatches,withHistoricalV27Source} from "./test-fixtures/ulc-linz-v27-historical-source.mjs";
import {admitV2Release} from "./ulc-linz-release-v2-admission.mjs";
const SHA="b".repeat(40),HEAD="d".repeat(40),PREVIOUS="a".repeat(40);
const compare={status:"ahead",total_commits:1,commits:[{sha:SHA}]};
const maintenancePr=(number,commit,head)=>({
  number,merged:true,merged_at:"2026-12-23T09:00:00Z",merge_commit_sha:commit,base:{ref:"main"},
  head:{sha:head,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"}
});
const summary=commit=>({user:{login:"chatgpt-codex-connector[bot]"},body:"<!-- codex-review-state:v1 "+
  JSON.stringify({code_review:{commit_sha:commit,status:"completed",has_any_findings:false,has_unresolved_findings:false}})+" -->"});
const good={mainSha:SHA,reviews:[],comments:[],issueComments:[summary(HEAD)],mainCiPassed:true};
import {V27_BASE,V27_BRANCH,V27_PR,V27_MODE,V27_FINAL_PATHS,V27_POLICY_PATHS,V27_REVIEWED_HEAD,
  verifyV27Admission,planV27Migration,assertV27RetentionAcl} from "./ulc-linz-production-only-v27.mjs";
import {V27_RETENTION_BASE_ACL,V27_TABLES} from "./ulc-linz-v27-protected-acl.mjs";
const v27pr={...maintenancePr(V27_PR,SHA,HEAD),head:{...maintenancePr(V27_PR,SHA,HEAD).head,ref:V27_BRANCH}};
const v27proof={verifiedRecoveryReceipt:true,verifiedFinalPRGates:true,finalPolicyRequired:true,
  uniqueFinalPR:true,verifiedFinalSourceTree:true,verifiedOriginalTree:true,verifiedContract:true,
  reviewBase:V27_BASE.sourceSha,squashParent:V27_BASE.sourceSha,policyChanges:V27_POLICY_PATHS};
const v27good={...good,baseline:V27_BASE,pr:v27pr,
  compare:{...compare,commits:[{sha:SHA,parents:[{sha:V27_BASE.sourceSha}]}]},
  changes:V27_FINAL_PATHS,v27Evidence:v27proof,confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
test("V27 admission exact AP18 receipt, final PR head, policy and CI; no generic bypass",()=>{
  assert.equal(verifyV27Admission({...v27good,evidence:v27proof}),true);
  const plan=admitV2Release(v27good);
  assert.equal(plan.sourceMode,V27_MODE);
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration,undefined);
  for(const key of ["verifiedRecoveryReceipt","verifiedFinalPRGates","finalPolicyRequired","uniqueFinalPR",
    "verifiedFinalSourceTree","verifiedOriginalTree","verifiedContract"]){
    assert.throws(()=>admitV2Release({...v27good,v27Evidence:{...v27proof,[key]:false}}),/V27 admission STOP/);
  }
  for(const variant of [
    {baseline:{...V27_BASE,deploymentReceiptId:1}},
    {pr:{...v27pr,head:{...v27pr.head,sha:V27_REVIEWED_HEAD}}},
    {pr:{...v27pr,number:1039}},
    {compare:{...compare,commits:[{sha:SHA,parents:[{sha:PREVIOUS}]}]}},
    {changes:V27_FINAL_PATHS.slice(1)},
    {changes:[...V27_FINAL_PATHS,{status:"M",path:"apps/ulc-linz/worker/other.ts"}]},
    {confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},
    {v27Evidence:{...v27proof,policyChanges:V27_POLICY_PATHS.slice(1)}},
  ])assert.throws(()=>admitV2Release({...v27good,...variant}),/V27 admission STOP/);
  for(const variant of [{v27Evidence:undefined},{mainCiPassed:false},{issueComments:[summary(V27_REVIEWED_HEAD)]},
    {presentation:{}},{maintenanceEvidence:{}}])
    assert.throws(()=>admitV2Release({...v27good,...variant}),/ULC RELEASE V2 STOP/);
});
test("V27 migration is separate exact-SHA source-only handoff, never automatic",async()=>{
  const ready={mainSha:SHA,workerReceiptVerified:true,backupRestoreVerified:true,
    preflight:{status:"pre-migration-read-only-pass",tables:78,allowsRelease:false},
    confirmation:"ULC-V27-MIGRATION-APPROVED:"+SHA};
  const checkPlan=plan=>{
    assert.equal(plan.status,"source-only");
    assert.equal(plan.automaticApply,false);
    assert.equal(plan.migration.version,27);
    assert.equal(plan.acl.length,12);
  };
  await withHistoricalV27Source(({admission,replaceWorkflow})=>{
    checkPlan(admission.planV27Migration(ready));
    replaceWorkflow("unreviewed workflow bytes");
    assert.throws(()=>admission.planV27Migration(ready),/V27 READINESS STOP: pinned source drift/);
  });
  if(currentV27WorkflowMatches())checkPlan(planV27Migration(ready));
  else assert.throws(()=>planV27Migration(ready),/V27 READINESS STOP: pinned source drift/);
  for(const variant of [{workerReceiptVerified:false},{backupRestoreVerified:false},
    {confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA},{preflight:{...ready.preflight,tables:81}}])
    assert.throws(()=>planV27Migration({...ready,...variant}),/V27 admission STOP/);
});
test("V27 retention pre/post ACL positive and negative rights, columns, sequences and read-only",async()=>{
  const mock=(phase,drift)=>({unsafe:async q=>{
    if(q==="SHOW transaction_read_only")return [{transaction_read_only:drift==="write"?"off":"on"}];
    if(q.includes("rolcanlogin AND NOT rolinherit"))return [{ready:drift!=="role"}];
    if(q.includes("has_table_privilege")){
      const expected={...V27_RETENTION_BASE_ACL,extra:[]};
      if(phase==="post")for(const t of V27_TABLES)expected[t]=t.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
      return Object.entries(expected).flatMap(([relname,rights])=>
        ["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"].map(p=>({
          relname,p,allowed:rights.includes(p)||(drift==="table"&&relname==="extra"&&p==="DELETE"),
          grantable:drift==="grant"})));
    }
    if(q.includes("aclexplode(a.attacl)"))return [{relname:"appbasis_permission_role",attname:drift==="column"?"id":"description",privilege_type:"UPDATE",is_grantable:false}];
    if(q.includes("has_sequence_privilege"))return ["ulc_linz_lifecycle_audit_event_id_seq","appbasis_permission_administration_audit_event_id_seq","extra"].flatMap(relname=>["USAGE","SELECT","UPDATE"].map(p=>({relname,p,allowed:p==="USAGE"&&(relname!=="extra"||drift==="sequence"),grantable:false})));
    throw Error("unexpected SQL");
  }});
  for(const phase of ["pre","post"]){
    assert.equal(await assertV27RetentionAcl(mock(phase),{phase}),true);
    for(const drift of ["write","role","table","grant","column","sequence"])await assert.rejects(assertV27RetentionAcl(mock(phase,drift),{phase}),/V27 admission STOP/);
  }
});
