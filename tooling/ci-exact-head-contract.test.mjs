import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, renameSync, chmodSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { classifyUlcScope, isMainInertDocs, fullMainReceipt, mainCiScope, typecheckCandidate, prTypecheckReceipt, mainTypecheckReuse } from "./ci-ulc-scope.mjs";

const EXPECTED_EXACT_HEAD_REF =
  "ref: ${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}";

test("CI checks out the exact PR head in every active checkout step", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const checkoutCount = [...workflow.matchAll(/uses: actions\/checkout@/gu)].length;
  const exactHeadCount = workflow.split(EXPECTED_EXACT_HEAD_REF).length - 1;

  assert.equal(checkoutCount, 3); // Quality, PostgreSQL and Main inert-doc proof.
  assert.equal(exactHeadCount, checkoutCount);
  assert.equal(workflow.includes("github.event.pull_request.head.sha"), true);
  // Eight old source-branch-specific build jobs + three T11 branch-only
  // steps were never part of main CI and are no longer legitimate release gates.
  assert.doesNotMatch(workflow,/^  t(?:11|13|14|15|16|17|18|19)-isolated-/m);
  assert.doesNotMatch(workflow,/github\.head_ref\s*==\s*'fix\/ulc-t11-documentation-manual-group-scope-20261203'/);
  for(const name of ["PR scope","Quality gate","Identity PostgreSQL E2E"]){
    assert.ok(workflow.includes("name: "+name));
  }
  for(const command of ["pnpm run verify:repo","pnpm run typecheck",
    "pnpm run test","pnpm run build",
    "pnpm --filter @appbasis/app-ulc-linz test:postgres"]){
    assert.ok(workflow.includes(command), "required CI command must remain: "+command);
  }
});

test("B43: deduplicated Preview tests remain mandatory in the full Quality Gate", async () => {
  const [workflow, root, m3, tasks] = await Promise.all([
    readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../apps/m3-preview/package.json", import.meta.url), "utf8"),
    readFile(new URL("../apps/tasks-minimal/package.json", import.meta.url), "utf8"),
  ]);
  const scripts = JSON.parse(root).scripts;
  assert.match(workflow, /run: pnpm run verify:repo/);
  assert.match(workflow, /run: pnpm run test/);
  assert.equal(scripts.test, "pnpm -r --if-present test");
  assert.match(JSON.parse(m3).scripts.test, /\.\/test\/preview-worker\.test\.ts/);
  assert.match(JSON.parse(tasks).scripts.test, /\.\/tooling\/apply-generated-preview-migrations\.test\.mjs/);
  assert.doesNotMatch(scripts["verify:generated-preview-smoke"], /@appbasis\/app-m3-preview exec vitest run \.\/test\/preview-worker\.test\.ts/);
  assert.doesNotMatch(scripts["verify:generated-preview-migrations"], /\.\/apps\/tasks-minimal\/tooling\/apply-generated-preview-migrations\.test\.mjs/);
});

test("AP10-A: both jobs use the same guarded classifier and retain the full fallback", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const marker = "      - name: Classify exact ULC-local PR (fail closed)\n";
  const parts = workflow.split(marker);
  assert.equal(parts.length, 3);
  const blocks = parts.slice(1).map(part => part.split("      - name: Install dependencies\n")[0]);
  assert.equal(blocks[0], blocks[1]);
  assert.match(blocks[0], /git diff --quiet "\$BASE_SHA" "\$HEAD_SHA" -- \.github\/workflows\/ci\.yml tooling\/ci-ulc-scope\.mjs \|\| full/);
  assert.match(blocks[0], /node tooling\/ci-ulc-scope\.mjs/);
  assert.match(blocks[0], /GITHUB_EVENT_NAME.*pull_request.*\|\| full/);
  const names = ["Run real PostgreSQL tasks E2E tests", "Run generated PostgreSQL tasks runtime E2E tests",
    "Run Unterrichtsverwaltung PostgreSQL E2E tests", "Run m3-preview PostgreSQL E2E tests", "Test"];
  for (const name of names) {
    assert.ok(workflow.includes("      - name: "+name+"\n        if: steps.ulc-ui-scope.outputs.run_cross_app_pg != 'false'\n"));
  }
  assert.equal(workflow.split("if: steps.ulc-ui-scope.outputs.run_cross_app_pg != 'false'").length-1,6);
  assert.equal(workflow.split("if: steps.ulc-ui-scope.outputs.run_cross_app_pg == 'false'").length-1,2);
  assert.ok(workflow.includes("run: pnpm --filter @appbasis/app-ulc-linz --fail-if-no-match typecheck"));
  assert.ok(workflow.includes("run: pnpm -r --filter './modules/*' --filter './packages/*' --filter @appbasis/app-ulc-linz --fail-if-no-match --if-present test"));
  for (const name of ["Run real PostgreSQL identity E2E tests", "Run real PostgreSQL permissions E2E tests",
    "Run ULC lifecycle PostgreSQL E2E tests", "Verify repository and toolchain",
    "Verify the one canonical ULC production hostname and GET-only dual-Worker monitor",
    "Test ULC youth offline autosave in real Chromium", "Build"]) {
    assert.ok(workflow.includes("      - name: "+name+"\n"));
    assert.doesNotMatch(workflow.split("      - name: "+name+"\n")[1].split("\n\n")[0], /if: steps\.ulc-ui-scope/);
  }
});

