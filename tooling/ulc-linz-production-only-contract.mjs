/**
 * Permanent ULC Production-only release policy.
 * This module is PURE: no database, network, git, or Cloudflare writes.
 * A new reviewed manifest authorizes one new immutable source delta; the
 * workflow and runner do not get cloned for every application update.
 */
import {
  assertK04ProtectedBindings, K04_STAGE_WORKER, K04_PRODUCTION_WORKER,
  K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  assertK05StageOriginIsolation, assertK05NewBindings, assertK05Candidate,
  assertK05ImmutableLive,
} from "./ulc-linz-k05-production-first-contract.mjs";

export const PERMANENT_WORKFLOW="ulc-linz-production-only-release.yml";
export const PERMANENT_GO="ULC-PRODUCTION-ONLY-APPROVED";
export const PERMANENT_EVIDENCE="ulc-linz-production-only-evidence";
export const PERMANENT_PLAN="releases/ulc-linz/production-only/current.json";
export const PERMANENT_RELEASE_FILES=Object.freeze([
  ".github/workflows/ulc-linz-production-only-release.yml",
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  "tooling/ulc-linz-production-only-contract.mjs",
  "tooling/ulc-linz-production-only-contract.test.mjs",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-production-only-workflow.test.mjs",
  "tooling/fixtures/ulc-linz-production-only-first-release.json",
  "docs/ulc-linz/B12-PERMANENT-PRODUCTION-ONLY-RELEASE.md",
  PERMANENT_PLAN,
].sort());
const SHA=/^[a-f0-9]{40}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const DIGEST=/^[a-f0-9]{64}$/;
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const stop=why=>{throw Error("ULC PERMANENT PRODUCTION STOP: "+why);};
const must=(yes,why)=>{if(!yes)stop(why);};
const orderedUnique=xs=>Array.isArray(xs)&&xs.length>0&&
  xs.every(x=>typeof x==="string"&&x.length>0)&&
  JSON.stringify(xs)===JSON.stringify([...new Set(xs)].sort());
const safeSourcePath=x=>!x.startsWith(".github/")&&
  (!x.startsWith("tooling/")||x.endsWith(".test.mjs"))&&
  !/(^|\/)(?:migrations?|proposals?|secrets?)(\/|$)/i.test(x)&&
  !/(^|\/)\.env(?:\.|$)/i.test(x)&&
  !/\.(?:sql|pem|key|p12)$/i.test(x)&&
  !/wrangler\./i.test(x)&&
  /^(?:apps\/ulc-linz\/(?:worker|test)\/|docs\/ulc-linz\/|tooling\/)/.test(x);

export function assertPermanentOperator(env){
  must(env?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    SHA.test(env?.GITHUB_SHA||"")&&
    env?.EXPECTED_MAIN_SHA===env.GITHUB_SHA&&
    /^[1-9]\d*$/.test(String(env?.GITHUB_RUN_ID||""))&&
    env?.GITHUB_WORKFLOW_REF?.endsWith(
      "/"+PERMANENT_WORKFLOW+"@refs/heads/main")&&
    env?.PRODUCTION_OPERATOR_GO===PERMANENT_GO,
    "independent first-attempt Production-only approval on exact main required");
  return true;
}

/** A plan is reviewed SOURCE data, not a workflow_dispatch input.
 * Future upgrades update exactly this manifest in a reviewed source PR. */
