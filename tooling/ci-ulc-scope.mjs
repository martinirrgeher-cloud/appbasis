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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const scope = classifyUlcScope({ event: process.env.GITHUB_EVENT_NAME,
    base: process.env.BASE_SHA, head: process.env.HEAD_SHA });
  appendFileSync(process.env.GITHUB_OUTPUT, `run_cross_app_pg=${scope !== "ulc-local"}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### AP10-A CI scope: ${scope}. All ULC, shared security and full Main checks retained.\n`);
}