test("AP10-A: actual Git diff rejects unknown, nonregular, mixed and non-PR changes", () => {
  const dir=mkdtempSync(join(tmpdir(),"ulc-ci-scope-"));
  const git=(...args)=>{
    const r=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  const ui="apps/ulc-linz/worker/design-system.ts";
  const blocks="apps/ulc-linz/worker/training-blocks-ui.ts";
  const testPath="apps/ulc-linz/test/ui-design-foundation.test.ts";
  const protectedPath="apps/ulc-linz/worker/ui.ts";
  const write=(path,data)=>{mkdirSync(dirname(join(dir,path)),{recursive:true});writeFileSync(join(dir,path),data);};
  try{
    git("init","-q");git("config","user.email","ci@example.invalid");git("config","user.name","CI fixture");
    for(const path of [ui,blocks,testPath,protectedPath])write(path,"initial");
    git("add",".");git("commit","-qm","base");
    const base=git("rev-parse","HEAD");
    const commit=()=>{git("add","-A");git("commit","-qm","change");return git("rev-parse","HEAD");};
    const run=(head,expected,event="pull_request",baseSha=base)=>{
      assert.equal(classifyUlcScope({event,base:baseSha,head,cwd:dir}),expected);
    };
    const reset=()=>git("reset","--hard",base);
    write(ui,"changed");write(testPath,"changed");const head=commit();
    run(head,"ulc-local");run(head,"full","push");run(base,"full");run(head,"full","pull_request","bad");
    write(protectedPath,"changed");run(commit(),"full");
    reset();write(blocks,"changed");run(commit(),"ulc-local");
    reset();write(testPath,"test only");run(commit(),"full");
    reset();write(ui,"changed");write("package.json","{}");run(commit(),"full");
    reset();renameSync(join(dir,ui),join(dir,"renamed.ts"));run(commit(),"full");
    reset();rmSync(join(dir,ui));run(commit(),"full");
    reset();chmodSync(join(dir,ui),0o755);run(commit(),"full");
    reset();rmSync(join(dir,ui));symlinkSync("/tmp",join(dir,ui));run(commit(),"full");
    reset();write(ui,"changed");write("apps/ulc-linz/worker/unlisted-ui.ts","new");run(commit(),"full");
    reset();write(ui,"first branch");const other=commit();
    reset();write(ui,"second branch");run(commit(),"full","pull_request",other);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("AP10 historical migration regression remains in existing PostgreSQL job", async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  const pg=workflow.split("  identity-postgres-e2e:")[1].split("  quality-gate:")[0];
  assert.match(pg,/name: AP10 reproduce historical V24 readiness incompatibility on isolated PostgreSQL\n\s+env:\n\s+AP10_V24_READINESS_REHEARSAL: "1"\n\s+run: pnpm --filter @appbasis\/app-ulc-linz exec vitest run --maxWorkers=1 \.\/test\/p4-three-protected-modules-real-role\.postgres\.e2e\.test\.ts -t "AP10 historical V24 readiness regression"/);
});

test("AP10 candidate migration gate stays read-only and in existing PostgreSQL CI",async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  const pg=workflow.split("  identity-postgres-e2e:")[1].split("  quality-gate:")[0];
  assert.match(pg,/actions: read\n\s+deployments: read/);
  assert.match(pg,/run: node tooling\/ulc-linz-production-only-migration-gate\.mjs/);
  assert.doesNotMatch(pg,/deployments: write|secrets\.CLOUDFLARE/);
});

test("AP17 TypeScript checks move to Quality without skipping any scope", async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  const pg=workflow.split("  identity-postgres-e2e:")[1].split("  quality-gate:")[0];
  const quality=workflow.split("  quality-gate:")[1];
  assert.ok(pg&&quality);
  const gate="if: ${{ always() && (needs.pr-scope.result != 'success' || needs.pr-scope.outputs.run_heavy != 'false') }}";
  assert.ok(pg.includes(gate)&&quality.includes(gate));
  assert.doesNotMatch(pg,/\btypecheck\b/);
  assert.match(quality,/name: Typecheck\n\s+if: steps\.ulc-ui-scope\.outputs\.run_cross_app_pg != 'false' && [^\n]+\n\s+run: pnpm run typecheck/);
  assert.match(quality,/name: Typecheck exact ULC-local application\n\s+if: steps\.ulc-ui-scope\.outputs\.run_cross_app_pg == 'false'\n\s+run: pnpm --filter @appbasis\/app-ulc-linz --fail-if-no-match typecheck/);
  assert.equal((workflow.match(/name: Typecheck(?:\n| exact ULC-local application\n)/g)||[]).length,2);
  assert.ok(quality.indexOf("name: Install dependencies")<quality.indexOf("name: Typecheck"));
  assert.ok(quality.indexOf("name: Typecheck")<quality.indexOf("name: Build"));
});


test("QA-03 Main proof cannot bypass the full CI for classifier/workflow or non-inert changes",async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  assert.match(workflow,/git diff --quiet "\$BASE_SHA" "\$HEAD_SHA" -- \.github\/workflows\/ci\.yml tooling\/ci-ulc-scope\.mjs/);
  assert.match(workflow,/node tooling\/ci-ulc-scope\.mjs --main-scope/);
  assert.match(workflow,/fetch-depth: 2/);
  const dir=mkdtempSync(join(tmpdir(),"qa03-main-"));
  const git=(...args)=>{const r=spawnSync("git",args,{cwd:dir,encoding:"utf8"});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  const doc=".github/PULL_REQUEST_TEMPLATE.md", delivery="docs/ULC-LINZ-PLUS-DELIVERY.md";
  const write=(path,data)=>{mkdirSync(dirname(join(dir,path)),{recursive:true});writeFileSync(join(dir,path),data);};
  try{
    git("init","-q");git("config","user.email","ci@example.invalid");git("config","user.name","CI fixture");
    write(doc,"before");write(delivery,"before");write("AGENTS.md","before");write("runtime.ts","before");git("add",".");git("commit","-qm","base");
    const base=git("rev-parse","HEAD");const commit=()=>{git("add","-A");git("commit","-qm","change");return git("rev-parse","HEAD");};
    const reset=()=>git("reset","--hard",base);
    write(doc,"after");write(delivery,"after");const head=commit();
    const input={event:"push",base,head,cwd:dir,repo:"owner/repo",token:"fixture"};
    const run={id:123,run_attempt:2,head_sha:base,head_branch:"main",event:"push",name:"CI",status:"completed",conclusion:"success"};
    const jobs={total_count:3,jobs:["PR scope","Quality gate","Identity PostgreSQL E2E"].map(name=>({name,run_id:123,head_sha:base,status:"completed",conclusion:"success"}))};
    const request=async url=>({ok:true,json:async()=>url.includes("/attempts/2/jobs?")?jobs:{workflow_runs:[run]}});
    assert.equal(isMainInertDocs(input),true);
    assert.equal(await mainCiScope({...input,request}),"inert-docs-reuse");
    for(const override of [{head_sha:head},{head_branch:"other"},{event:"pull_request"},{status:"in_progress"},{conclusion:"failure"},{run_attempt:0}])assert.equal(fullMainReceipt({...run,...override},jobs,base),false);
    for(const bad of [{...jobs,total_count:4},{...jobs,jobs:jobs.jobs.slice(0,2)},...jobs.jobs.map((_,i)=>({...jobs,jobs:jobs.jobs.map((j,k)=>k===i?{...j,conclusion:"skipped"}:j)}))])assert.equal(fullMainReceipt(run,bad,base),false);
    assert.equal(await mainCiScope({...input,request:async()=>{throw Error("offline");}}),"full");
    assert.equal(await mainCiScope({...input,request:async()=>({ok:true,json:async()=>({workflow_runs:[{...run,head_sha:head}]})})}),"full");
    assert.equal(isMainInertDocs({...input,event:"pull_request"}),false);
    write(doc,"second");const second=commit();assert.equal(isMainInertDocs({...input,head:second}),false);
    for(const change of [()=>write("AGENTS.md","changed"),()=>write("runtime.ts","changed"),()=>write("docs/new.md","new"),()=>chmodSync(join(dir,doc),0o755),()=>rmSync(join(dir,doc))]){
      reset();write(doc,"after");change();const candidate=commit();assert.equal(isMainInertDocs({...input,head:candidate}),false);
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});


test("QA-04 exact functional squash reuses only proven compiler steps and otherwise runs full",async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  const quality=workflow.split("  quality-gate:")[1];
  assert.match(quality,/github\.event_name != 'push' \|\| needs\.pr-scope\.result != 'success'/);
  assert.match(quality,/run: pnpm -r --filter '!@appbasis\/app-ulc-linz' --fail-if-no-match --if-present typecheck/);
  assert.match(quality,/name: Test\n\s+if: steps\.ulc-ui-scope\.outputs\.run_cross_app_pg != 'false'\n\s+run: pnpm run test/);
  assert.match(quality,/name: Build\n\s+run: pnpm run build/);
  const cwd=mkdtempSync(join(tmpdir(),"qa04-typecheck-"));
  const git=(...args)=>{const r=spawnSync("git",args,{cwd,encoding:"utf8"});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  const write=(path,data)=>{mkdirSync(dirname(join(cwd,path)),{recursive:true});writeFileSync(join(cwd,path),data);};
  const file="apps/ulc-linz/worker/training-blocks-ui.ts";
  try{
    git("init","-q");git("config","user.email","ci@example.invalid");git("config","user.name","CI fixture");
    write("pnpm-workspace.yaml",'packages:\n  - "apps/*"\n  - "packages/*"\n  - "modules/*"\n\n');
    write("package.json",JSON.stringify({scripts:{typecheck:"pnpm -r --if-present typecheck"}}));
    write("apps/ulc-linz/package.json",JSON.stringify({scripts:{typecheck:"tsc --noEmit -p tsconfig.json"}}));
    write(file,"export const x=1;");write("apps/ulc-linz/worker/auth.ts","secret");git("add",".");git("commit","-qm","base");
    const base=git("rev-parse","HEAD");const commitChanges=()=>{git("add","-A");git("commit","-qm","change");return git("rev-parse","HEAD");};
    write(file,"export const x=2;");const head=commitChanges(),tree=git("rev-parse","HEAD^{tree}");
    const repo="owner/repo",sha="c".repeat(40),input={event:"push",base,head,cwd,repo,token:"fixture"};
    assert.equal(typecheckCandidate(input),tree);
    const pr={number:42,merged:true,state:"closed",merge_commit_sha:head,created_at:"2026-12-23T11:59:00Z",merged_at:"2026-12-23T12:01:00Z",closed_at:"2026-12-23T12:01:00Z",base:{sha:base,ref:"main",repo:{full_name:repo}},head:{sha,ref:"feature",repo:{full_name:repo,owner:{login:"owner"}}}};
    const run={id:123,run_attempt:1,head_sha:sha,head_branch:"feature",repository:{full_name:repo},head_repository:{full_name:repo},name:"CI",path:".github/workflows/ci.yml",event:"pull_request",status:"completed",conclusion:"success",created_at:"2026-12-23T12:00:00Z",updated_at:"2026-12-23T12:00:30Z",pull_requests:[{number:42,head:{sha}}]};
    const commit={sha,tree:{sha:tree}};
    const steps=(full,local)=>[["Install dependencies","success"],["Typecheck",full],["Typecheck exact ULC-local application",local]].map(([name,conclusion])=>({name,conclusion,status:"completed"}));
    const jobs=(full,local)=>({total_count:3,jobs:["PR scope","Quality gate","Identity PostgreSQL E2E"].map(name=>({name,head_sha:sha,run_id:123,run_attempt:1,status:"completed",conclusion:"success",steps:steps(full,local)}))});
    const proof={pr,run,commit,repo,head,base,tree,jobs:jobs("success","skipped")};
    assert.equal(prTypecheckReceipt(proof),"full");assert.equal(prTypecheckReceipt({...proof,jobs:jobs("skipped","success")}),"ulc");
    for(const bad of [{tree:"d".repeat(40)},{pr:{...pr,merge_commit_sha:base}},{pr:{...pr,base:{...pr.base,sha:head}}},{run:{...run,run_attempt:2}},{run:{...run,head_sha:head}},{run:{...run,conclusion:"failure"}},{jobs:jobs("skipped","skipped")},{jobs:jobs("success","success")},{jobs:{...proof.jobs,total_count:4}},{jobs:{...proof.jobs,jobs:proof.jobs.jobs.map(j=>({...j,conclusion:"skipped"}))}}])assert.equal(prTypecheckReceipt({...proof,...bad}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:{...run,pull_requests:[{number:99,head:{sha}}]}}),"none");
    assert.equal(prTypecheckReceipt({...proof,pr:{...pr,created_at:"2026-12-23T12:00:45Z"}}),"none");
    const detached={...run,pull_requests:[]};
    assert.equal(prTypecheckReceipt({...proof,run:detached,branchPrs:[pr]}),"full");
    for(const branchPrs of [undefined,[],[{...pr,number:99}],[pr,{...pr,number:99}],[pr,{...pr,number:99,head:{...pr.head,sha:head}}],Array(100).fill(pr),[{...pr,created_at:"2026-12-23T12:00:45Z"}],[{...pr,closed_at:"2026-12-23T11:59:30Z"}]])assert.equal(prTypecheckReceipt({...proof,run:detached,branchPrs}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:{...run,pull_requests:undefined}}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:{...run,pull_requests:[{number:42,head:{sha:head}}]}}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:{...run,pull_requests:[{number:42,head:{sha},base:{ref:"main",sha:head}}]}}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:{...run,pull_requests:[{number:42,head:{sha}},{number:99,head:{sha}}]}}),"none");
    assert.equal(prTypecheckReceipt({...proof,run:detached,branchPrs:[pr,{...pr,number:99,created_at:"2026-12-23T11:00:00Z",closed_at:"2026-12-23T11:50:00Z"}]}),"full");
    const response=(actualRun,branchPrs)=>async url=>({ok:true,json:async()=>url.includes("/commits/"+head+"/pulls")?[{number:42}]:url.endsWith("/pulls/42")?pr:url.includes("/pulls?state=all")?branchPrs:url.includes("/git/commits/")?commit:url.includes("/runs?")?{total_count:1,workflow_runs:[actualRun]}:proof.jobs});
    const request=response(run,[]);
    assert.equal(await mainTypecheckReuse({...input,request}),"full");
    assert.equal(await mainTypecheckReuse({...input,request:response(detached,[pr])}),"full");
    assert.equal(await mainTypecheckReuse({...input,request:response(detached,[pr,{...pr,number:99}])}),"none");assert.equal(await mainTypecheckReuse({...input,request:async()=>{throw Error("offline");}}),"none");
    assert.equal(typecheckCandidate({...input,event:"pull_request"}),null);
    git("reset","--hard",base);write(file,"changed");write("apps/ulc-linz/worker/auth.ts","changed");assert.equal(typecheckCandidate({...input,head:commitChanges()}),null);
    git("reset","--hard",base);write(file,"changed");write("package.json","{}");assert.equal(typecheckCandidate({...input,head:commitChanges()}),null);
  }finally{rmSync(cwd,{recursive:true,force:true});}
});

