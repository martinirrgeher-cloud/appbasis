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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--main-scope") {
    const scope = await mainCiScope({event:process.env.GITHUB_EVENT_NAME,base:process.env.BASE_SHA,
      head:process.env.HEAD_SHA,repo:process.env.GITHUB_REPOSITORY,token:process.env.GH_TOKEN});
    appendFileSync(process.env.GITHUB_OUTPUT, `run_heavy=${scope !== "inert-docs-reuse"}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### QA-03 Main CI: ${scope}. Only exact inert documentation may reuse the preceding full Main CI.\n`);
  } else {
    const scope = classifyUlcScope({ event: process.env.GITHUB_EVENT_NAME,
      base: process.env.BASE_SHA, head: process.env.HEAD_SHA });
    appendFileSync(process.env.GITHUB_OUTPUT, `run_cross_app_pg=${scope !== "ulc-local"}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### AP10-A CI scope: ${scope}. All ULC and shared security checks retained.\n`);
  }
}
