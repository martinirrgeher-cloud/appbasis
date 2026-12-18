import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildApprovalEnvelope,canonicalSql,readReadinessEvidence,fetchCandidateReadiness} from "./ulc-linz-ap106-migration-envelope.mjs";

const hash=s=>createHash("sha256").update(s).digest("hex");
import {syntheticEvidence} from "./test-fixtures/ulc-linz-ap106-evidence.mjs";

test("AP106 only exact executed main CI readiness record can build the bound typed envelope",()=>{
  const input=syntheticEvidence();
  const response=buildApprovalEnvelope(input);
  assert.equal(response.canonicalSha256,hash(canonicalSql(response.columns)));
  assert.equal(response.migrationSha256,hash(input.migrationText));
  assert.equal(response.readinessEvidenceSha256,readReadinessEvidence(input).sha256);
  assert.equal(response.candidateRunId,12);
  for(const [key,value] of [
    ["authenticatedRun",{...input.authenticatedRun,head_sha:"3".repeat(40)}],
    ["authenticatedRun",{...input.authenticatedRun,event:"pull_request"}],
    ["authenticatedRun",{...input.authenticatedRun,run_attempt:2}],
    ["authenticatedJob",{...input.authenticatedJob,steps:[]}],
    ["authenticatedJob",{...input.authenticatedJob,run_id:99}],
    ["authenticatedLog","AP10 migration readiness: no schema-source changes"],
    ["authenticatedLog",input.authenticatedLog+input.authenticatedLog],
    ["authenticatedLog",input.authenticatedLog.replace('"status":"passed"','"status":"skipped"')],
    ["authenticatedLog",input.authenticatedLog.replace('"receiptId":10','"receiptId":99')],
    ["authenticatedLog",input.authenticatedLog.replace('"readinessReportSha256":"','"readinessReportSha256":"bad')],
    ["migrationText",input.migrationText+"-- drift"],
    ["generation","unknown"],
    ["verifiedBackupBytes",Buffer.alloc(0)],
    ["verifiedBindingBytes",Buffer.alloc(0)]
  ]) assert.throws(()=>buildApprovalEnvelope({...input,[key]:value}),/AP10\.6 STOP/);
});
test("AP106 uses existing restrictive additive parser, not general SQL",()=>{
  for(const sql of [
    "ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer DEFAULT 1;",
    "ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer NOT NULL;",
    "ALTER TABLE public.ulc_linz_ap106_sample DROP COLUMN label;",
    "ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN secret text;",
    "ALTER TABLE public.ulc_linz_video_sample ADD COLUMN distance integer;",
    "ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer; SELECT 1;",
    "ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer; ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance text;"
  ]) assert.throws(()=>buildApprovalEnvelope(syntheticEvidence({sql})));
});

test("AP106 authenticated GET-only transport binds run/job and never forwards token to signed log storage",async t=>{
  const input=syntheticEvidence();
  const calls=[];
  const fetch=t.mock.method(globalThis,"fetch",async (url,options)=>{
    calls.push({url,options});
    if(url.endsWith("/actions/runs/12"))return Response.json(input.authenticatedRun);
    if(url.endsWith("/actions/jobs/13"))return Response.json(input.authenticatedJob);
    if(url.endsWith("/actions/jobs/13/logs"))return new Response(null,{status:302,headers:{location:"https://ci-fixture.blob.core.windows.net/log?synthetic=1"}});
    if(url==="https://ci-fixture.blob.core.windows.net/log?synthetic=1")return new Response(input.authenticatedLog);
    throw Error("unexpected request");
  });
  const result=await fetchCandidateReadiness({runId:12,jobId:13,expected:input.expected,githubReadToken:"synthetic-token"});
  assert.equal(readReadinessEvidence({...input,...result}).runId,12);
  assert.equal(calls.length,4);
  assert.ok(calls.every(c=>c.options.method==="GET"));
  assert.equal(calls.at(-1).options.headers,undefined);
  fetch.mock.mockImplementation(async url=>url.endsWith("/logs")?
    new Response(null,{status:302,headers:{location:"https://unrelated.invalid/log"}}):
    Response.json(url.endsWith("/12")?input.authenticatedRun:input.authenticatedJob));
  await assert.rejects(fetchCandidateReadiness({runId:12,jobId:13,expected:input.expected,githubReadToken:"synthetic-token"}),/unrecognized signed/);
});