test("N4 native CI scope runs for sole shared-contract change and all release dependencies", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const job = workflow.split("  identity-postgres-e2e:")[1].split("  quality-gate:")[0];
  const steps = job.split("      - name: N4 native PostgreSQL TLS and schema/ACL regression (disposable database)\n");
  assert.equal(steps.length, 2);
  const step = steps[1].split("\n      - name:")[0];
  assert.doesNotMatch(step, /^\s+if:/m);
  const script = step.split("        run: |\n")[1].split("\n")
    .map(line => line.startsWith("          ") ? line.slice(10) : line).join("\n");
  const dir = mkdtempSync(join(tmpdir(), "n4-native-scope-"));
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const relevant = [
    "tooling/ulc-linz-m5-protected-object-contract.mjs",
    "tooling/ulc-linz-release-live-native.mjs",
    "tooling/ulc-linz-release-live-database.mjs",
    "tooling/ulc-linz-release-live-runner.mjs",
    "tooling/ulc-linz-release-live-target.mjs",
    "tooling/ulc-linz-release-live-diagnostics.mjs",
    "tooling/ulc-linz-release-live-database.isolated.mjs",
    "tooling/ulc-linz-release-live-catalog.fixture.mjs",
    "tooling/ulc-linz-release-live-preflight.mjs",
    "tooling/ulc-linz-release-preflight.mjs",
    "tooling/ulc-linz-release-github-evidence.mjs",
    "tooling/ulc-linz-release-git-source.mjs",
    "tooling/ulc-linz-release-attested-inputs.mjs",
    "tooling/ulc-linz-release-transition.mjs",
    "tooling/ulc-linz-release-transition-contract.mjs",
    "tooling/ulc-linz-release-shadow-plan.mjs",
    "tooling/appbasis-release-v2-risk.mjs",
    "tooling/ulc-linz-schema-dump-contract.mjs",
    "tooling/ulc-linz-schema-replay-contract.mjs",
    "tooling/ulc-linz-schema-replay-manifest.json",
    ".github/workflows/ci.yml",
  ];
  const unrelated = "apps/ulc-linz/worker/design-system.ts";
  const selected = "N4_NATIVE_SELECTED_FIXTURE";
  const skipped = "N4 native regression not affected by this source diff.";
  const run = (base, head, expected, label) => {
    // Execute the actual workflow shell with Git in a disposable repository;
    // stub only the expensive native PostgreSQL runner, not the selector.
    const stub = 'node() { [[ "$#" -eq 2 && "$1" == "tooling/ulc-linz-release-live-native.mjs" && "$2" == "--isolated-ci" ]] || return 99; echo N4_NATIVE_SELECTED_FIXTURE; }\n';
    const result = spawnSync("bash", ["-c", stub + script], {
      cwd: dir, encoding: "utf8",
      env: { ...process.env, N4_TEST_BASE: base, N4_TEST_HEAD: head },
    });
    assert.equal(result.status, 0, label + ": " + result.stderr);
    assert.equal(result.stdout.trim(), expected, label);
  };
  try {
    git("init", "--quiet");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "user.name", "N4 scope fixture");
    for (const path of [...relevant, unrelated]) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), "baseline\n");
    }
    git("add", ".");
    git("commit", "--quiet", "-m", "baseline");
    const base = git("rev-parse", "HEAD");
    for (const path of [...relevant, unrelated]) {
      git("reset", "--hard", base);
      writeFileSync(join(dir, path), "changed\n");
      git("add", "--", path);
      git("commit", "--quiet", "-m", "change exactly one file");
      const head = git("rev-parse", "HEAD");
      assert.equal(git("diff", "--name-only", base, head), path);
      if (path !== unrelated) {
        assert.equal(classifyUlcScope({ event: "pull_request", base, head, cwd: dir }), "full", path);
      }
      run(base, head, path === unrelated ? skipped : selected, path);
    }
    run(base, base, skipped, "empty diff");
    run("invalid", base, selected, "invalid base");
    run("f".repeat(40), base, selected, "unavailable base");
    git("reset", "--hard", base);
    git("mv", relevant[0], "renamed-contract.mjs");
    git("commit", "--quiet", "-m", "rename shared contract");
    run(base, git("rev-parse", "HEAD"), selected, "rename shared contract out of scope");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
