import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";

const EXPECTED_EXACT_HEAD_REF =
  "ref: ${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}";

test("CI checks out the exact PR head in every active checkout step", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const checkoutCount = [...workflow.matchAll(/uses: actions\/checkout@/gu)].length;
  const exactHeadCount = workflow.split(EXPECTED_EXACT_HEAD_REF).length - 1;

  assert.equal(checkoutCount, 2); // Only Quality and PostgreSQL E2E perform checkouts.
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

test("R3/R4: exact UI scope only skips four unrelated PostgreSQL steps", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const marker = "      - name: Classify exact UI-only PR for cross-app PostgreSQL scope\n";
  const block = workflow.split(marker)[1]?.split("      - name: Set up pnpm\n")[0];
  assert.ok(block);
  const script = block.split("        run: |\n")[1].trimEnd().split("\n").map(line => {
    assert.ok(line.startsWith("          "));
    return line.slice(10);
  }).join("\n");
  const names = ["Run real PostgreSQL tasks E2E tests", "Run generated PostgreSQL tasks runtime E2E tests",
    "Run Unterrichtsverwaltung PostgreSQL E2E tests", "Run m3-preview PostgreSQL E2E tests"];
  for (const name of names) {
    assert.ok(workflow.includes("      - name: "+name+"\n        if: steps.ulc-ui-scope.outputs.run_cross_app_pg != 'false'\n"));
  }
  assert.equal(workflow.split("if: steps.ulc-ui-scope.outputs.run_cross_app_pg != 'false'").length-1,4);
  const dir=mkdtempSync(join(tmpdir(),"ulc-ci-scope-"));
  const git=(...args)=>{
    const r=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  const ui="apps/ulc-linz/worker/design-system.ts";
  const testPath="apps/ulc-linz/test/ui-design-foundation.test.ts";
  const protectedPath="apps/ulc-linz/worker/ui.ts";
  const write=(path,data)=>{mkdirSync(dirname(join(dir,path)),{recursive:true});writeFileSync(join(dir,path),data);};
  try{
    git("init","-q");git("config","user.email","ci@example.invalid");git("config","user.name","CI fixture");
    for(const path of [ui,testPath,protectedPath])write(path,"initial");
    git("add",".");git("commit","-qm","base");
    const base=git("rev-parse","HEAD");
    const commit=()=>{git("add","-A");git("commit","-qm","change");return git("rev-parse","HEAD");};
    const run=(head,expected,event="pull_request",baseSha=base)=>{
      const output=join(dir,"output"),summary=join(dir,"summary");
      writeFileSync(output,"");writeFileSync(summary,"");
      const r=spawnSync("bash",["-c",script],{cwd:dir,encoding:"utf8",env:{
        ...process.env,GITHUB_EVENT_NAME:event,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary,
        BASE_SHA:baseSha,HEAD_SHA:head
      }});
      assert.equal(r.status,0,r.stderr);
      assert.equal(readFileSync(output,"utf8").trim(),"run_cross_app_pg="+expected);
      rmSync(output);rmSync(summary);
    };
    write(ui,"changed");write(testPath,"changed");const head=commit();
    run(head,"false");run(head,"true","push");run(base,"true");run(head,"true","pull_request","bad");
    write(protectedPath,"changed");run(commit(),"true");
    git("reset","--hard",base);write(testPath,"test only");run(commit(),"true");
    git("reset","--hard",base);write(ui,"changed");write("package.json","{}");run(commit(),"true");
    git("reset","--hard",base);renameSync(join(dir,ui),join(dir,"renamed.ts"));run(commit(),"true");
    git("reset","--hard",base);rmSync(join(dir,ui));run(commit(),"true");
  }finally{rmSync(dir,{recursive:true,force:true});}
});
