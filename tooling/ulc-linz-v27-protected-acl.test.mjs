import {test} from "node:test";
import assert from "node:assert/strict";
import {buildV27ProtectedAclPlan,V27_PROTECTED_RETENTION_ROLE} from "./ulc-linz-v27-protected-acl.mjs";
import {validateRetentionUrls,resolveRetentionBindings} from "./ulc-linz-v27-retention-hyperdrive.mjs";
const url=(role,host="ep-crimson-boat-b1aqfjwf.c-5.eu-central-1.aws.neon.tech")=>"postgresql://"+role+":fixture@"+host+"/neondb?sslmode=require";
test("V27 source-only ACL separates runtime, backup and retention and preserves reservation",()=>{
  const plan=buildV27ProtectedAclPlan({ownerRole:"owner",runtimeRole:"runtime",backupRole:"backup"});
  assert.equal(plan.automaticApply,false);
  assert.equal(plan.migrationGrants.length,12);
  for(const name of ["ulc_linz_athlete_module_scope","ulc_linz_user_role_change","ulc_linz_athlete_identity_reservation"]){
    assert.ok(plan.migrationGrants.includes('GRANT SELECT, INSERT ON TABLE public."'+name+'" TO "runtime";'));
    assert.ok(plan.migrationGrants.includes('GRANT SELECT ON TABLE public."'+name+'" TO "backup";'));
    const rights=name.endsWith("_reservation")?"SELECT":"SELECT, UPDATE, DELETE";
    assert.ok(plan.migrationGrants.includes('GRANT '+rights+' ON TABLE public."'+name+'" TO "'+V27_PROTECTED_RETENTION_ROLE+'";'));
  }
  assert.throws(()=>buildV27ProtectedAclPlan({ownerRole:"owner",runtimeRole:"backup",backupRole:"backup"}),/Distinct/);
  assert.throws(()=>buildV27ProtectedAclPlan({ownerRole:"owner",runtimeRole:'x";',backupRole:"backup"}),/identifier/);
  assert.ok(!plan.predecessorGrants.some(s=>/CREATE ROLE|ALL PRIVILEGES|WITH GRANT OPTION/.test(s)));
});
test("canonical retention URL requires exact database, dedicated login and distinct runtime",async()=>{
  assert.equal(validateRetentionUrls(url("runtime"),url(V27_PROTECTED_RETENTION_ROLE)),"runtime");
  assert.throws(()=>validateRetentionUrls(url("runtime"),url("runtime")),/Distinct/);
  assert.throws(()=>validateRetentionUrls(url("runtime"),url(V27_PROTECTED_RETENTION_ROLE,"wrong.invalid")),/origin/);
  assert.throws(()=>validateRetentionUrls(url("runtime"),url(V27_PROTECTED_RETENTION_ROLE).replace("/neondb","/other")));
  let calls=0;
  await assert.rejects(resolveRetentionBindings({applicationUrl:url("runtime"),retentionUrl:url("runtime"),fetchImpl:async()=>{calls++;}}),/Distinct/);
  assert.equal(calls,0);
});
