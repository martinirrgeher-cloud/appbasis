import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {historicalV27PinnedEntries,historicalV27SourcePath,V27_HISTORICAL_WORKFLOW} from "./test-fixtures/ulc-linz-v27-historical-pins.ts";
import {currentV27WorkflowMatches,withHistoricalV27Source} from "./test-fixtures/ulc-linz-v27-historical-source.mjs";
import {verifyV27SourceContract,assertV27DatabaseReadOnly,V27_DATABASE_SHAPE_SQL} from "./ulc-linz-v27-release-readiness.mjs";
import {ulcK2OwnerSchemaSql,ulcRestoreIntegritySql,ulcOfflineRestoreFenceAclSql} from "./ulc-linz-k2-backup-plan.mjs";
import {ULC_V27_EXPECTED_FINGERPRINT} from "./ulc-linz-v27-restore-shape.mjs";
import {readUlcSchemaCatalog} from "./ulc-linz-production-only-schema-catalog.mjs";
const {tableCount:targetCount}=readUlcSchemaCatalog()[27];

test("shared historical V27 test pins preserve every original digest and only archive the exact historical workflow",()=>{
  const root=new URL("../",import.meta.url);
  const c=JSON.parse(readFileSync(new URL("apps/ulc-linz/proposals/athlete-module-access/compatibility.json",root),"utf8"));
  const entries=historicalV27PinnedEntries(c);
  assert.equal(entries.length,21);
  const archived=entries.filter(entry=>historicalV27SourcePath(entry)!==entry.path);
  assert.deepEqual(archived,[c.retentionWorkflow]);
  for(const entry of entries){
    const bytes=readFileSync(new URL(historicalV27SourcePath(entry),root));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),entry.sha256,entry.path);
  }
  assert.equal(historicalV27SourcePath(c.retentionWorkflow),V27_HISTORICAL_WORKFLOW.archive);
  for(const altered of [{...c.retentionWorkflow,sha256:"0".repeat(64)},
    {...c.retentionWorkflow,path:"other.yml"}])
    assert.throws(()=>historicalV27PinnedEntries({...c,retentionWorkflow:altered}),/historical workflow pin drift/);
  assert.throws(()=>historicalV27SourcePath({...c.retentionWorkflow,sha256:"0".repeat(64)}),/historical workflow pin drift/);
});

test("V27 source preparation preserves V26 and is never release authorization",async()=>{
  await withHistoricalV27Source(({readiness,replaceWorkflow})=>{
    assert.equal(readiness.verifyV27SourceContract().targetTableCount,targetCount);
    replaceWorkflow("unreviewed workflow bytes");
    assert.throws(()=>readiness.verifyV27SourceContract(),/V27 READINESS STOP: pinned source drift/);
  });
  // An evolved current workflow may never reopen the historical V27 lane.
  if(currentV27WorkflowMatches())assert.equal(verifyV27SourceContract().targetTableCount,targetCount);
  else assert.throws(()=>verifyV27SourceContract(),/V27 READINESS STOP: pinned source drift/);
  assert.match(ULC_V27_EXPECTED_FINGERPRINT,/^[a-f0-9]{64}$/);
  assert.ok(V27_DATABASE_SHAPE_SQL.includes(ULC_V27_EXPECTED_FINGERPRINT));
  assert.ok(ulcK2OwnerSchemaSql("neondb").includes(")="+targetCount+" AND "));
  assert.match(ulcRestoreIntegritySql("neondb"),/k2_v27_shape IS TRUE/);
  assert.match(ulcOfflineRestoreFenceAclSql(),/ulc_linz_reserve_athlete_identity/);
});
test("V27 read-only preflight rejects role collision, partial/incorrect version or wrong database",async()=>{
  const opts={phase:"pre",databaseName:"neondb",ownerRole:"o",runtimeRole:"r",backupRole:"b",retentionRole:"ulc_linz_protected_retention"};
  const sql={unsafe:async(q)=>q==="SHOW transaction_read_only"?[{transaction_read_only:"on"}]:[{database_name:"neondb",runtime_role:"r",tables:targetCount,v26:true,v27:true,v27_runtime:true}]};
  await assert.rejects(assertV27DatabaseReadOnly(sql,opts),/exact V26\/V27/);
  await assert.rejects(assertV27DatabaseReadOnly(sql,{...opts,runtimeRole:"ulc_linz_protected_retention"}),/distinct/);
  await assert.rejects(assertV27DatabaseReadOnly(sql,{...opts,databaseName:"other"}),/binding/);
  await assert.rejects(assertV27DatabaseReadOnly({unsafe:async()=>[{transaction_read_only:"off"}]},opts),/read-only transaction/);
});
test("the post-readiness helper requires exact role ACL and never grants release",async()=>{
  const opts={phase:"post",databaseName:"neondb",ownerRole:"o",runtimeRole:"r",backupRole:"b",retentionRole:"ulc_linz_protected_retention"};
  const sql=(drift=false)=>({unsafe:async(q,p)=>{
    if(q==="SHOW transaction_read_only")return [{transaction_read_only:"on"}];
    if(q===V27_DATABASE_SHAPE_SQL)return [{database_name:"neondb",runtime_role:"r",tables:targetCount,v26:true,v27:true,v27_runtime:drift!=="runtime"}];
    if(q.includes("AS restored_integrity_ok"))return [{restored_integrity_ok:true}];
    if(q.includes("FROM pg_roles"))return ["o","r","b","ulc_linz_protected_retention"].map(rolname=>({rolname,rolsuper:false,rolcreaterole:false,rolbypassrls:false}));
    if(q.includes("AS owner"))return [{owner:"o"}];
    if(q.includes("AS separate"))return [{separate:true}];
    if(q.includes("AS clean"))return [{clean:drift!==true}];
    if(q.includes("AS allowed")){
      const [role,table,privs]=p;
      const allowed=role==="r"?["SELECT","INSERT"]:role==="b"||table.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
      return privs.split(",").map(p=>({p,allowed:allowed.includes(p)}));
    }
    throw Error("unexpected query");
  }});
  assert.deepEqual(await assertV27DatabaseReadOnly(sql(),opts),{status:"post-migration-read-only-pass",tables:targetCount,allowsRelease:false});
  await assert.rejects(assertV27DatabaseReadOnly(sql(true),opts),/PUBLIC or grant-option drift/);
  await assert.rejects(assertV27DatabaseReadOnly(sql("runtime"),opts),/exact V26\/V27 structure/);
});
