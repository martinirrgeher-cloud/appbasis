import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { appendFile, cp, mkdir, mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { verifyUlcLinzM5LifecycleExecutorBinding } from "./ulc-linz-m5-lifecycle-executor-binding.mjs";

const HEAD = "a".repeat(40);
const PARENT = "b".repeat(40);
const GRANDPARENT = "c".repeat(40);
const UPDATED_AT = "2026-09-14T16:29:15.000Z";
const NOW = Date.parse("2026-09-14T16:35:00.000Z");

function successfulLifecycleRun({ head = HEAD, displayTitle = "preflight" } = {}) {
  return {
    total_count: 1,
    workflow_runs: [
      {
        id: 123,
        run_attempt: 1,
        name: "M5 ULC Protected Lifecycle Operations",
        display_title: displayTitle,
        path: ".github/workflows/m5-ulc-protected-lifecycle-operations.yml",
        event: "workflow_dispatch",
        head_branch: "main",
        head_sha: head,
        status: "completed",
        conclusion: "success",
        created_at: "2026-09-14T16:27:47.000Z",
        updated_at: UPDATED_AT,
        repository: { full_name: "martinirrgeher-cloud/appbasis" },
      },
    ],
  };
}

function currentCommit({ head = HEAD, parent = null, files = [] } = {}) {
  return {
    sha: head,
    parents: parent === null ? [] : [{ sha: parent }],
    files: files.map((filename) => ({ filename })),
  };
}

test("authenticates GitHub evidence reads when the workflow token is available", async () => {
  const previousToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = "test-github-token";
  const authorizationHeaders = [];

  try {
    const fetchImpl = async (input, init = {}) => {
      authorizationHeaders.push(init.headers?.authorization ?? null);
      const url = String(input);
      if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
      if (url.endsWith(`/commits/${HEAD}`)) return Response.json(currentCommit());
      if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
        return Response.json(successfulLifecycleRun());
      }
      throw new Error(`Unexpected GitHub evidence URL: ${url}`);
    };

    const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
      fetchImpl,
      now: () => NOW,
      sleep: async () => {},
    });

    assert.equal(result.verifiedHeadSha, HEAD);
    assert.ok(authorizationHeaders.length >= 3);
    assert.deepEqual(new Set(authorizationHeaders), new Set(["Bearer test-github-token"]));
  } finally {
    if (previousToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previousToken;
  }
});

test("retries transient GitHub main-head evidence failures without weakening exact-head binding", async () => {
  let mainHeadCalls = 0;
  let lifecycleCalls = 0;
  const delays = [];

  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/repos/martinirrgeher-cloud/appbasis/commits/main")) {
      mainHeadCalls += 1;
      if (mainHeadCalls === 1) return new Response(null, { status: 503 });
      if (mainHeadCalls === 2) throw new Error("transient network failure");
      return Response.json({ sha: HEAD });
    }
    if (url.endsWith(`/repos/martinirrgeher-cloud/appbasis/commits/${HEAD}`)) {
      return Response.json(currentCommit());
    }
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      lifecycleCalls += 1;
      return Response.json(successfulLifecycleRun());
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
    fetchImpl,
    now: () => NOW,
    sleep: async (milliseconds) => {
      delays.push(milliseconds);
    },
  });

  assert.equal(mainHeadCalls, 3);
  assert.equal(lifecycleCalls, 1);
  assert.deepEqual(delays, [250, 500]);
  assert.equal(result.verifiedHeadSha, HEAD);
  assert.equal(result.verifiedAt, UPDATED_AT);
  assert.equal(result.deletionExecutorBound, true);
  assert.equal(result.retentionExecutorBound, true);
});

test("accepts the exact M6-correlated lifecycle preflight run name", async () => {
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) return Response.json(currentCommit());
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json(successfulLifecycleRun({
        displayTitle: "m6-chain-34873471771-1-lifecycle_preflight",
      }));
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
  });

  assert.equal(result.verifiedHeadSha, HEAD);
  assert.equal(result.verifiedAt, UPDATED_AT);
});

test("skips newer retention evidence and selects the latest trusted preflight", async () => {
  const preflight = successfulLifecycleRun().workflow_runs[0];
  const retention = {
    ...preflight,
    id: 124,
    display_title: "retention",
    updated_at: "2026-09-14T16:30:00.000Z",
  };
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) return Response.json(currentCommit());
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json({
        total_count: 2,
        workflow_runs: [retention, preflight],
      });
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
  });

  assert.equal(result.verifiedAt, UPDATED_AT);
});

