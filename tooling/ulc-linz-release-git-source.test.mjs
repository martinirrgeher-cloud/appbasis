import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, chmodSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { loadSchemaReplay, verifySchemaReplay } from "./ulc-linz-schema-replay-contract.mjs";
import { buildGitBoundShadowPlan } from "./ulc-linz-release-git-source.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const sha=x=>x.repeat(64);
const original=path=>readFileSync(new URL("../"+path,import.meta.url));
const registry="apps/ulc-linz/appbasis.database.json",ledger="tooling/ulc-linz-schema-replay-manifest.json";
const ui="apps/ulc-linz/src/view.tsx";
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),"ulc-source-git-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("GIT_")));
  const git=(...args)=>execFileSync("git",["-C",dir,...args],{env:{...env,GIT_CONFIG_GLOBAL:"/dev/null",GIT_CONFIG_NOSYSTEM:"1"},stdio:["ignore","pipe","pipe"]}).toString().trim();
  const write=(path,data)=>{const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);};
  git("init","-q","--object-format=sha1");
  git("config","user.name","AP26 test");
  git("config","user.email","ap26@example.invalid");
  git("config","commit.gpgsign","false");
  git("config","core.filemode","true");
  for(const entry of loadSchemaReplay().entries)write(entry.path,original(entry.path));
  for(const path of [registry,ledger])write(path,original(path));
  write(ui,"export const view = 1;\n");
  function commit(message) {
    git("add","-A");git("commit","-qm",message);
    return {sourceSha:git("rev-parse","HEAD"),treeSha:git("rev-parse","HEAD^{tree}")};
  }
  const base=commit("base");
  function schema() {
    const read=p=>readFileSync(join(dir,p));
    const replay=verifySchemaReplay({manifest:JSON.parse(read(ledger)),app:JSON.parse(read(registry)),read});
    return {replayManifestSha256:replay.manifestSha256,contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:sha("a"),ownerAclDdlSha256:sha("b")}};
  }
  const common={targetSha256:sha("1"),runtimeConfigSha256:sha("2"),workerArtifactSha256:sha("3"),schema:schema()};
  const baseline={...common,...base,receiptSha256:sha("4"),activeWorkerVersion:"worker1"};
  const candidate=(identity=base)=>({...common,...identity,buildEvidenceSha256:sha("5")});
  const plan=(c,b=baseline)=>buildGitBoundShadowPlan({repositoryDir:dir,baseline:b,candidate:c});
  return {dir,git,write,commit,base,schema,baseline,candidate,plan};
}
test("exact local Git source binding ignores dirty worktree, index, inherited Git redirection and replace refs",t=>{
  const f=fixture(t);
  f.write(ui,"export const view = 2;\n");
  const next=f.commit("ui change");
  const c=f.candidate(next);c.workerArtifactSha256=sha("6");
  const expected=f.plan(c);
  assert.equal(expected.plan.risk,"FAST");
  assert.equal(expected.changedFileCount,1);
  assert.equal(expected.localGitSourceBound,true);
  assert.equal(expected.receiptAuthenticated,false);
  assert.equal(expected.buildAuthenticated,false);
  assert.equal(expected.deploymentAuthorized,false);
  f.write(ui,"staged but not committed");
  f.git("add",ui);
  f.write(ledger,"not valid JSON");
  f.git("replace",next.sourceSha,f.base.sourceSha);
  const old=process.env.GIT_DIR;
  try {process.env.GIT_DIR="/not/the/repository";assert.deepEqual(f.plan(c),expected);}
  finally {if(old===undefined)delete process.env.GIT_DIR;else process.env.GIT_DIR=old;}
  assert.throws(()=>f.plan({...c,treeSha:f.base.treeSha}),/reported tree/);
  assert.throws(()=>f.plan({...c,sourceSha:"HEAD"}),/exact source/);
});
test("direct receipt-to-candidate diff includes changes on both sides, not just merge-base delta",t=>{
  const f=fixture(t);
  f.write("apps/ulc-linz/src/auth.ts","export const protectedValue = true;\n");
  const live=f.commit("live auth");
  const b={...f.baseline,...live};
  f.git("checkout","--detach",f.base.sourceSha);
  f.write(ui,"export const view = 3;\n");
  const c=f.candidate(f.commit("divergent candidate"));c.workerArtifactSha256=sha("6");
  const result=f.plan(c,b);
  assert.equal(result.changedFileCount,2);
  assert.equal(result.plan.risk,"CRITICAL");
});
test("registered SQL addition comes from committed bytes; registry and schema drift fail closed",t=>{
  const f=fixture(t);
  const app=JSON.parse(original(registry)),manifest=JSON.parse(original(ledger));
  const owner=app.owners.at(-1),path=owner.root+"/migrations/ap26_new_git_table.sql";
  const sql="CREATE TABLE public.ap26_git_fixture (id text);\n";
  owner.migrations.push(path);owner.schemaVersion++;
  manifest.entries.push({path,sha256:hash(sql),mode:"sql",owner:owner.id});
  f.write(registry,JSON.stringify(app));f.write(ledger,JSON.stringify(manifest));f.write(path,sql);
  const c=f.candidate(f.commit("registered future table"));c.schema=f.schema();c.schema.contract.shapeSha256=sha("c");
  const plan=f.plan(c).plan;
  assert.equal(plan.risk,"CRITICAL");assert.equal(plan.appendedMigrations[0].sha256,hash(sql));
  assert.equal(plan.mutations.database,true);
  f.write(path,sql+"-- unstaged change\n");
  assert.deepEqual(f.plan(c).plan,plan);
  const incorrect=f.candidate(f.commit("rewrite registered SQL"));incorrect.schema=c.schema;
  assert.throws(()=>f.plan(incorrect),/source digest differs/);
  f.git("checkout","--detach",c.sourceSha);
  f.write("tooling/unregistered.sql","SELECT 1;\n");
  const unknown=f.candidate(f.commit("unregistered SQL"));unknown.schema=c.schema;
  assert.throws(()=>f.plan(unknown),/unbound SQL/);
});
test("changed executable mode, symlink and invalid source paths are blocked rather than classified FAST",t=>{
  const f=fixture(t);
  chmodSync(join(f.dir,ui),0o755);
  assert.throws(()=>f.plan(f.candidate(f.commit("chmod"))),/changed file mode/);
  f.git("checkout","--detach",f.base.sourceSha);
  const path="apps/ulc-linz/src/link.css";
  symlinkSync("view.tsx",join(f.dir,path));
  assert.throws(()=>f.plan(f.candidate(f.commit("symlink"))),/non-regular source/);
  f.git("checkout","--detach",f.base.sourceSha);
  f.write("apps/ulc-linz/src/odd path.css","x");
  assert.throws(()=>f.plan(f.candidate(f.commit("odd path"))),/unsupported changed path/);
});
test("identical commit and no mutation remains a shadow conclusion",t=>{
  const f=fixture(t);
  const result=f.plan(f.candidate());
  assert.equal(result.changedFileCount,0);
  assert.equal(result.plan.outcome,"NO_MUTATION_PLANNED");
  assert.equal(result.allowsRelease,false);
  assert.throws(()=>f.plan({...f.candidate(),sourceSha:"f".repeat(40)}),/missing or unexpected Git object/);
});