export function assertPermanentPlan(plan,{mainSha,changedSourcePaths,releasePaths,
  actualSourceBlobs,reviewedSourceBlobs}={}){
  must(object(plan)&&plan.version===1&&
    /^[a-z0-9][a-z0-9-]{4,80}$/.test(plan.releaseId||"")&&
    SHA.test(plan.baseline?.sourceSha||"")&&
    UUID.test(plan.baseline?.productionVersion||"")&&
    Number.isSafeInteger(plan.baseline?.deploymentReceiptId)&&
    plan.baseline.deploymentReceiptId>0&&
    Number.isSafeInteger(plan.baseline?.runId)&&plan.baseline.runId>0&&
    ["ulc-linz-k05-production-first-evidence",PERMANENT_EVIDENCE]
      .includes(plan.baseline?.environment)&&
    SHA.test(plan.reviewed?.sourceSha||"")&&
    SHA.test(plan.reviewed?.reviewHeadSha||"")&&
    Number.isSafeInteger(plan.reviewed?.pullRequest)&&plan.reviewed.pullRequest>0&&
    plan.reviewed.sourceSha!==plan.baseline.sourceSha&&
    SHA.test(mainSha||""),
    "reviewed release plan fields/immutable source identities invalid");
  must(orderedUnique(plan.sourceDiffPaths)&&
    plan.sourceDiffPaths.every(safeSourcePath)&&
    orderedUnique(changedSourcePaths)&&
    JSON.stringify(changedSourcePaths)===JSON.stringify(plan.sourceDiffPaths),
    "live source change list not exactly the approved reviewed diff");
  // Install workflow/runner exactly once. Every subsequent normal release
  // is a reviewed PLAN-ONLY change; the protected release implementation
  // must never drift silently together with an ordinary app update.
  const installation=plan.baseline.environment===
    "ulc-linz-k05-production-first-evidence";
  const expectedReleasePaths=installation?PERMANENT_RELEASE_FILES:
    [PERMANENT_PLAN];
  must(orderedUnique(releasePaths)&&
    JSON.stringify(releasePaths)===JSON.stringify(expectedReleasePaths),
    "release tooling must be installed once; later updates edit only reviewed manifest");
  must(object(actualSourceBlobs)&&object(reviewedSourceBlobs)&&
    plan.sourceDiffPaths.every(path=>
      typeof actualSourceBlobs[path]==="string"&&
      actualSourceBlobs[path]===reviewedSourceBlobs[path]),
    "reviewed ULC runtime/test blob changed since signed source approval");
  return Object.freeze({releaseId:plan.releaseId,mainSha,
    baselineSourceSha:plan.baseline.sourceSha,
    reviewedSourceSha:plan.reviewed.sourceSha,
    sourceFiles:plan.sourceDiffPaths.length});
}

/** Signed receipt must come from the already deployed previous release,
 * not a local statement, a canary alone, or a proposed new GitHub deployment. */
export function assertPreviousProductionReceipt({plan,receipt,statuses,run,jobs}={}){
  const b=plan?.baseline,details=receipt?.payload;
  const isK05=b?.environment==="ulc-linz-k05-production-first-evidence";
  const expectedWorkflow=".github/workflows/"+(isK05
    ?"ulc-linz-k05-production-first-release.yml":PERMANENT_WORKFLOW);
  const expectedJob=isK05?"k05-production-first-worker-only":"production-only-worker";
  const expectedKind=isK05?"ulc-k05-production-first-worker-live":
    "ulc-permanent-production-worker-live";
  const expectedSignName=isK05
    ?"Sign independent K05 Production LIVE receipt":
    "Sign independent Permanent Production-only LIVE receipt";
  const first=statuses?.[0];
  const job=jobs?.jobs?.[0];
  const steps=job?.steps||[];
  const required=[
    "Upload single NEW Production Worker version",
    "Immutable pre-deploy source/live fence; deploy ONLY checked Production version",
    expectedSignName,
  ];
  const passed=required.map(needle=>steps.findIndex(s=>
    s?.name?.startsWith(needle)&&s.status==="completed"&&
    s.conclusion==="success"));
  must(object(b)&&receipt?.id===b.deploymentReceiptId&&
    receipt.environment===b.environment&&receipt.sha===b.sourceSha&&
    receipt.creator?.login==="github-actions[bot]"&&
    object(details)&&details.kind===expectedKind&&
    details.mainSha===b.sourceSha&&
    details.productionVersion===b.productionVersion&&
    details.stageUnchanged===true&&
    details.databaseWrites===0&&
    details.roleChanges===0&&details.secretChanges===0&&
    details.stageTrafficChanges===0&&
    (details.prodIngressWorkersDev===undefined||
      details.prodIngressWorkersDev===true)&&
    details.runId===b.runId&&
    Number.isSafeInteger(details.existingBackupRunId)&&
    details.existingBackupRunId>0&&
    Array.isArray(statuses)&&statuses.length>0&&
    first.state==="success"&&first.creator?.login==="github-actions[bot]"&&
    run?.id===b.runId&&run.head_sha===b.sourceSha&&
    run.head_branch==="main"&&run.path===expectedWorkflow&&
    run.actor?.login==="martinirrgeher-cloud"&&
    run.status==="completed"&&run.conclusion==="success"&&
    run.run_attempt===1&&run.event==="workflow_dispatch"&&
    Array.isArray(jobs?.jobs)&&jobs.jobs.length===1&&
    job.name===expectedJob&&job.conclusion==="success"&&
    job.run_attempt===1&&
    passed.every(i=>i>=0)&&passed[0]<passed[1]&&passed[1]<passed[2],
    "previous release was not signed by protected GitHub Actions workflow on main");
  return true;
}