test("rejects a successful retention run as lifecycle preflight evidence", async () => {
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) return Response.json(currentCommit());
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json(successfulLifecycleRun({ displayTitle: "retention" }));
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  await assert.rejects(
    () =>
      verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
        fetchImpl,
        now: () => NOW,
        sleep: async () => {},
      }),
    /live binding preflight is not verified/,
  );
});

test("bridges one direct parent lifecycle checkpoint only across evidence-verifier-only changes", async () => {
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) {
      return Response.json(currentCommit({
        parent: PARENT,
        files: [
          "tooling/ulc-linz-m5-lifecycle-executor-binding.mjs",
          "tooling/ulc-linz-m5-lifecycle-executor-binding-retry.test.mjs",
        ],
      }));
    }
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json(successfulLifecycleRun({
        head: PARENT,
        displayTitle: "m6-chain-34873471771-1-lifecycle_preflight",
      }));
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
  });

  assert.equal(result.verifiedHeadSha, HEAD);
  assert.equal(result.verifiedAt, UPDATED_AT);
});

test("bridges multiple consecutive evidence-only commits to the latest trusted lifecycle checkpoint", async () => {
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) {
      return Response.json(currentCommit({
        head: HEAD,
        parent: PARENT,
        files: [
          ".github/workflows/m6-ulc-production-refresh-chain.yml",
          "tooling/ulc-linz-m6-refresh-chain-safe-resume.test.mjs",
        ],
      }));
    }
    if (url.endsWith(`/commits/${PARENT}`)) {
      return Response.json(currentCommit({
        head: PARENT,
        parent: GRANDPARENT,
        files: [
          "tooling/ulc-linz-m5-lifecycle-executor-binding.mjs",
          "tooling/ulc-linz-m5-lifecycle-executor-binding-retry.test.mjs",
          ".github/workflows/m5-ulc-production-evidence.yml",
          "tooling/ulc-linz-m5-production-evidence-workflow.test.mjs",
        ],
      }));
    }
    if (url.endsWith(`/commits/${GRANDPARENT}`)) {
      return Response.json(currentCommit({ head: GRANDPARENT }));
    }
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json(successfulLifecycleRun({
        head: GRANDPARENT,
        displayTitle: "m6-chain-34873471771-1-lifecycle_preflight",
      }));
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  const result = await verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
    fetchImpl,
    now: () => NOW,
    sleep: async () => {},
  });

  assert.equal(result.verifiedHeadSha, HEAD);
  assert.equal(result.verifiedAt, UPDATED_AT);
});

test("refuses parent checkpoint reuse when the current commit changes any runtime or workflow file", async () => {
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/main")) return Response.json({ sha: HEAD });
    if (url.endsWith(`/commits/${HEAD}`)) {
      return Response.json(currentCommit({
        parent: PARENT,
        files: ["apps/ulc-linz/worker/index.ts"],
      }));
    }
    if (url.includes("/actions/workflows/m5-ulc-protected-lifecycle-operations.yml/runs")) {
      return Response.json(successfulLifecycleRun({
        head: PARENT,
        displayTitle: "m6-chain-34873471771-1-lifecycle_preflight",
      }));
    }
    throw new Error(`Unexpected GitHub evidence URL: ${url}`);
  };

  await assert.rejects(
    () =>
      verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
        fetchImpl,
        now: () => NOW,
        sleep: async () => {},
      }),
    /live binding preflight is not verified/,
  );
});

test("still fails closed after the bounded GitHub evidence retry budget is exhausted", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return new Response(null, { status: 503 });
  };

  await assert.rejects(
    () =>
      verifyUlcLinzM5LifecycleExecutorBinding(process.cwd(), {
        fetchImpl,
        now: () => NOW,
        sleep: async () => {},
      }),
    /current main head is unavailable/,
  );
  assert.equal(calls, 3);
});

test("rejects unknown V28 executor or protected dependency bytes before reading live evidence", async () => {
  const root = await mkdtemp(join(tmpdir(),"ulc-lifecycle-source-"));
  const worker = "apps/ulc-linz/worker";
  const workflow = ".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
  try {
    await mkdir(join(root,"apps/ulc-linz"),{recursive:true});
    await mkdir(join(root,".github/workflows"),{recursive:true});
    await cp(worker,join(root,worker),{recursive:true});
    await cp(workflow,join(root,workflow));
    for (const file of [
      "protected-lifecycle-operations.ts",
      "athlete-v28-protected-privacy.ts",
      "v28-schema-contract.ts",
    ]) {
      const path=join(worker,file);
      await appendFile(join(root,path),"\n// unreviewed source change\n");
      let calls=0;
      await assert.rejects(verifyUlcLinzM5LifecycleExecutorBinding(root,{
        fetchImpl:async()=>{calls++;throw Error("unexpected live evidence read");},
        now:()=>NOW,sleep:async()=>{},
      }),/executor baseline drifted/);
      assert.equal(calls,0);
      await cp(path,join(root,path));
    }
  } finally { await rm(root,{recursive:true,force:true}); }
});

