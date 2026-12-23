import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Only existing, app-local presentation/controller paths. These files are not
// assumed to be CSS-only: all ULC tests and all shared security/PG gates remain.
const source = new Set([
  "design-system.ts", "exercise-catalog-ui.ts", "training-plans-ui.ts",
  "training-blocks-ui.ts", "training-documentation-ui.ts",
  "videolab-ui.ts", "videolab-catalog-ui.ts", "youth-attendance-ui.ts", "u12-ui.ts",
].map(name => `apps/ulc-linz/worker/${name}`));
const tests = new Set([
  "ui-design-foundation.test.ts", "exercise-catalog-ui.test.ts",
  "training-plans-ui.test.ts", "training-blocks-ui.test.ts",
  "training-block-filters-ui.test.ts", "training-documentation-ui.test.ts",
  "videolab-sync.test.ts", "videolab-session-isolation.test.ts",
  "u12-ui.test.ts", "youth-attendance-parity.test.ts", "attendance-mobile-ux.test.ts",
].map(name => `apps/ulc-linz/test/${name}`));
const SHA = /^[0-9a-f]{40}$/;

export function classifyUlcScope({ event, base, head, cwd = process.cwd() }) {
  const git = (...args) => execFileSync("git", args, {
    cwd, encoding: "utf8", maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    if (event !== "pull_request" || !SHA.test(base ?? "") || !SHA.test(head ?? "") ||
        base === head || git("rev-parse", "HEAD").trim() !== head) return "full";
    git("merge-base", "--is-ancestor", base, head);
    // Raw diff also checks file modes and rejects renames, additions, deletions,
    // symlinks, executable bits and submodules, not merely filename patterns.
    const raw = git("diff", "--raw", "--no-renames", "--no-abbrev", "-z", base, head, "--");
    const entries = raw.split("\0");
    if (entries.pop() !== "" || !entries.length || entries.length % 2 || entries.length > 24) return "full";
    let sourceChanged = false;
    const seen = new Set();
    for (let i = 0; i < entries.length; i += 2) {
      const [meta, path] = [entries[i], entries[i + 1]];
      if (!/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(meta) || seen.has(path)) return "full";
      seen.add(path);
      if (source.has(path)) sourceChanged = true;
      else if (!tests.has(path)) return "full";
    }
    return sourceChanged ? "ulc-local" : "full";
  } catch {
    return "full";
  }
}

// QA-03: only the two already admitted inert documentation files may reuse
// the immediately preceding, fully executed Main CI. Everything else is full.
const inertDocs = new Set([".github/PULL_REQUEST_TEMPLATE.md", "docs/ULC-LINZ-PLUS-DELIVERY.md"]);
export function isMainInertDocs({ event, base, head, cwd = process.cwd() } = {}) {
  const git = (...args) => execFileSync("git", args, {
    cwd, encoding: "utf8", maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    if (event !== "push" || !SHA.test(base ?? "") || !SHA.test(head ?? "") || base === head ||
        git("rev-parse", "HEAD").trim() !== head ||
        git("rev-list", "--parents", "-n", "1", head).trim() !== `${head} ${base}`) return false;
    const entries = git("diff", "--raw", "--no-renames", "--no-abbrev", "-z", base, head, "--").split("\0");
    if (entries.pop() !== "" || !entries.length || entries.length % 2 || entries.length > 4) return false;
    const seen = new Set();
    for (let i = 0; i < entries.length; i += 2) {
      const [meta, path] = [entries[i], entries[i + 1]];
      if (!/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(meta) || !inertDocs.has(path) || seen.has(path)) return false;
      seen.add(path);
    }
    return true;
  } catch { return false; }
}

export function fullMainReceipt(run, jobs, base) {
  if (!SHA.test(base ?? "") || run?.head_sha !== base || run?.head_branch !== "main" ||
      run?.event !== "push" || run?.name !== "CI" || run?.status !== "completed" || run?.conclusion !== "success" ||
      !Number.isSafeInteger(run.id) || run.id < 1 || !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1 ||
      !Array.isArray(jobs?.jobs) || jobs.total_count !== jobs.jobs.length || jobs.jobs.length > 100) return false;
  return ["PR scope", "Quality gate", "Identity PostgreSQL E2E"].every(name => {
    const matches = jobs.jobs.filter(job => job.name === name);
    return matches.length === 1 && matches[0].run_id === run.id && matches[0].head_sha === base &&
      matches[0].status === "completed" && matches[0].conclusion === "success";
  });
}

export async function mainCiScope({ event, base, head, cwd, repo, token, request = fetch } = {}) {
  if (!isMainInertDocs({event,base,head,cwd}) || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo ?? "") || !token) return "full";
  try {
    const get = async path => {
      const response = await request(`https://api.github.com/repos/${repo}${path}`, {
        headers: {Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"},
        redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error("CI receipt unavailable");
      return response.json();
    };
    const history = await get(`/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${base}&per_page=30`);
    const run = history?.workflow_runs?.[0];
    if (run?.head_sha !== base || run?.head_branch !== "main" || run?.event !== "push" || run?.name !== "CI" ||
        run?.status !== "completed" || run?.conclusion !== "success" || !Number.isSafeInteger(run.id) || run.id < 1 ||
        !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1) return "full";
    const jobs = await get(`/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
    return fullMainReceipt(run,jobs,base) ? "inert-docs-reuse" : "full";
  } catch { return "full"; }
}

// QA-04: re-use only the deterministic TypeScript check, never the PR's
// event-dependent release/PG tests, browser tests, build or source-policy evidence.
const normalFunctions = new Set([
  "apps/ulc-linz/worker/design-system.ts",
  "apps/ulc-linz/worker/exercise-catalog-ui.ts",
  "apps/ulc-linz/worker/training-plans-ui.ts",
  "apps/ulc-linz/worker/training-blocks-ui.ts",
  "apps/ulc-linz/test/ui-design-foundation.test.ts",
  "apps/ulc-linz/test/exercise-catalog-ui.test.ts",
  "apps/ulc-linz/test/training-plans-ui.test.ts",
  "apps/ulc-linz/test/training-blocks-ui.test.ts",
  "apps/ulc-linz/test/training-block-filters-ui.test.ts",
  "modules/training-plans/src/training-plan.ts",
  "modules/training-blocks/src/training-block.ts",
  "apps/ulc-linz/worker/exercise-catalog-domain.ts",
  "apps/ulc-linz/worker/exercise-catalog-import-similarities.ts",
]);
export function typecheckCandidate({event,base,head,cwd=process.cwd()}={}) {
  const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
  try {
    if(event!=="push"||!SHA.test(base??"")||!SHA.test(head??"")||base===head||
       git("rev-parse","HEAD").trim()!==head||git("rev-list","--parents","-n","1",head).trim()!==`${head} ${base}`)return null;
    const entries=git("diff","--raw","--no-renames","--no-abbrev","-z",base,head,"--").split("\0");
    if(entries.pop()!==""||!entries.length||entries.length%2||entries.length>24)return null;
    const seen=new Set();let functional=false;
    for(let i=0;i<entries.length;i+=2){
      const [meta,path]=[entries[i],entries[i+1]];
      if(!/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(meta)||!normalFunctions.has(path)||seen.has(path))return null;
      seen.add(path);if(!tests.has(path))functional=true;
    }
    if(!functional)return null;
    // Verify that the exact source still uses pure compiler commands; no
    // lifecycle hooks, altered command, new dependency or configuration diff.
    const workspace=git("show",`${head}:pnpm-workspace.yaml`);
    if(!workspace.startsWith('packages:\n  - "apps/*"\n  - "packages/*"\n  - "modules/*"\n\n'))return null;
    const manifest=path=>JSON.parse(git("show",`${head}:${path}`));
    const root=manifest("package.json").scripts;
    if(root?.typecheck!=="pnpm -r --if-present typecheck"||"pretypecheck" in root||"posttypecheck" in root)return null;
    const paths=git("ls-tree","-r","--name-only",head).split("\n").filter(path=>/^(apps|modules|packages)\/[^/]+\/package\.json$/.test(path));
    if(!paths.length||!paths.includes("apps/ulc-linz/package.json"))return null;
    for(const path of paths){const scripts=manifest(path).scripts??{};
      if("pretypecheck" in scripts||"posttypecheck" in scripts||
         !/^tsc --noEmit -p [a-zA-Z0-9_.-]+\.json(?: && tsc --noEmit -p [a-zA-Z0-9_.-]+\.json)*$/.test(scripts.typecheck??""))return null;}
    const tree=git("rev-parse",`${head}^{tree}`).trim();return SHA.test(tree)?tree:null;
  }catch{return null;}
}

// GitHub can clear run.pull_requests after a squash. In that case the
// complete bounded historical branch inventory must identify exactly one PR
// that owned this branch/SHA when the run was created (same rule as V2).
export function ownsTypecheckRun({pr,run,branchPrs,repo}={}){
  if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo??"")||!SHA.test(pr?.head?.sha??"")||!SHA.test(pr?.base?.sha??""))return false;
  const atRun=Date.parse(run?.created_at),created=Date.parse(pr?.created_at),merged=Date.parse(pr?.merged_at);
  if(!Number.isFinite(atRun)||!Number.isFinite(created)||!Number.isFinite(merged)||created>atRun||atRun>=merged||!Array.isArray(run?.pull_requests))return false;
  if(run.pull_requests.length===1){const linked=run.pull_requests[0];return linked?.number===pr.number&&linked?.head?.sha===pr.head.sha&&
    (linked.base===undefined||(linked.base?.ref==="main"&&linked.base?.sha===pr.base.sha));}
  if(run.pull_requests.length!==0||!Array.isArray(branchPrs)||!branchPrs.length||branchPrs.length>=100)return false;
  const owner=repo.split("/")[0];
  // Invalid records are not silently ignored; incomplete histories fall back.
  const valid=branchPrs.every(candidate=>Number.isSafeInteger(candidate?.number)&&candidate.number>0&&
    candidate.head?.ref===pr.head.ref&&candidate.head?.repo?.full_name===repo&&candidate.head?.repo?.owner?.login===owner&&
    candidate.base?.ref==="main"&&candidate.base?.repo?.full_name===repo&&SHA.test(candidate.head?.sha??"")&&
    Number.isFinite(Date.parse(candidate.created_at))&&(candidate.closed_at===null||
      (Number.isFinite(Date.parse(candidate.closed_at))&&Date.parse(candidate.closed_at)>=Date.parse(candidate.created_at))));
  if(!valid||new Set(branchPrs.map(candidate=>candidate.number)).size!==branchPrs.length)return false;
  // Reject overlapping historical PRs even if their retained SHA has shifted.
  const historic=branchPrs.filter(candidate=>Date.parse(candidate.created_at)<=atRun&&
    (candidate.closed_at===null||Date.parse(candidate.closed_at)>=atRun));
  return historic.length===1&&historic[0].number===pr.number&&historic[0].created_at===pr.created_at&&historic[0].head.sha===pr.head.sha;
}

export function prTypecheckReceipt({pr,run,jobs,commit,repo,base,head,tree,branchPrs}={}){
  const sha=pr?.head?.sha;
  if(!SHA.test(base??"")||!SHA.test(head??"")||!SHA.test(tree??"")||!SHA.test(sha??"")||
    !Number.isSafeInteger(pr.number)||pr.number<1||pr.merged!==true||pr.state!=="closed"||pr.merge_commit_sha!==head||
    pr.base?.sha!==base||pr.base?.ref!=="main"||pr.base?.repo?.full_name!==repo||pr.head?.repo?.full_name!==repo||
    !pr.head?.ref||commit?.sha!==sha||commit?.tree?.sha!==tree||
    run?.head_sha!==sha||run?.head_branch!==pr.head.ref||run?.repository?.full_name!==repo||run?.head_repository?.full_name!==repo||
    run?.name!=="CI"||run?.event!=="pull_request"||run?.path!==".github/workflows/ci.yml"||
    run?.status!=="completed"||run?.conclusion!=="success"||!Number.isSafeInteger(run.id)||run.id<1||
    !Number.isSafeInteger(run.run_attempt)||run.run_attempt!==1||
    !Number.isFinite(Date.parse(run.created_at))||!Number.isFinite(Date.parse(run.updated_at))||!Number.isFinite(Date.parse(pr.merged_at))||
    Date.parse(run.created_at)>Date.parse(run.updated_at)||Date.parse(run.updated_at)>Date.parse(pr.merged_at)||
    !ownsTypecheckRun({pr,run,branchPrs,repo})||!Array.isArray(jobs?.jobs)||jobs.total_count!==3||jobs.jobs.length!==3)return "none";
  for(const name of ["PR scope","Quality gate","Identity PostgreSQL E2E"]){
    const matches=jobs.jobs.filter(job=>job.name===name);
    if(matches.length!==1||matches[0].run_id!==run.id||matches[0].run_attempt!==run.run_attempt||matches[0].head_sha!==sha||matches[0].status!=="completed"||matches[0].conclusion!=="success")return "none";
  }
  const steps=jobs.jobs.find(job=>job.name==="Quality gate").steps;
  if(!Array.isArray(steps))return "none";
  const conclusion=name=>{const matches=steps.filter(step=>step.name===name);return matches.length===1&&matches[0].status==="completed"?matches[0].conclusion:null;};
  if(conclusion("Install dependencies")!=="success")return "none";
  const full=conclusion("Typecheck"),local=conclusion("Typecheck exact ULC-local application");
  return full==="success"&&local==="skipped"?"full":full==="skipped"&&local==="success"?"ulc": "none";
}

export async function mainTypecheckReuse({event,base,head,cwd,repo,token,request=fetch}={}){
  const tree=typecheckCandidate({event,base,head,cwd});
  if(!tree||! /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo??"")||!token)return "none";
  try{
    const get=async path=>{const response=await request(`https://api.github.com/repos/${repo}${path}`,{
      headers:{Authorization:`Bearer ${token}`,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},redirect:"error",signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error("PR typecheck receipt unavailable");return response.json();};
    const prs=await get(`/commits/${head}/pulls?per_page=100`);
    if(!Array.isArray(prs)||prs.length!==1||!Number.isSafeInteger(prs[0].number)||prs[0].number<1)return "none";
    const pr=await get(`/pulls/${prs[0].number}`);
    if(pr?.number!==prs[0].number||!SHA.test(pr?.head?.sha??"")||pr.merge_commit_sha!==head||pr.base?.sha!==base||pr.merged!==true)return "none";
    const sha=pr.head.sha;
    const [commit,history]=await Promise.all([get(`/git/commits/${sha}`),get(`/actions/workflows/ci.yml/runs?event=pull_request&head_sha=${sha}&per_page=30`)]);
    if(commit?.sha!==sha||commit?.tree?.sha!==tree||history?.total_count!==1||history.workflow_runs?.length!==1)return "none";
    const run=history.workflow_runs[0];
    if(!Number.isSafeInteger(run?.id)||run.id<1||run.run_attempt!==1)return "none";
    const branchPrs=Array.isArray(run.pull_requests)&&run.pull_requests.length===0
      ?await get(`/pulls?state=all&head=${encodeURIComponent(repo.split("/")[0]+":"+pr.head.ref)}&base=main&per_page=100`):undefined;
    if(!ownsTypecheckRun({pr,run,branchPrs,repo}))return "none";
    const jobs=await get(`/actions/runs/${run.id}/attempts/1/jobs?per_page=100`);
    return prTypecheckReceipt({pr,run,jobs,commit,repo,base,head,tree,branchPrs});
  }catch{return "none";}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--main-scope") {
    const scope = await mainCiScope({event:process.env.GITHUB_EVENT_NAME,base:process.env.BASE_SHA,
      head:process.env.HEAD_SHA,repo:process.env.GITHUB_REPOSITORY,token:process.env.GH_TOKEN});
    const reuse=scope==="full"?await mainTypecheckReuse({event:process.env.GITHUB_EVENT_NAME,base:process.env.BASE_SHA,
      head:process.env.HEAD_SHA,repo:process.env.GITHUB_REPOSITORY,token:process.env.GH_TOKEN}):"none";
    appendFileSync(process.env.GITHUB_OUTPUT, `run_heavy=${scope !== "inert-docs-reuse"}\nreuse_typecheck=${reuse}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### QA-04 exact PR TypeScript evidence: ${reuse}. All other required checks retained.\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### QA-03 Main CI: ${scope}. Only exact inert documentation may reuse the preceding full Main CI.\n`);
  } else {
    const scope = classifyUlcScope({ event: process.env.GITHUB_EVENT_NAME,
      base: process.env.BASE_SHA, head: process.env.HEAD_SHA });
    appendFileSync(process.env.GITHUB_OUTPUT, `run_cross_app_pg=${scope !== "ulc-local"}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### AP10-A CI scope: ${scope}. All ULC and shared security checks retained.\n`);
  }
}
