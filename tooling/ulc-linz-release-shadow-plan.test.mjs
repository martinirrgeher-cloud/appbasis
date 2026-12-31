import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { verifySchemaReplay } from "./ulc-linz-schema-replay-contract.mjs";
import { buildShadowReleasePlan } from "./ulc-linz-release-shadow-plan.mjs";

const hash=value=>createHash("sha256").update(value).digest("hex");
const read=path=>readFileSync(new URL("../"+path,import.meta.url));
const sha=char=>char.repeat(64);
const git=char=>char.repeat(40);
const replay=()=>({manifest:JSON.parse(read("tooling/ulc-linz-schema-replay-manifest.json")),app:JSON.parse(read("apps/ulc-linz/appbasis.database.json")),read});
const schema=r=>({replayManifestSha256:verifySchemaReplay(r).manifestSha256,
  contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:sha("a"),ownerAclDdlSha256:sha("b")}});
function fixture() {
  const baselineReplay=replay(),candidateReplay=replay();
  const common={sourceSha:git("1"),treeSha:git("2"),targetSha256:sha("3"),workerArtifactSha256:sha("4"),runtimeConfigSha256:sha("5")};
  return {baseline:{...common,schema:schema(baselineReplay),receiptSha256:sha("6"),activeWorkerVersion:"worker-v1"},
    candidate:{...common,schema:schema(candidateReplay),buildEvidenceSha256:sha("7")},
    baselineReplay,candidateReplay,changes:[]};
}
function delta(f,path="apps/ulc-linz/src/view.tsx",status="M") {
  f.candidate.sourceSha=git("8"); f.candidate.treeSha=git("9");
  f.changes.push({path,status});
}
function append(r,name,sql) {
  const owner=r.app.owners.at(-1),path=owner.root+"/migrations/"+name+".sql";
  owner.migrations.push(path);owner.schemaVersion++;
  r.manifest.entries.push({path,sha256:hash(sql),mode:"sql",owner:owner.id});
  const previous=r.read;
  r.read=p=>p===path?Buffer.from(sql):previous(p);
  return {path,status:"A",content:sql};
}
function migration(f,name="ap26_future_table",sql="CREATE TABLE public.ap26_fixture(id text);") {
  delta(f,"apps/ulc-linz/appbasis.database.json");
  f.changes.push({path:"tooling/ulc-linz-schema-replay-manifest.json",status:"M"});
  f.changes.push(append(f.candidateReplay,name,sql));
  f.candidate.schema=schema(f.candidateReplay);
  f.candidate.schema.contract.shapeSha256=sha("c");
}
const phases=p=>p.phases.map(x=>x.phase);
const planned=f=>buildShadowReleasePlan(f);
test("identical and docs-only sources yield shadow no-mutation, never release authority",()=>{
  const f=fixture(),p=planned(f);
  assert.equal(p.outcome,"NO_MUTATION_PLANNED");
  assert.equal(p.risk,"NONE");
  assert.deepEqual(phases(p),["VERIFY_INPUTS","VERIFY_NO_MUTATION"]);
  assert.equal(p.allowsRelease,false);
  assert.equal(p.deploymentAuthorized,false);
  delta(f,"docs/example.md");
  assert.equal(planned(f).outcome,"NO_MUTATION_PLANNED");
});
test("UI update uses exact artifact and short worker-only phase chain",()=>{
  const f=fixture();delta(f);f.candidate.workerArtifactSha256=sha("d");
  const p=planned(f);
  assert.equal(p.risk,"FAST");
  assert.deepEqual(p.mutations,{database:false,worker:true});
  assert.deepEqual(phases(p),["VERIFY_INPUTS","PREFLIGHT","OPERATOR_GO","UPLOAD","SWITCH_TRAFFIC","VERIFY_OUTCOME","RECORD_RECEIPT"]);
  assert.ok(!p.phases.find(x=>x.phase==="PREFLIGHT").requires.includes("origin-pinned-backup"));
  assert.equal(p.deploymentAuthorized,false);
});
test("permissions change remains critical even when artifact is reported unchanged",()=>{
  const f=fixture();delta(f,"apps/ulc-linz/worker/auth.ts");
  const p=planned(f);
  assert.equal(p.risk,"CRITICAL");
  assert.ok(phases(p).includes("CRITICAL_REVIEW"));
  assert.equal(p.outcome,"NO_MUTATION_PLANNED");
});
test("generic appended migration is critical and future suffix needs no controller patch",()=>{
  const f=fixture();migration(f);
  const p=planned(f);
  assert.equal(p.risk,"CRITICAL");
  assert.deepEqual(p.mutations,{database:true,worker:false});
  assert.equal(p.appendedMigrations.length,1);
  assert.ok(phases(p).indexOf("MIGRATE")<phases(p).indexOf("VERIFY_DATABASE"));
  assert.ok(p.phases.find(x=>x.phase==="PREFLIGHT").requires.includes("isolated-restore-proof"));
  const added=append(f.candidateReplay,"ap26_future_column","ALTER TABLE public.ap26_fixture ADD COLUMN note text;");
  f.changes.push(added);f.candidate.schema=schema(f.candidateReplay);
  f.candidate.workerArtifactSha256=sha("d");
  const next=planned(f);
  assert.equal(next.appendedMigrations.length,2);
  assert.ok(phases(next).indexOf("VERIFY_DATABASE")<phases(next).indexOf("UPLOAD"));
  assert.notEqual(p.planSha256,next.planSha256);
});
test("data-only registered append still plans database mutation when DDL is unchanged",()=>{
  const f=fixture();migration(f,"ap26_data","UPDATE public.ap26_fixture SET id='example';");
  f.candidate.schema.contract.shapeSha256=f.baseline.schema.contract.shapeSha256;
  assert.equal(planned(f).mutations.database,true);
});
test("unbound drift, unregistered SQL, omitted or mismatching suffix are denied",()=>{
  for(const mutate of [
    f=>{f.candidate.schema.contract.shapeSha256=sha("c");},
    f=>{f.candidate.schema.contract.ownerAclDdlSha256=sha("c");},
    f=>{delta(f,"tooling/new.sql","A");f.changes[0].content="SELECT 1";},
    f=>{migration(f);f.changes.pop();},
    f=>{migration(f);f.changes.splice(1,1);},
    f=>{migration(f);f.changes.at(-1).content+=" -- changed";},
    f=>{migration(f);f.changes.at(-1).status="M";},
    f=>{delta(f,f.baselineReplay.manifest.entries[0].path);},
    f=>{migration(f);f.candidate.schema.replayManifestSha256=sha("c");},
  ]) {const f=fixture();mutate(f);assert.throws(()=>planned(f),/STOP/);}
});
test("deletion or rewriting a previously registered post-historical migration is denied",()=>{
  for(const rewrite of [false,true]) {
    const f=fixture();const old=append(f.baselineReplay,"ap26_prior","CREATE TABLE public.ap26_prior(id text);");
    if(rewrite)append(f.candidateReplay,"ap26_prior","CREATE TABLE public.ap26_prior(id uuid);");
    f.baseline.schema=schema(f.baselineReplay);f.candidate.schema=schema(f.candidateReplay);
    delta(f,old.path,rewrite?"M":"D");
    assert.throws(()=>planned(f),/exact prefix/);
  }
});
test("target, config, same-tree mutation, no-release artifact, inconsistent Git diff stop",()=>{
  for(const mutate of [
    f=>{f.candidate.targetSha256=sha("d");},
    f=>{f.candidate.runtimeConfigSha256=sha("d");},
    f=>{f.candidate.workerArtifactSha256=sha("d");},
    f=>{delta(f,"docs/example.md");f.candidate.workerArtifactSha256=sha("d");},
    f=>{f.candidate.treeSha=git("9");},
    f=>{delta(f);f.candidate.sourceSha=f.baseline.sourceSha;},
    f=>{delta(f);f.candidate.treeSha=f.baseline.treeSha;},
    f=>{delta(f);f.changes.push({...f.changes[0]});},
    f=>{f.baseline.receiptSha256="bad";},
    f=>{f.candidate.buildEvidenceSha256="bad";},
    f=>{f.candidate.risk="FAST";},
  ]) {const f=fixture();mutate(f);assert.throws(()=>planned(f),/STOP/);}
});
test("plan digest binds evidence, source, artifact and requirements; output is deeply frozen",()=>{
  const f=fixture();delta(f);f.candidate.workerArtifactSha256=sha("d");
  const p=planned(f);assert.deepEqual(planned(f),p);
  const {planSha256,...body}=p;assert.equal(hash(JSON.stringify(body)),planSha256);
  assert.throws(()=>p.phases[0].requires.pop(),TypeError);
  assert.throws(()=>p.baseline.schema.contract.shapeSha256="fake",TypeError);
  for(const mutate of [
    f=>{f.baseline.receiptSha256=sha("e");},
    f=>{f.baseline.activeWorkerVersion="worker-v2";},
    f=>{f.candidate.buildEvidenceSha256=sha("e");},
    f=>{f.candidate.workerArtifactSha256=sha("e");},
    f=>{f.candidate.sourceSha=git("e");},
  ]) {const g=fixture();delta(g);g.candidate.workerArtifactSha256=sha("d");mutate(g);assert.notEqual(planned(g).planSha256,planSha256);}
});