test("rejects unknown V28 workflow or credential adapter before any live evidence read",async()=>{
  const root=await mkdtemp(join(tmpdir(),"ulc-lifecycle-boundary-"));
  const worker="apps/ulc-linz/worker";
  const workflow=".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
  const adapter=worker+"/protected-lifecycle-credential-operation.ts";
  const dependencies=["ulc-linz-v27-protected-acl.mjs","ulc-linz-v27-retention-hyperdrive.mjs"];
  try{
    await mkdir(join(root,"apps/ulc-linz"),{recursive:true});
    await mkdir(join(root,".github/workflows"),{recursive:true});
    await mkdir(join(root,"tooling"),{recursive:true});
    await cp(worker,join(root,worker),{recursive:true});
    await cp(workflow,join(root,workflow));
    for(const file of dependencies)await cp("tooling/"+file,join(root,"tooling",file));
    for(const [path,reason] of [[workflow,/workflow baseline drifted/],[adapter,/credential adapter baseline drifted/]]){
      await appendFile(join(root,path),"\n# unreviewed bytes\n");
      let calls=0;
      await assert.rejects(verifyUlcLinzM5LifecycleExecutorBinding(root,{
        fetchImpl:async()=>{calls++;throw Error("unexpected live evidence read");},
        now:()=>NOW,sleep:async()=>{},
      }),reason);
      assert.equal(calls,0);
      await cp(path,join(root,path));
    }
  }finally{await rm(root,{recursive:true,force:true});}
});

test("protected lifecycle workflow preserves independent V28 commit outcome and still fails closed", async()=>{
  const workflow=await readFile(".github/workflows/m5-ulc-protected-lifecycle-operations.yml","utf8");
  const marker="RESULT_PATH=\"$body\" OPERATION=\"$OPERATION\" HTTP_STATUS=\"$status\" node --input-type=module <<'NODE'";
  const lines=workflow.split("\n"), start=lines.findIndex(line=>line.trim()===marker);
  assert.ok(start>=0);
  const end=lines.findIndex((line,i)=>i>start&&line.trim()==="NODE");
  assert.ok(end>start);
  const parser=lines.slice(start+1,end).map(line=>line.slice(10)).join("\n");
  const root=await mkdtemp(join(tmpdir(),"ulc-v28-retention-result-"));
  try{
    const body=join(root,"result.json"),summary=join(root,"summary.txt");
    const complete={status:"completed",deferredAthleteCount:0,deletedCount:0,exceptionCount:0,purgedAppDeletionMarkers:0,purgedIdentityDeletionTombstones:0,purgedLifecycleAuditEvents:0};
    for(const [http,operation,payload,ok,reported] of [
      ["200","preflight",{status:"verified"},true,""],
      ["200","retention",{...complete,v28MetadataRetention:{status:"committed",count:0}},true,"affected rows 0"],
      ["200","retention",{...complete,v28MetadataRetention:{status:"not-applicable"}},true,"NOT-APPLICABLE"],
      ["503","retention",{status:"failed",v28MetadataRetention:{status:"committed",count:4}},false,"affected rows 4"],
      ["503","retention",{status:"failed",v28MetadataRetention:{status:"unknown"}},false,"UNKNOWN"],
      ["200","retention",{...complete,v28MetadataRetention:{status:"unknown"}},false,"UNKNOWN"],
      ["200","retention",{...complete,v28MetadataRetention:{status:"committed",count:-1}},false,"UNKNOWN"],
      ["200","retention",complete,false,"UNKNOWN"],
    ]){
      await writeFile(body,JSON.stringify(payload));await writeFile(summary,"");
      const run=spawnSync(process.execPath,["--input-type=module","-e",parser],{env:{...process.env,RESULT_PATH:body,GITHUB_STEP_SUMMARY:summary,OPERATION:operation,HTTP_STATUS:http},encoding:"utf8"});
      assert.equal(run.status===0,ok,run.stderr);
      const report=await readFile(summary,"utf8");assert.ok(report.includes(reported),report);
      if(http==="503")assert.match(report,/FAILED/);
    }
  }finally{await rm(root,{recursive:true,force:true});}
});