function ingress(response,worker){
  const r=response?.result;
  must(response?.success===true&&r?.name===worker&&
    r.subdomain?.enabled===true&&r.subdomain?.previews_enabled===false&&
    Array.isArray(r.references?.domains)&&r.references.domains.length===0,
    "live Worker URL, ingress or custom-domain boundary drift");
}
export function assertPermanentLiveBaseline({plan,stageWorker,productionWorker,
  stageVersion,productionVersion,stageBindings,productionBindings,prodCanary}={}){
  ingress(stageWorker,K04_STAGE_WORKER);
  ingress(productionWorker,K04_PRODUCTION_WORKER);
  must(UUID.test(stageVersion||"")&&UUID.test(productionVersion||"")&&
    stageVersion!==productionVersion&&
    productionVersion===plan?.baseline?.productionVersion&&
    prodCanary?.kind==="ulc-linz-k04-canonical"&&
    prodCanary.gitSha===plan.baseline.sourceSha&&
    Array.isArray(stageBindings)&&Array.isArray(productionBindings),
    "LIVE Production 100-percent version/canary does not match signed baseline");
  must(stageBindings.filter(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17")
    .length===1&&stageBindings.some(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"&&x.text==="enabled")&&
    stageBindings.some(x=>x.name==="APPBASIS_BUILD_SHA"&&SHA.test(x.text||"")),
    "LIVE Stage calendar/SHA not valid");
  const equivalentStage=stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x);
  const a=assertK04ProtectedBindings("stage",equivalentStage);
  const b=assertK04ProtectedBindings("production",productionBindings);
  must(new Set([a.applicationHyperdriveId,a.securityHyperdriveId,
    b.applicationHyperdriveId,b.securityHyperdriveId]).size===4,
    "four Stage/Production application/audit Hyperdrives not isolated");
  return Object.freeze({stageVersion,productionVersion});
}

export function assertPermanentCanonicalCandidate(input){
  return assertK05Candidate(input);
}
export function assertPermanentImmutableLive(input){
  return assertK05ImmutableLive(input);
}
export function assertPermanentStageOriginIsolation(input){
  return assertK05StageOriginIsolation(input);
}
export function assertPermanentNewBindings(input){
  return assertK05NewBindings(input);
}
export function classifyPermanentCanary({canary,targetSha,oldSha}={}){
  must(SHA.test(targetSha||"")&&SHA.test(oldSha||"")&&
    canary?.kind==="ulc-linz-k04-canonical",
    "unknown or unverified production canary kind");
  if(canary.gitSha===targetSha)return "new";
  if(canary.gitSha===oldSha)return "old";
  stop("unexpected Production canary source during rollout");
}
export function assertPermanentAfterDeploy({before,after,version,mainSha,canary}={}){
  must(object(before)&&object(after)&&UUID.test(version||"")&&
    version!==before.productionVersion&&
    after.productionVersion===version&&
    after.stageVersion===before.stageVersion&&
    JSON.stringify(after.stageBindings)===JSON.stringify(before.stageBindings)&&
    canary?.kind==="ulc-linz-k04-canonical"&&canary?.gitSha===mainSha,
    "Production 100-percent or Stage/canary readback changed");
  assertPermanentNewBindings({before:before.productionBindings,
    after:after.productionBindings,buildSha:mainSha});
  return true;
}

export function createPermanentRecoveryJournal({phase,runId,sourceSha,previousVersion,
  stageVersion,newVersion=null,bundleDigest=null,backupRunId=null,
  receiptId=null,observedAt}={}){
  const allowed=new Set(["preflight","built","upload-started",
    "upload-command-returned","upload-version-observed","uploaded",
    "traffic-switch-started","traffic-command-returned","live-verified","receipt-signed"]);
  must(allowed.has(phase)&&Number.isSafeInteger(runId)&&runId>0&&
    SHA.test(sourceSha||"")&&UUID.test(previousVersion||"")&&
    UUID.test(stageVersion||"")&&
    (newVersion===null||UUID.test(newVersion))&&
    (bundleDigest===null||DIGEST.test(bundleDigest))&&
    (backupRunId===null||(Number.isSafeInteger(backupRunId)&&backupRunId>0))&&
    (receiptId===null||(Number.isSafeInteger(receiptId)&&receiptId>0))&&
    typeof observedAt==="string"&&Number.isFinite(Date.parse(observedAt)),
    "untrusted/sensitive recovery journal fields");
  return Object.freeze({schema:1,kind:"ulc-permanent-production-recovery",
    worker:K04_PRODUCTION_WORKER,phase,runId,sourceSha,
    previousProductionVersion:previousVersion,stageVersion,
    newProductionVersion:newVersion,bundleDigest,backupRunId,
    receiptId,observedAt});
}
