import test from "node:test";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtempSync,mkdirSync,renameSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {classifySourceOnly,eventRange,parseNameStatus,supportedEventName,gitDiff} from "./ulc-linz-source-only-maintenance.mjs";
const baseSha="a".repeat(40),headSha="b".repeat(40);
const check=changes=>classifySourceOnly({changes,baseSha,headSha});
test("docs and tests are only candidates; CI and independent review always required",()=>{
  const r=check([{path:"docs/ulc-linz/NOTES.md",status:"M"},
    {path:"tooling/old-policy.test.mjs",status:"M"},
    {path:"apps/ulc-linz/test/current.test.ts",status:"A"}]);
  assert.equal(r.classification,"SOURCE_ONLY_CANDIDATE");
  assert.equal(r.requiresIndependentReview,true);
  assert.equal(r.requiresFullCIPass,true);
  assert.equal(r.releasesProduction,false);
});
test("deleting a test demands independent coverage proof",()=>{
  const r=check([{path:"tooling/obsolete.test.mjs",status:"D"}]);
  assert.equal(r.classification,"SOURCE_ONLY_CANDIDATE");
  assert.equal(r.requiresTestCoverageProof,true);
  assert.equal(r.testDeletions,1);
});
test("workflow, package, SQL, Worker, runner, policies, private data never get ordinary source-only approval",()=>{
  for(const path of [".github/workflows/ci.yml","package.json",
    "apps/ulc-linz/worker/index.ts","modules/exercise-catalog/src/index.ts",
    "tooling/ulc-linz-production-only-release.mjs","apps/ulc-linz/migrations/0001.sql",
    "docs/ulc-linz/PRIVACY.md","docs/ulc-linz/RETENTION.md",
    "tooling/ulc-linz-k2-backup-plan.test.mjs"]){
    const r=check([{path,status:"M"}]);
    assert.notEqual(r.classification,"SOURCE_ONLY_CANDIDATE",path);
  }
});
test("missing proof, duplicate paths, unsafe traversal, renames, untrusted statuses fail closed",()=>{
  for(const changes of [[],[{path:"docs/a.md",status:"R"}],
    [{path:"docs/../worker.ts",status:"M"}],
    [{path:"docs/a.md",status:"M"},{path:"docs/a.md",status:"M"}],
    [{path:"/docs/a.md",status:"A"}]]){
    assert.equal(check(changes).classification,"BLOCKED");
  }
  assert.equal(classifySourceOnly({changes:[{path:"docs/a.md",status:"M"}],
    baseSha:"bad",headSha}).classification,"BLOCKED");
});
test("GitHub PR/push event range requires literal checked-out head and immutable SHA",()=>{
  const pr={pull_request:{base:{sha:baseSha},head:{sha:headSha}}};
  assert.deepEqual(eventRange(pr,headSha),{baseSha,headSha});
  const push={before:baseSha,after:headSha};
  assert.deepEqual(eventRange(push,headSha),{baseSha,headSha});
  assert.throws(()=>eventRange(pr,baseSha));
  assert.throws(()=>eventRange({pull_request:{base:{sha:"bad"},head:{sha:headSha}}},headSha));
  assert.throws(()=>eventRange({before:baseSha,after:"bad"},headSha));
});
test("real Git rename records fail closed, even after fallback to a delete/add pair",()=>{
  for(const record of ["R100\tdocs/old.md\tdocs/new.md\n",
    "C70\ttest-old\ttest-new\n"]){
    const parsed=parseNameStatus(record);
    assert.equal(parsed.length,1);
    assert.equal(check(parsed).classification,"BLOCKED");
  }
  assert.throws(()=>parseNameStatus("R100\tdocs/old.md\n"),/malformed/);
  const fallback=check([{path:"docs/old.md",status:"D"},
    {path:"docs/new.md",status:"A"}]);
  assert.equal(fallback.classification,"PROTECTED_REVIEW");
  assert.deepEqual(parseNameStatus("M\tdocs/a.md\n"),
    [{status:"M",path:"docs/a.md"}]);
});
test("manual backup, restore and schedule workflows cannot fail an advisory PR/push diff",()=>{
  assert.equal(supportedEventName("pull_request"),true);
  assert.equal(supportedEventName("push"),true);
  for(const name of ["workflow_dispatch","schedule","workflow_call","workflow_run","pull_request_target",undefined]){
    assert.equal(supportedEventName(name),false,name);
  }
});
test("real git rename is rejected before PR may claim source-only",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ulc-source-only-rename-"));
  const git=(...args)=>execFileSync("git",args,{cwd:dir,encoding:"utf8"}).trim();
  try{
    git("init","-q");git("config","user.name","Offline Test");
    git("config","user.email","offline-test@example.invalid");
    mkdirSync(join(dir,"docs"));
    writeFileSync(join(dir,"docs/old.md"),"same content\n");
    git("add","-A");git("commit","-q","-m","base");
    const base=git("rev-parse","HEAD");
    renameSync(join(dir,"docs/old.md"),join(dir,"docs/new.md"));
    git("add","-A");git("commit","-q","-m","rename");
    const head=git("rev-parse","HEAD");
    const changed=gitDiff(base,head,dir);
    const result=classifySourceOnly({changes:changed,baseSha:base,headSha:head});
    assert.equal(result.classification,"BLOCKED");
    assert.equal(changed[0].status.startsWith("R"),true);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test("real workflow_dispatch CI invocation skips classification without Git access",()=>{
  const path=fileURLToPath(new URL("./ulc-linz-source-only-maintenance.mjs",import.meta.url));
  const result=spawnSync(process.execPath,[path,"--event"],{
    encoding:"utf8",env:{...process.env,GITHUB_EVENT_NAME:"workflow_dispatch",
      GITHUB_EVENT_PATH:"/nonexistent/manual-workflow-event.json"}});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/unsupported event skipped/);
});
