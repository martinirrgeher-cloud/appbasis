/**
 * PERMANENT Production-only Worker release; new reviewed plan on each update.
 *
 * Not a K04 recovery or a Stage release. Fail closed on old PROD ingress,
 * unreviewed sources, CI, provider/role/Hyperdrive drift, missing backup,
 * secret HMAC, unexpected source bundles or partial/cross-target deploys.
 * Actual Cloudflare mutation is possible only from separately approved
 * protected m4-dr workflow_dispatch and after all read-only gates.
 *
 * CLI: preflight | build | upload | deploy | record | cleanup
 */
import {createHash,createHmac} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {admitV2Release,verifyV2PRGates,verifyV2SourceChainReview,
  V2_BOOTSTRAP_BASE,V2_BOOTSTRAP_MERGE_SHA,B142_SOURCE_MERGE,B142_SIGNED_BASE,
  B142_FAILED_RUN_ID,V2_TB01_B30_SHA,V2_TB01_APP_SHA,
  V2_TB01C_APP_SHA}
  from "./ulc-linz-release-v2-admission.mjs";
import {B18_CHAIN,B20_SOURCE_CHAIN,B21_ANW_SOURCE_CHAIN,
  ANW03_SOURCE_CHAIN,ANW03_SIGNED_PRODUCTION_SOURCE,
  ANW03_CLEANUP_MERGE,ANW03_APP_MERGE,
  verifyAnw03CleanupHistoricalP2,
  B21_ANW_MERGE,B21_ANW_FAILED_RUN_ID,B18_LAST_SIGNED_SOURCE,
  B18_B16_MERGE,B18_B17_MERGE,B20_B18_MERGE,B20_B19_MERGE}
  from "./ulc-linz-v2-source-chain.mjs";
import {verifyT41EncryptedBackupJobs,verifyT41ExactProductionUrls} from
  "./ulc-linz-t41-production-evidence.mjs";
import {assertT54ProductionHyperdriveReadback} from
  "./ulc-linz-t54-production-readiness.mjs";
import {trafficVersion,providerOrigin,parseUpload} from
  "./ulc-linz-t45-worker-only-release.mjs";
import {
  K04_PRODUCTION_URL,K04_STAGE_URL,K04_PRODUCTION_WORKER,
  K04_STAGE_WORKER,normalizeK04LiveWorkerBindings,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  PERMANENT_WORKFLOW,PERMANENT_EVIDENCE,PERMANENT_PLAN,
  B14_MASTERDATA_POLICY_FILES,
  assertPermanentOperator,assertPermanentPlan,assertPreviousProductionReceipt,
  assertPermanentLiveBaseline,assertPermanentCanonicalCandidate,
  assertPermanentImmutableLive,assertPermanentStageOriginIsolation,
  assertPermanentNewBindings,assertPermanentAfterDeploy,
  classifyPermanentCanary,createPermanentRecoveryJournal,
} from "./ulc-linz-production-only-contract.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-production-only");
const STATE=join(DIR,"state.json");
const JOURNAL=join(DIR,"recovery-journal.json");
const STAGE_CONFIG="wrangler.production-only-stage.OFFLINE.generated.json";
const PROD_CONFIG="wrangler.production-only-production.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const EXPECTED_AUTH_HMAC=
  "0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100";
const stop=why=>{throw Error("PERMANENT PROD FIRST STOP: "+why);};
const must=(v,why)=>{if(!v)stop(why);};
const env=k=>{const s=process.env[k];must(typeof s==="string"&&s.length>0,"missing "+k);return s;};
const guard=()=>assertPermanentOperator(process.env);
function run(bin,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const child=spawnSync(bin,args,{cwd,encoding:"utf8",timeout,
    maxBuffer:16*1024*1024,env:{...process.env,...extras},
    stdio:["ignore","pipe","pipe"]});
  must(!child.error&&child.status===0,
    bin+" failed ("+String(child.status)+"): "+String(child.stderr||child.error?.message||"").slice(-1800));
  return String(child.stdout||"")+"\n"+String(child.stderr||"");
}
function git(...args){return run("git",args).trim();}
async function get(url,token){
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+token,Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28"},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"read-only provider HTTP "+response.status+" "+new URL(url).pathname);
  return response.json();
}
async function github(path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com/repos/"+
    env("GITHUB_REPOSITORY")+path,{
      method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
        Accept:"application/vnd.github+json",
        "X-GitHub-Api-Version":"2022-11-28",
        ...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(30000)});
  must(response.ok,"GitHub request "+method+" "+path.split("?")[0]+
    " HTTP "+response.status);
  return response.json();
}
async function cf(route){
  const url="https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route;
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare GET unsuccessful: "+route.split("?")[0]);
  return x;
}
function authSecret(){
  const s=env("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET");
  must(s.length>=32&&s.trim()===s,"Production auth secret contract invalid");
  const h=createHmac("sha256",s)
    .update("appbasis:ulc-linz:production:better-auth-secret:v1").digest("hex");
  must(h===EXPECTED_AUTH_HMAC,
    "signed Production Better Auth secret fingerprint changed");
  return s;
}
async function automaticV2Plan(){
  // No handwritten follow-up manifest: derive the source and release baseline
  // only from the latest GitHub bot-signed successful live deployment.
  const sha=env("GITHUB_SHA");
  must(SHA.test(sha),"V2 main SHA missing");
  const history=await github("/deployments?environment="+
    encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(history)&&history.length===1,
    "V2 previous signed Production receipt not found");
  const receipt=history[0];
  const payload=typeof receipt.payload==="string"
    ?JSON.parse(receipt.payload):receipt.payload;
  must(receipt.creator?.login==="github-actions[bot]"&&
    receipt.environment===PERMANENT_EVIDENCE&&
    SHA.test(receipt.sha||"")&&UUID.test(payload?.productionVersion||"")&&
    Number.isSafeInteger(receipt.id)&&receipt.id>0&&
    Number.isSafeInteger(payload?.runId)&&payload.runId>0,
    "V2 last Production receipt lacks signed identity");
  const baseline={sourceSha:receipt.sha,
    productionVersion:payload.productionVersion,
    deploymentReceiptId:receipt.id,runId:payload.runId,
    environment:PERMANENT_EVIDENCE};
  const [statuses,run,jobs,compare,associated]=await Promise.all([
    github("/deployments/"+receipt.id+"/statuses?per_page=100"),
    github("/actions/runs/"+payload.runId),
    github("/actions/runs/"+payload.runId+"/jobs?per_page=100&page=1"),
    github("/compare/"+receipt.sha+"..."+sha),
    github("/commits/"+sha+"/pulls?per_page=100"),
  ]);
  assertPreviousProductionReceipt({plan:{baseline},receipt,statuses,run,jobs});
  must(Array.isArray(associated)&&associated.length<100,
    "V2 merged PR inventory unavailable or truncated");
  const matches=associated.filter(x=>x.merge_commit_sha===sha&&
    x.merged_at!==null);
  must(matches.length===1,"V2 HEAD is not exactly one merged source PR");
  const pr=await github("/pulls/"+matches[0].number);
  const [reviews,comments,issueComments]=await Promise.all([
    github("/pulls/"+pr.number+"/reviews?per_page=100"),
    github("/pulls/"+pr.number+"/comments?per_page=100"),
    github("/issues/"+pr.number+"/comments?per_page=100"),
  ]);
  must(Array.isArray(reviews)&&reviews.length<100&&
    Array.isArray(comments)&&comments.length<100&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "V2 independent review evidence incomplete");
  const readChangedPaths=range=>{
    const raw=git("diff","--name-status","--no-renames",range);
    return raw.split("\n").filter(Boolean).map(line=>{
      const cells=line.split("\t");
      must(cells.length===2,"V2 changed-file diff ambiguous");
      return {status:cells[0],path:cells[1]};
    });
  };
  const changes=readChangedPaths(baseline.sourceSha+".."+sha);
  // A bounded reviewed source-only chain is NOT an alternative production
  // receipt. Only the exact B16/B17 prefix and a THIRD independently
  // reviewed bridge PR can precede one final ordinary app PR.
  const sourceChainCandidate=baseline.sourceSha===B18_LAST_SIGNED_SOURCE&&
    compare.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    compare.commits[0]?.sha===B18_B16_MERGE&&
    compare.commits[1]?.sha===B18_B17_MERGE&&
    compare.commits[3]?.sha===sha;
  const postB19CheckpointCandidate=baseline.sourceSha===B18_LAST_SIGNED_SOURCE&&
    compare.status==="ahead"&&compare.total_commits===6&&
    Array.isArray(compare.commits)&&compare.commits.length===6&&
    compare.commits[0]?.sha===B18_B16_MERGE&&
    compare.commits[1]?.sha===B18_B17_MERGE&&
    compare.commits[2]?.sha===B20_B18_MERGE&&
    compare.commits[3]?.sha===B20_B19_MERGE&&
    compare.commits[5]?.sha===sha;
  // The B21 seventh commit is ONLY a correction for the exact ANW first-
  // attempt pre-provider failure, never an additional generic app release.
  const anwPreproviderRecoveryCandidate=
    baseline.sourceSha===B18_LAST_SIGNED_SOURCE&&
    compare.status==="ahead"&&compare.total_commits===7&&
    Array.isArray(compare.commits)&&compare.commits.length===7&&
    compare.commits[0]?.sha===B18_B16_MERGE&&
    compare.commits[1]?.sha===B18_B17_MERGE&&
    compare.commits[2]?.sha===B20_B18_MERGE&&
    compare.commits[3]?.sha===B20_B19_MERGE&&
    compare.commits[5]?.sha===B21_ANW_MERGE&&
    compare.commits[6]?.sha===sha;
  // ANW-03: the last *signed* Production source predates exactly two
  // separately reviewed main squashes: #924 cleanup and #926 application.
  // A third, source-policy-only PR is required to admit that exact chain.
  // Never infer an unpinned policy exception from a raw commit count.
  const anw03PolicyBridgeCandidate=
    baseline.sourceSha===ANW03_SIGNED_PRODUCTION_SOURCE&&
    compare.status==="ahead"&&compare.total_commits===3&&
    Array.isArray(compare.commits)&&compare.commits.length===3&&
    compare.commits[0]?.sha===ANW03_CLEANUP_MERGE&&
    compare.commits[1]?.sha===ANW03_APP_MERGE&&
    compare.commits[2]?.sha===sha;
  const sourceChainSpec=anw03PolicyBridgeCandidate?ANW03_SOURCE_CHAIN:
    anwPreproviderRecoveryCandidate?B21_ANW_SOURCE_CHAIN:
    postB19CheckpointCandidate?B20_SOURCE_CHAIN:B18_CHAIN;
  const chainCandidate=sourceChainCandidate||postB19CheckpointCandidate||
    anwPreproviderRecoveryCandidate||anw03PolicyBridgeCandidate;
  const finalAppChanges=chainCandidate?
    readChangedPaths(compare.commits[sourceChainSpec.length-1].sha+".."+sha):undefined;
  const recoveryFirstSha=Array.isArray(compare.commits)&&
    compare.commits.length===2&&
    [V2_BOOTSTRAP_MERGE_SHA,B142_SOURCE_MERGE]
      .includes(compare.commits[0]?.sha)
    ?compare.commits[0].sha:null;
  const recoveryChanges=recoveryFirstSha===null?undefined:
    readChangedPaths(recoveryFirstSha+".."+sha);
  // Mandatory PR checks MUST pass on the final reviewed PR HEAD. A clean
  // main push CI does not prove a failing PR was ever safe to merge.
  // Source-policy is path-filtered, so it is mandatory only for the exact
  // initial V2 installation or changes to that protected source surface.
  const policyRelevant=finalAppChanges||changes;
  const requirePolicy=policyRelevant.some(x=>
    x.path.startsWith("tooling/ulc-linz-production-only-")||
    x.path.startsWith(".github/workflows/ulc-linz-production-only-")||
    x.path==="releases/ulc-linz/production-only/current.json");
  const checkConfigs={
    ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",
    policy:"ulc-linz-production-only-source-policy.yml",
  };
  const inventories=await Promise.all(Object.values(checkConfigs).map(
    filename=>github("/actions/workflows/"+filename+
      "/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1")));
  const checks=Object.fromEntries(await Promise.all(
    Object.keys(checkConfigs).map(async (key,i)=>{
      const inventory=inventories[i];
      must(inventory&&Array.isArray(inventory.workflow_runs)&&
        inventory.total_count===inventory.workflow_runs.length&&
        inventory.total_count<100,
        "V2 PR workflow inventory not complete: "+key);
      const run=inventory.workflow_runs[0];
      const jobs=run
        ?await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1")
        :{jobs:[],total_count:0};
      return [key,{inventory,jobs}];
    })));
  // This independent PR inventory survives Github's post-squash clearing
  // of workflow_runs[].pull_requests. Require the exact owner/repo, branch,
  // full head SHA, base main and unique PR lifetime across each checked run.
  must(pr.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
    pr.head?.repo?.owner?.login==="martinirrgeher-cloud",
    "V2 reviewed source PR must come from the trusted repository");
  const branchPrs=await github("/pulls?state=all&head="+
    encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+
    "&per_page=100&page=1");
  must(Array.isArray(branchPrs)&&branchPrs.length>0&&
    branchPrs.length<100,
    "V2 historical PR identity inventory empty or truncated");
  verifyV2PRGates({pr,checks,requirePolicy,branchPrs});
  let sourceChainEvidence;
  if(chainCandidate){
    // Read-only, immutable GitHub PR/CI/review evidence for EACH prior
    // main squash. The source-chain pure admission checks the exact
    // statuses/ordering and independently verified booleans. This never
    // requests Cloudflare/Neon or writes a forged deployment receipt.
    const segments=[];
    for(let i=0;i<sourceChainSpec.length;i++){
      const expected=sourceChainSpec[i];
      const segmentSha=compare.commits[i].sha;
      const preceding=i===0?baseline.sourceSha:compare.commits[i-1].sha;
      const linked=await github("/commits/"+segmentSha+"/pulls?per_page=100");
      must(Array.isArray(linked)&&linked.length===1&&
        linked[0]?.number===expected.number&&
        linked[0]?.merge_commit_sha===segmentSha&&
        linked[0]?.merged_at!==null,
        "B18 source-chain commit must originate from exactly one reviewed PR: "+i);
      const historicalReviewed=await github("/pulls/"+expected.number);
      must(historicalReviewed?.number===expected.number&&historicalReviewed.merged===true&&
        historicalReviewed.merge_commit_sha===segmentSha&&
        historicalReviewed.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
        historicalReviewed.head.repo.owner?.login==="martinirrgeher-cloud",
        "B18 exact reviewed historical source PR unavailable: "+i);
      const [oldReviews,oldComments,oldIssueComments,oldBranchPrs,
        oldInventories,oldMainCi]=await Promise.all([
        github("/pulls/"+expected.number+"/reviews?per_page=100"),
        github("/pulls/"+expected.number+"/comments?per_page=100"),
        github("/issues/"+expected.number+"/comments?per_page=100"),
        github("/pulls?state=all&head="+
          encodeURIComponent("martinirrgeher-cloud:"+historicalReviewed.head.ref)+
          "&per_page=100&page=1"),
        Promise.all(Object.values(checkConfigs).map(filename=>
          github("/actions/workflows/"+filename+
            "/runs?event=pull_request&head_sha="+historicalReviewed.head.sha+
            "&per_page=100&page=1"))),
        verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),
          sha:segmentSha,token:env("GH_TOKEN")}).then(Boolean),
      ]);
      must(Array.isArray(oldBranchPrs)&&oldBranchPrs.length>0&&
        oldBranchPrs.length<100,
        "B18 historical PR branch ancestry unavailable: "+i);
      const oldChecks=Object.fromEntries(await Promise.all(
        Object.keys(checkConfigs).map(async (key,j)=>{
          const inventory=oldInventories[j];
          must(inventory&&Array.isArray(inventory.workflow_runs)&&
            inventory.total_count===inventory.workflow_runs.length&&
            inventory.total_count<100,
            "B18 PR workflow inventory incomplete: "+i+"/"+key);
          const oldRun=inventory.workflow_runs[0];
          const jobs=oldRun
            ?await github("/actions/runs/"+oldRun.id+
              "/jobs?per_page=100&page=1")
            :{jobs:[],total_count:0};
          return [key,{inventory,jobs}];
        })));
      const verifiedPRGates=verifyV2PRGates({
        pr:historicalReviewed,checks:oldChecks,requirePolicy:expected.requiresPolicy,
        branchPrs:oldBranchPrs,
      });
      // #924 has ONE known, documented historical Codex P2: a now-dead
      // T11 test import. Never misrepresent it as a clean earlier review.
      // This exact policy PR repairs and actually runs the surviving T10
      // negative tests in the existing protected source-only gate.
      const historicReview={pr:historicalReviewed,reviews:oldReviews,
        comments:oldComments,issueComments:oldIssueComments};
      const verifiedReview=anw03PolicyBridgeCandidate&&expected.number===924
        ?verifyAnw03CleanupHistoricalP2(historicReview)
        :verifyV2SourceChainReview(historicReview);
      must(verifiedReview===true&&oldMainCi===true,
        "B18 independent prior PR review/main-CI missing: "+i);
      segments.push({pr:historicalReviewed,
        changes:readChangedPaths(preceding+".."+segmentSha),
        verifiedPRGates,verifiedReview,verifiedMainCI:oldMainCi,
        ...(anw03PolicyBridgeCandidate&&expected.number===924
          ?{reviewRecovery:"exact-b25-orphaned-t11-test-p2"}:{})});
    }
    // The failed first attempt is an immutable RUN, not an operator-supplied
    // success claim. Require its exact step chronology, including no writes.
    const [failedRun,failedJobs]=anwPreproviderRecoveryCandidate
      ?await Promise.all([
        github("/actions/runs/"+B21_ANW_FAILED_RUN_ID),
        github("/actions/runs/"+B21_ANW_FAILED_RUN_ID+"/jobs?per_page=100&page=1"),
      ]):[undefined,undefined];
    sourceChainEvidence={segments,finalChanges:finalAppChanges,
      originalChanges:anwPreproviderRecoveryCandidate
        ?readChangedPaths(compare.commits[4].sha+".."+B21_ANW_MERGE)
        :undefined,
      failedRun,failedJobs,
      mode:anw03PolicyBridgeCandidate?"anw03-post-cleanup-policy-bridge":
        anwPreproviderRecoveryCandidate?"anw-preprovider-recovery":
        postB19CheckpointCandidate?"post-b19-checkpoint":"b18"};
  }
  // Permanent, bounded source-only maintenance prefix. This is only READ
  // operations: prove every squash parent, independently reviewed GitHub PR,
  // completed PR gates and green push/main CI BEFORE build/provider access.
  // The pure admission layer rejects runtime/workflows/policies in generic
  // maintenance and admits only the two exact B26+B27+ANW-04 and
  // B28+ANW-05A+B29 one-time evidence-bound source-policy seeds.
  const maintenanceCandidate=!chainCandidate&&
    ![V2_BOOTSTRAP_BASE,B142_SIGNED_BASE,B18_LAST_SIGNED_SOURCE,
      ANW03_SIGNED_PRODUCTION_SOURCE].includes(baseline.sourceSha)&&
    compare.status==="ahead"&&Number.isInteger(compare.total_commits)&&
    compare.total_commits>=2&&compare.total_commits<=7&&
    Array.isArray(compare.commits)&&
    compare.commits.length===compare.total_commits&&
    compare.commits.at(-1)?.sha===sha;
  let maintenanceEvidence;
  if(maintenanceCandidate){
    const chain=[baseline.sourceSha,...compare.commits.map(x=>x.sha)];
    for(let i=1;i<chain.length;i++){
      const parents=git("rev-list","--parents","-n","1",chain[i])
        .trim().split(/\s+/);
      must(parents.length===2&&parents[0]===chain[i]&&
        parents[1]===chain[i-1],
        "V2 maintenance source history must be a strict linear squash chain");
    }
    const segments=[];
    for(let i=0;i<compare.total_commits-1;i++){
      const segmentSha=compare.commits[i].sha;
      const preceding=chain[i];
      const linked=await github("/commits/"+segmentSha+"/pulls?per_page=100");
      must(Array.isArray(linked)&&linked.length===1&&
        linked[0]?.merge_commit_sha===segmentSha&&
        linked[0]?.merged_at!==null,
        "V2 maintenance commit must belong to exactly one merged PR");
      const prior=await github("/pulls/"+linked[0].number);
      must(prior?.merged===true&&prior.merge_commit_sha===segmentSha&&
        prior.base?.ref==="main"&&
        prior.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
        prior.head.repo.owner?.login==="martinirrgeher-cloud",
        "V2 maintenance PR source identity differs");
      const priorChanges=readChangedPaths(preceding+".."+segmentSha);
      const [oldReviews,oldComments,oldIssueComments,oldBranchPrs,
        oldInventories,oldMainCi]=await Promise.all([
        github("/pulls/"+prior.number+"/reviews?per_page=100"),
        github("/pulls/"+prior.number+"/comments?per_page=100"),
        github("/issues/"+prior.number+"/comments?per_page=100"),
        github("/pulls?state=all&head="+
          encodeURIComponent("martinirrgeher-cloud:"+prior.head.ref)+
          "&per_page=100&page=1"),
        Promise.all(Object.values(checkConfigs).map(filename=>
          github("/actions/workflows/"+filename+
            "/runs?event=pull_request&head_sha="+prior.head.sha+
            "&per_page=100&page=1"))),
        verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),
          sha:segmentSha,token:env("GH_TOKEN")}).then(Boolean),
      ]);
      must(Array.isArray(oldBranchPrs)&&oldBranchPrs.length>0&&
        oldBranchPrs.length<100,
        "V2 maintenance historical PR branch inventory invalid");
      const oldChecks=Object.fromEntries(await Promise.all(
        Object.keys(checkConfigs).map(async (key,j)=>{
          const inventory=oldInventories[j];
          must(inventory&&Array.isArray(inventory.workflow_runs)&&
            inventory.total_count===inventory.workflow_runs.length&&
            inventory.total_count<100,
            "V2 maintenance PR test inventory missing/incomplete");
          const oldRun=inventory.workflow_runs[0];
          const jobs=oldRun
            ?await github("/actions/runs/"+oldRun.id+
              "/jobs?per_page=100&page=1")
            :{jobs:[],total_count:0};
          return [key,{inventory,jobs}];
        })));
      const priorPolicy=priorChanges.some(x=>
        x.path.startsWith("tooling/ulc-linz-production-only-")||
        x.path.startsWith(".github/workflows/ulc-linz-production-only-")||
        x.path==="releases/ulc-linz/production-only/current.json");
      const verifiedPRGates=verifyV2PRGates({
        pr:prior,checks:oldChecks,requirePolicy:priorPolicy,
        branchPrs:oldBranchPrs,
      });
      const verifiedReview=verifyV2SourceChainReview({
        pr:prior,reviews:oldReviews,comments:oldComments,
        issueComments:oldIssueComments,
      });
      must(verifiedPRGates===true&&verifiedReview===true&&
        oldMainCi===true,
        "V2 maintenance PR review/main CI incomplete");
      // One-time B27 modified the signed-release source/security workflow.
      // Its own protected job is not the regular Production-only policy;
      // independently require its exact final-HEAD, first-attempt PASS.
      let verifiedPermanentPolicy=false;
      if(prior.number===930||
         (prior.number===936&&segmentSha===V2_TB01_B30_SHA)||
         (prior.number===940&&segmentSha===V2_TB01C_APP_SHA)){
        const inventory=await github(
          "/actions/workflows/ulc-linz-permanent-release-source-policy.yml"+
          "/runs?event=pull_request&head_sha="+prior.head.sha+
          "&per_page=100&page=1");
        must(inventory?.total_count===1&&
          Array.isArray(inventory.workflow_runs)&&
          inventory.workflow_runs.length===1,
          "reviewed B27/B30/TB-01C permanent source policy inventory missing/ambiguous");
        const run=inventory.workflow_runs[0];
        const jobList=await github("/actions/runs/"+run.id+
          "/jobs?per_page=100&page=1");
        must(run.event==="pull_request"&&
          run.path===".github/workflows/ulc-linz-permanent-release-source-policy.yml"&&
          run.head_sha===prior.head.sha&&
          run.head_branch===prior.head.ref&&
          run.status==="completed"&&run.conclusion==="success"&&
          run.run_attempt===1&&
          jobList?.total_count===jobList.jobs?.length&&
          jobList.jobs.some(j=>j.name==="signed-release-source-only"&&
            j.run_id===run.id&&j.status==="completed"&&
            j.conclusion==="success"&&j.run_attempt===1)&&
          jobList.jobs.every(j=>j.conclusion==="success"||
            j.conclusion==="skipped"),
          "B27/B30/TB-01C permanent signed-release source policy must PASS on exact reviewed HEAD");
        verifiedPermanentPolicy=true;
      }
      // ANW-05A: B29 changed the canonical K03c dual-bundle workflow.
      // Independently require its specific final reviewed HEAD to have one
      // successful, first-attempt, offline bundle job (no provider access).
      let verifiedK03cBundle=false;
      if((prior.number===932&&
         segmentSha==="3ce052c782c868e53b8aa445dbd71dbd2e06b3b4")||
         (prior.number===934&&segmentSha===V2_TB01_APP_SHA)||
         (prior.number===940&&segmentSha===V2_TB01C_APP_SHA)){
        const inventory=await github(
          "/actions/workflows/ulc-linz-k03c-canonical-build.yml"+
          "/runs?event=pull_request&head_sha="+prior.head.sha+
          "&per_page=100&page=1");
        must(inventory?.total_count===1&&
          Array.isArray(inventory.workflow_runs)&&
          inventory.workflow_runs.length===1,
          "B29/TB-01/TB-01C K03c exact-head dual-target bundle run missing or ambiguous");
        const run=inventory.workflow_runs[0];
        const jobList=await github("/actions/runs/"+run.id+
          "/jobs?per_page=100&page=1");
        must(run.event==="pull_request"&&
          run.path===".github/workflows/ulc-linz-k03c-canonical-build.yml"&&
          run.head_sha===prior.head.sha&&
          run.head_branch===prior.head.ref&&
          run.status==="completed"&&run.conclusion==="success"&&
          run.run_attempt===1&&
          jobList?.total_count===jobList.jobs?.length&&
          jobList.jobs.some(j=>
            j.name==="Canonical Stage/Production Wrangler bundles (NO PROVIDER)"&&
            j.run_id===run.id&&j.status==="completed"&&
            j.conclusion==="success"&&j.run_attempt===1)&&
          jobList.jobs.every(j=>j.conclusion==="success"||
            j.conclusion==="skipped"),
          "B29/TB-01/TB-01C K03c canonical dual-target bundle must PASS on exact reviewed HEAD");
        verifiedK03cBundle=true;
      }
      segments.push({pr:prior,previousSha:preceding,
        changes:priorChanges,
        verifiedPRGates,verifiedReview,verifiedMainCI:oldMainCi,
        verifiedPermanentPolicy,verifiedK03cBundle});
    }
    maintenanceEvidence={
      segments,
      finalChanges:readChangedPaths(chain.at(-2)+".."+sha),
    };
  }
  // B14.2 first attempt #49031743533 failed exclusively in the
  // READ-ONLY admission step, before build/upload/deploy. A second reviewed
  // squash can be admitted only with independent provenance for BOTH PRs.
  let b142Evidence;
  if(recoveryFirstSha===B142_SOURCE_MERGE&&
     baseline.sourceSha===B142_SIGNED_BASE){
    const originalPr=await github("/pulls/914");
    must(originalPr?.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
      originalPr.head.repo.owner?.login==="martinirrgeher-cloud",
      "B14.2 original PR repository identity mismatch");
    const [priorReviews,priorComments,priorIssueComments,
      failedRun,failedJobs,priorInventories,priorBranchPrs]=await Promise.all([
      github("/pulls/914/reviews?per_page=100"),
      github("/pulls/914/comments?per_page=100"),
      github("/issues/914/comments?per_page=100"),
      github("/actions/runs/"+B142_FAILED_RUN_ID),
      github("/actions/runs/"+B142_FAILED_RUN_ID+"/jobs?per_page=100&page=1"),
      Promise.all(Object.values(checkConfigs).map(filename=>
        github("/actions/workflows/"+filename+
          "/runs?event=pull_request&head_sha="+originalPr.head.sha+
          "&per_page=100&page=1"))),
      github("/pulls?state=all&head="+
        encodeURIComponent("martinirrgeher-cloud:"+originalPr.head.ref)+
        "&per_page=100&page=1"),
    ]);
    const priorChecks=Object.fromEntries(await Promise.all(
      Object.keys(checkConfigs).map(async (key,i)=>{
        const inventory=priorInventories[i];
        must(inventory&&Array.isArray(inventory.workflow_runs)&&
          inventory.total_count===inventory.workflow_runs.length&&
          inventory.total_count<100,
          "B14.2 original PR workflow inventory incomplete: "+key);
        const run=inventory.workflow_runs[0];
        const jobs=run
          ?await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1")
          :{jobs:[],total_count:0};
        return [key,{inventory,jobs}];
      })));
    must(Array.isArray(priorBranchPrs)&&priorBranchPrs.length>0&&
      priorBranchPrs.length<100,
      "B14.2 original branch identity incomplete");
    const originalCiVerified=verifyV2PRGates({
      pr:originalPr,checks:priorChecks,
      requirePolicy:false,branchPrs:priorBranchPrs,
    });
    b142Evidence={originalPr,reviews:priorReviews,comments:priorComments,
      issueComments:priorIssueComments,originalCiVerified,failedRun,failedJobs};
  }
  const mainCiPassed=Boolean(await verifyGreenMainCI({
    repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN"),
  }));
  return admitV2Release({baseline,mainSha:sha,pr,compare,changes,
    reviews,comments,issueComments,mainCiPassed,recoveryChanges,
    b142Evidence,sourceChainEvidence,maintenanceEvidence});
}
async function readPlan(){
  if(process.env.ULC_RELEASE_V2_PLAN==="1")return automaticV2Plan();
  const p=JSON.parse(await readFile(join(ROOT,PERMANENT_PLAN),"utf8"));
  must(p?.version===1&&typeof p.releaseId==="string",
    "signed reviewed Production-only plan is absent");
  return p;
}
async function sourceAndMainFence(allowGenerated=false){
  const sha=env("GITHUB_SHA"),repo=env("GITHUB_REPOSITORY");
  must(SHA.test(sha)&&git("rev-parse","HEAD")===sha,
    "checkout must equal approved immutable main HEAD");
  const branch=await github("/branches/main");
  must(branch?.commit?.sha===sha,"main drifted since approval");
  const plan=await readPlan();
  if(plan.version===2){
    // All V2 PR/receipt/review/source checks run in automaticV2Plan on
    // EVERY preflight/build/upload/deploy/record invocation.
    must(plan.reviewed.sourceSha===sha&&
      plan.baseline.sourceSha!==sha&&plan.sourceDiffPaths.length>0,
      "V2 exact new main and signed baseline required");
    const actual=git("diff","--name-only",plan.baseline.sourceSha+
      ".."+sha).split("\n").filter(Boolean).sort();
    must(JSON.stringify(actual)===JSON.stringify(plan.sourceDiffPaths),
      "V2 reviewed source drift");
    const dirty=git("status","--porcelain").split("\n").filter(Boolean);
    const expected="?? apps/ulc-linz/"+PROD_CONFIG;
    must(dirty.length===0||(allowGenerated&&dirty.length===1&&
      dirty[0]===expected),
      "V2 source was modified after independent review");
    return;
  }
  git("merge-base","--is-ancestor",plan.baseline.sourceSha,
    plan.reviewed.sourceSha);
  git("merge-base","--is-ancestor",plan.reviewed.sourceSha,sha);
  const sourceDiff=git("diff","--name-only",plan.baseline.sourceSha+
    ".."+plan.reviewed.sourceSha).split("\n").filter(Boolean).sort();
  const programDiff=git("diff","--name-only",plan.reviewed.sourceSha+
    ".."+sha).split("\n").filter(Boolean).sort();
  const currentBlobs=Object.fromEntries(sourceDiff.map(path=>[
    path,git("rev-parse",sha+":"+path)]));
  const reviewedBlobs=Object.fromEntries(sourceDiff.map(path=>[
    path,git("rev-parse",plan.reviewed.sourceSha+":"+path)]));
  assertPermanentPlan(plan,{mainSha:sha,changedSourcePaths:sourceDiff,
    releasePaths:programDiff,actualSourceBlobs:currentBlobs,
    reviewedSourceBlobs:reviewedBlobs});
  const pr=await github("/pulls/"+plan.reviewed.pullRequest);
  must(pr?.merged===true&&
    pr.merge_commit_sha===plan.reviewed.sourceSha&&
    pr.head?.sha===plan.reviewed.reviewHeadSha,
    "reviewed source PR/squash/head does not match signed release plan");
  if(plan.policyUpgrade!==undefined){
    // Exception cannot be self-certified by a manifest field: verify the
    // separate policy-only PR, its exact commit and its actual Git diff.
    const upgrade=plan.policyUpgrade;
    // The independently reviewed first policy PR remains a separate,
    // immutable prerequisite even when a follow-up test-only correction
    // produces the final reviewed policy upgrade SHA.
    const originalPolicyPr=await github("/pulls/909");
    must(originalPolicyPr?.merged===true&&
      originalPolicyPr.merge_commit_sha===
        "141e9a6999ffa626d6681fb1ee5b8d6ba4f9f0f2"&&
      originalPolicyPr.head?.sha===
        "7ef65de7a454d807f69ad70de35e1432a93ead61",
      "original B14.1 security exception PR #909 lacks exact reviewed merge");
    git("merge-base","--is-ancestor",
      "141e9a6999ffa626d6681fb1ee5b8d6ba4f9f0f2",upgrade.sourceSha);
    git("merge-base","--is-ancestor",plan.reviewed.sourceSha,upgrade.sourceSha);
    git("merge-base","--is-ancestor",upgrade.sourceSha,sha);
    const policyDiff=git("diff","--name-only",plan.reviewed.sourceSha+
      ".."+upgrade.sourceSha).split("\n").filter(Boolean).sort();
    must(JSON.stringify(policyDiff)===JSON.stringify(B14_MASTERDATA_POLICY_FILES),
      "B14.1 security policy PR contains unreviewed files");
    const subsequentDiff=git("diff","--name-only",upgrade.sourceSha+
      ".."+sha).split("\n").filter(Boolean).sort();
    must(JSON.stringify(subsequentDiff)===JSON.stringify([PERMANENT_PLAN]),
      "B14.1 policy upgrade must be followed by only the approved release manifest");
    const reviewedPolicyPr=await github("/pulls/"+upgrade.pullRequest);
    must(reviewedPolicyPr?.merged===true&&
      reviewedPolicyPr.merge_commit_sha===upgrade.sourceSha&&
      reviewedPolicyPr.head?.sha===upgrade.reviewHeadSha,
      "B14.1 policy upgrade lacks independently reviewed PR and exact squash commit");
  }
  await verifyGreenMainCI({repo,sha,token:env("GH_TOKEN")});
  const dirty=git("status","--porcelain").split("\n").filter(Boolean);
  const expected="?? apps/ulc-linz/"+PROD_CONFIG;
  must(dirty.length===0||(allowGenerated&&dirty.length===1&&
    dirty[0]===expected),
    "unchecked repository mutation during protected release");
}
async function firstAttemptOnly(){
  // A fresh reviewed main is reusable; a failed/partial release is never
  // automatically repeated on the same main SHA.
  const sha=env("GITHUB_SHA");
  const runs=await github("/actions/workflows/"+PERMANENT_WORKFLOW+
    "/runs?event=workflow_dispatch&head_sha="+sha+"&per_page=100");
  must(Array.isArray(runs?.workflow_runs)&&
    runs.workflow_runs.length===1&&
    runs.workflow_runs[0].id===Number(env("GITHUB_RUN_ID"))&&
    runs.workflow_runs[0].run_attempt===1,
    "duplicate or retried Production dispatch on exact main SHA");
  const receipts=await github("/deployments?environment="+
    encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=100");
  must(Array.isArray(receipts)&&
    !receipts.some(x=>x.sha===sha),
    "signed Production deployment for this main SHA already exists");
}
async function recentBackup(){
  const data=await github("/actions/workflows/ulc-linz-k2-encrypted-backup.yml"+
    "/runs?branch=main&status=completed&per_page=20");
  must(Array.isArray(data?.workflow_runs),"K2 source backup history unavailable");
  for(const run of data.workflow_runs){
    const age=Date.now()-Date.parse(run.created_at);
    if(run?.conclusion!=="success"||!Number.isFinite(age)||
       age<0||age>48*60*60*1000)continue;
    const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
    try{
      const proof=verifyT41EncryptedBackupJobs({run,jobs});
      if(proof.encryptedR2BackupVerified===true)return run.id;
    }catch{ /* Not every successful job proves a real Production R2 upload. */ }
  }
  stop("no fresh K2 encrypted EU-R2 Production-origin backup in 48h");
}
async function worker(name){
  return cf("/workers/workers/"+name);
}
async function version(name){
  return trafficVersion(await cf("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,id){
  return normalizeK04LiveWorkerBindings(
    await cf("/workers/scripts/"+name+"/versions/"+id));
}
async function canary(url){
  const response=await fetch(url+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(response.status===200,"canonical-build canary unavailable");
  return response.json().catch(()=>null);
}
async function protectedHttp(url,{expectNew=false}={}){
  const ask=async path=>fetch(url+path,{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must((await ask("/api/health")).status===200,"live /api/health not 200");
  for(const path of ["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    "/api/modules/kindertraining/calendar",
    "/api/modules/kids/session"]){
    const response=await ask(path);
    must(response.status===401||response.status===403,
      "unauthenticated protected API regression "+path+" HTTP "+response.status);
  }
  const appJs=await ask("/app.js");
  must(appJs.status===200,"Production app.js missing");
  const js=await appJs.text();
  must(js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    js.includes("P05_SESSION_LAZY_BOOT"),
    "canonical Production browser source missing accepted functionality");
  // A globally propagated Worker can serve the previously accepted HTML/JS
  // briefly after the deployment API shows 100%. Never accept it as PASS,
  // but do not cause an unnecessary permanent one-shot failure either.
  return !expectNew||(js.includes("interaction.kids-day-visible")&&
    js.includes("youthSharedStatisticsDefaultRange")&&
    !js.includes("function resetKindertrainingSelection("));
}
async function dbReadOnly(){
  const app=env("ULC_LINZ_PRODUCTION_DATABASE_URL");
  must(verifyT41ExactProductionUrls({
    applicationUrl:app,
    migrationUrl:env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
  }).exactProductionOriginVerified===true,"Production Neon origin/role URLs differ");
  const db=createPostgresDatabase(app);
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe([
        "SELECT current_database() AS database, current_user AS role,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS tables,",
        "to_regclass('public.ulc_linz_exercise_option') IS NOT NULL AS options,",
        "to_regclass('public.ulc_linz_registration_calendar_rule') IS NOT NULL AS rules,",
        "to_regclass('public.ulc_linz_registration_calendar_exception') IS NOT NULL AS exceptions,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS opt_insert,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS opt_delete",
      ].join(" "));
      const x=rows?.[0];
      must(rows.length===1&&x.database==="neondb"&&
        x.role==="ulc_linz_application"&&x.tables===70&&
        x.options===true&&x.rules===true&&x.exceptions===true&&
        x.opt_insert===true&&x.opt_delete===true,
        "Production DB70/role/calendar/option ACL drift");
      const days=await tx.unsafe([
        "SELECT EXISTS (SELECT 1 FROM public.ulc_linz_registration_calendar_rule r",
        "JOIN public.appbasis_training_group g ON g.id=r.group_id",
        "AND g.organization_id=r.organization_id",
        "WHERE r.organization_id='ulc-linz'",
        "AND g.name='Kindertraining' AND g.is_active=TRUE",
        "AND r.weekdays_mask=2) AS tuesday",
      ].join(" "));
      must(days.length===1&&days[0].tuesday===true,
        "Production Kindertraining Tuesday schedule not authorized");
      return {tableCount:70,role:"ulc_linz_application",tuesday:true};
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function assertSignedPreviousProductionVersion(plan,liveVersion){
  const b=plan.baseline;
  must(liveVersion===b.productionVersion,
    "live Production does not match last approved signed version");
  const [receipt,statuses,run,jobs]=await Promise.all([
    github("/deployments/"+b.deploymentReceiptId),
    github("/deployments/"+b.deploymentReceiptId+"/statuses?per_page=100"),
    github("/actions/runs/"+b.runId),
    github("/actions/runs/"+b.runId+"/jobs?per_page=100&page=1"),
  ]);
  assertPreviousProductionReceipt({plan,receipt,statuses,run,jobs});
}
async function liveSnapshot(){
  const plan=await readPlan();
  const [stageWorker,productionWorker,stageVersion,productionVersion,
    prodCanary]=await Promise.all([
    worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    canary(K04_PRODUCTION_URL),
  ]);
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  assertPermanentLiveBaseline({plan,stageWorker,productionWorker,
    stageVersion,productionVersion,stageBindings,productionBindings,prodCanary});
  await assertSignedPreviousProductionVersion(plan,productionVersion);
  const ids=[
    stageBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    stageBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
    productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  must(ids.every(x=>typeof x==="string"&&x.length>0)&&
    new Set(ids).size===4,
    "four distinct live Hyperdrive IDs required");
  const [a,b,c,d]=await Promise.all(ids.map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  const stageOrigins=[a,b],productionOrigins=[c,d];
  assertPermanentStageOriginIsolation({stageBindings,productionBindings,
    stageOrigins,productionOrigins});
  return {stageVersion,productionVersion,stageBindings,productionBindings,
    stageOrigins,productionOrigins,prodCanary};
}
async function readState(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.releaseSha===env("GITHUB_SHA")&&
    ["preflight","built","uploaded","deployed"].includes(s?.phase),
    "missing or stale K05 release state");
  return s;
}
async function save(s){await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});}
/** Retain ONLY whitelisted operational metadata in Actions logs/artifact.
 * Never persist Worker bindings, access tokens, DB URLs, auth secrets, PII
 * or complete serialized private state. This survives partial upload/deploy
 * failure because the workflow uploads it BEFORE private cleanup. */
async function journal(s,phase){
  const scrubbed=createPermanentRecoveryJournal({
    phase,runId:Number(env("GITHUB_RUN_ID")),sourceSha:env("GITHUB_SHA"),
    previousVersion:s.productionVersion,stageVersion:s.stageVersion,
    newVersion:s.newVersion||null,bundleDigest:s.bundleDigest||null,
    backupRunId:s.backupRunId||null,receiptId:s.receiptId||null,
    observedAt:new Date().toISOString(),
  });
  await writeFile(JOURNAL,JSON.stringify(scrubbed)+"\n",{mode:0o600});
  console.log("PERMANENT_PRODUCTION_RECOVERY_JOURNAL "+JSON.stringify(scrubbed));
}
async function assertOriginsStillBound(s) {
  const identities=[
    s.stageBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.stageBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  must(identities.every(x=>typeof x==="string"&&x.length>0)&&
    new Set(identities).size===4,
    "one of four verified Hyperdrive identities changed");
  const actual=await Promise.all(identities.map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  // Re-validate exact T54 Preview DB/roles/origins on every pre-upload
  // and pre-traffic fence, even if the earlier snapshot is unchanged.
  assertPermanentStageOriginIsolation({
    stageBindings:s.stageBindings,productionBindings:s.productionBindings,
    stageOrigins:actual.slice(0,2),productionOrigins:actual.slice(2),
  });
  must(JSON.stringify(actual.slice(0,2))===
      JSON.stringify(s.stageOrigins)&&
    JSON.stringify(actual.slice(2))===
      JSON.stringify(s.productionOrigins),
    "live Stage/Production application or audit origin changed");
  return true;
}
async function liveFence(s){
  await sourceAndMainFence(s.phase==="built"||
    s.phase==="uploaded"||s.phase==="deployed");
  await firstAttemptOnly();
  const actual=await liveSnapshot();
  assertPermanentImmutableLive({before:s,after:actual});
  await assertOriginsStillBound(s);
  return actual;
}
async function preflight(){
  guard();await sourceAndMainFence();await firstAttemptOnly();
  authSecret();
  const backupRunId=await recentBackup();
  const live=await liveSnapshot();
  await Promise.all([dbReadOnly(),protectedHttp(K04_PRODUCTION_URL)]);
  const ids=[
    live.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    live.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  const [appConfig,auditConfig]=await Promise.all(ids.map(id=>
    cf("/hyperdrive/configs/"+id)));
  assertT54ProductionHyperdriveReadback({
    applicationResponse:appConfig,securityLogResponse:auditConfig,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:ids[0],securityLogId:ids[1],
  });
  const copiedStage=live.stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x);
  const configs=renderK04CanonicalWorkerConfigs({
    buildSha:env("GITHUB_SHA"),stageBindings:copiedStage,
    productionBindings:live.productionBindings,
  });
  const checked=renderK04StageCalendarRestoreConfig({
    configs,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
  await mkdir(DIR,{recursive:true,mode:0o700});
  const plan=await readPlan();
  const preflightState={...live,releaseSha:env("GITHUB_SHA"),
    baselineSha:plan.baseline.sourceSha,
    reviewedSourceSha:plan.reviewed.sourceSha,releaseId:plan.releaseId,
    backupRunId,stageConfig:checked.stage,
    productionConfig:checked.production,phase:"preflight"};
  await writeFile(STATE,JSON.stringify(preflightState)+"\n",
    {flag:"wx",mode:0o600});
  await journal(preflightState,"preflight");
  console.log("PERMANENT Production-only: source/CI, canonical PROD K04 baseline, "+
    "Stage isolation, fresh K2 backup, Neon70/G04, Hyperdrives, auth, "+
    "live ingress/protected browser preflight READ-ONLY PASS; 0 writes");
}
async function digest(dir){
  const entries=await readdir(dir,{recursive:true,withFileTypes:true});
  const files=[];
  for(const x of entries){
    if(!x.isFile()||!/\.(?:m?js)$/.test(x.name))continue;
    const pathname=join(x.parentPath||x.path,x.name);
    const bytes=await readFile(pathname);
    files.push({path:relative(dir,pathname),
      hash:createHash("sha256").update(bytes).digest("hex")});
  }
  files.sort((a,b)=>a.path.localeCompare(b.path,"en"));
  must(files.length>0&&new Set(files.map(x=>x.path)).size===files.length,
    "compiled JS bundle incomplete or ambiguous");
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}
async function build(){
  guard();const s=await readState();
  must(s.phase==="preflight","cannot build without exact preflight");
  await liveFence(s);
  // Only runtime source and tests from the current reviewed main are built.
  // Typecheck/Vitest run without inherited Cloudflare, Neon, DB or GitHub
  // credentials even inside the separately approved protected Actions job.
  const offlineSecrets=Object.fromEntries([
    "GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY",
  ].map(name=>[name,""]));
  run("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],
    {extras:offlineSecrets});
  run("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest",
    "run","test/b11-unused-daily-attendance.test.ts",
    "test/b09-youth-shared-pure.test.ts",
    "test/b10-training-plan-boundaries.test.ts",
    "test/kids-training-calendar-navigation.test.ts",
    "test/p01-performance-measurement.test.ts"],{extras:offlineSecrets});
  const stageFile=join(APP,STAGE_CONFIG),prodFile=join(APP,PROD_CONFIG);
  const clean={...process.env};
  for(const key of ["GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY"])
    delete clean[key];
  try{
    await writeFile(stageFile,JSON.stringify(s.stageConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    await writeFile(prodFile,JSON.stringify(s.productionConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    const hashes=[];
    for(const [kind,file] of [["stage",stageFile],["production",prodFile]]){
      const out=join(DIR,"bundle-"+kind);
      await mkdir(out,{recursive:true});
      const p=spawnSync("pnpm",["exec","wrangler","deploy",
        "--cwd","../ulc-linz","--config",file.split("/").at(-1),
        "--dry-run","--outdir",out,
        "--experimental-provision=false","--experimental-auto-create=false"],{
          cwd:REFERENCE,encoding:"utf8",env:clean,
          timeout:180000,maxBuffer:16*1024*1024,
        });
      must(!p.error&&p.status===0&&
        /dry.run|dry run/i.test(String(p.stdout)+"\n"+String(p.stderr)),
        kind+" canonical Wrangler OFFLINE dry-run failed");
      hashes.push(await digest(out));
    }
    assertPermanentCanonicalCandidate({mainSha:env("GITHUB_SHA"),
      stage:s.stageConfig,production:s.productionConfig,
      stageDigest:hashes[0],productionDigest:hashes[1]});
    await save({...s,bundleDigest:hashes[0],phase:"built"});
    await journal({...s,bundleDigest:hashes[0]},"built");
    console.log("PERMANENT Production-only canonical dual JS byte parity PASS, "+
      "no Stage deploy, no provider write");
  }finally{
    await rm(stageFile,{force:true});
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(prodFile,{force:true});
  }
}
async function upload(){
  guard();const s=await readState();
  must(s.phase==="built"&&HEX64.test(s.bundleDigest||""),
    "source not compiled and accepted");
  await liveFence(s);
  const file=join(APP,PROD_CONFIG);
  must(JSON.stringify(JSON.parse(await readFile(file,"utf8")))===
    JSON.stringify(s.productionConfig),"Production config changed since build");
  const secretFile=join(DIR,"auth.json"),output=join(DIR,"upload.jsonl");
  await writeFile(secretFile,JSON.stringify({
    BETTER_AUTH_SECRET:authSecret()})+"\n",{flag:"wx",mode:0o600});
  await journal(s,"upload-started");
  try{
    run("pnpm",["exec","wrangler","versions","upload",
      "--cwd","../ulc-linz","--config",PROD_CONFIG,
      "--name",K04_PRODUCTION_WORKER,"--secrets-file",secretFile,
      "--strict","--tag","ulc-linz-permanent-production-only",
      "--message","Permanent Production-only reviewed "+env("GITHUB_SHA"),
      "--experimental-provision=false","--experimental-auto-create=false"],{
        cwd:REFERENCE,
        extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN"),
          WRANGLER_OUTPUT_FILE_PATH:output},
      });
    await journal(s,"upload-command-returned");
    const newVersion=parseUpload(await readFile(output,"utf8"));
    await journal({...s,newVersion},"upload-version-observed");
    must(UUID.test(newVersion)&&newVersion!==s.productionVersion,
      "new uploaded Production Worker version invalid");
    const current=await liveSnapshot();
    assertPermanentImmutableLive({before:s,after:current});
    const newBindings=await bindings(K04_PRODUCTION_WORKER,newVersion);
    assertPermanentNewBindings({before:s.productionBindings,
      after:newBindings,buildSha:env("GITHUB_SHA")});
    await writeFile(join(DIR,"new-version"),newVersion,
      {flag:"wx",mode:0o600});
    await save({...s,newVersion,phase:"uploaded"});
    await journal({...s,newVersion},"uploaded");
    console.log("Permanent Production new Worker version UPLOADED only, "+
      "live traffic/Stage/ingress unchanged, auth/bindings PASS");
  }finally{await rm(secretFile,{force:true});}
}
async function deploy(){
  guard();const s=await readState();
  must(s.phase==="uploaded"&&UUID.test(s.newVersion||"")&&
    HEX64.test(s.bundleDigest||""),"new reviewed Worker version absent");
  await liveFence(s);
  const newBindings=await bindings(K04_PRODUCTION_WORKER,s.newVersion);
  assertPermanentNewBindings({before:s.productionBindings,
    after:newBindings,buildSha:env("GITHUB_SHA")});
  await journal(s,"traffic-switch-started");
  run("pnpm",["exec","wrangler","versions","deploy",
    s.newVersion+"@100%","--name",K04_PRODUCTION_WORKER,
    "--message","Permanent Production-only "+env("GITHUB_SHA"),
    "--experimental-provision=false","--experimental-auto-create=false","-y"],{
      cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN")},
    });
  await journal(s,"traffic-command-returned");
  let stablePasses=0;
  // A 100%-version readback can precede edge/browser-code propagation.
  // Require TWO consecutive fully verified read-only snapshots, while a
  // transient, KNOWN old K04 canary/JS is never mistaken for K05 success.
  for(let n=0;n<16;n++){
    const prod=await version(K04_PRODUCTION_WORKER);
    must(prod===s.newVersion||prod===s.productionVersion,
      "unexpected Production traffic version during rollout");
    if(prod===s.newVersion){
      const [stageVersion,stageBindings,prodBindings,
        stageWorker,prodWorker]=await Promise.all([
        version(K04_STAGE_WORKER),bindings(K04_STAGE_WORKER,s.stageVersion),
        bindings(K04_PRODUCTION_WORKER,s.newVersion),
        worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
      ]);
      must(stageWorker?.result?.name===K04_STAGE_WORKER&&
        stageWorker.result.subdomain?.enabled===true&&
        stageWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(stageWorker.result.references?.domains)&&
        stageWorker.result.references.domains.length===0&&
        prodWorker?.result?.name===K04_PRODUCTION_WORKER&&
        prodWorker.result.subdomain?.enabled===true&&
        prodWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(prodWorker.result.references?.domains)&&
        prodWorker.result.references.domains.length===0,
        "production workers.dev route unexpectedly disabled");
      const snapshot={stageVersion,productionVersion:prod,
        stageBindings,productionBindings:prodBindings};
      const verifiedCanary=await canary(K04_PRODUCTION_URL);
      const visibility=classifyPermanentCanary({
        canary:verifiedCanary,targetSha:env("GITHUB_SHA"),
        oldSha:s.baselineSha});
      if(visibility==="new"){
        assertPermanentAfterDeploy({before:s,after:snapshot,
          version:s.newVersion,mainSha:env("GITHUB_SHA"),
          canary:verifiedCanary});
        await assertOriginsStillBound(s);
        const browserVisible=await protectedHttp(K04_PRODUCTION_URL,{expectNew:true});
        stablePasses=browserVisible?stablePasses+1:0;
        if(stablePasses>=2)break;
      }else stablePasses=0;
    }else stablePasses=0;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(stablePasses===2,
    "two stable Production LIVE source/auth/route checks not proven; DO NOT rerun");
  await save({...s,phase:"deployed"});
  await journal(s,"live-verified");
  console.log("PERMANENT PROD technical LIVE PASS: canonical canary, P05/Kids JS, "+
    "protected APIs, route ON, source and binding freeze, Stage unchanged; "+
    "operator functional acceptance remains outstanding");
}
async function record(){
  guard();const s=await readState();
  must(s.phase==="deployed"&&UUID.test(s.newVersion||""),
    "unverified Permanent production cannot be signed");
  await sourceAndMainFence(true);await firstAttemptOnly();
  const [stage,prod,prodBindings,stageBindings,prodCanary]=await Promise.all([
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    bindings(K04_PRODUCTION_WORKER,s.newVersion),
    bindings(K04_STAGE_WORKER,s.stageVersion),
    canary(K04_PRODUCTION_URL),
  ]);
  assertPermanentAfterDeploy({before:s,after:{
    stageVersion:stage,productionVersion:prod,productionBindings:prodBindings,
    stageBindings},version:s.newVersion,
    mainSha:env("GITHUB_SHA"),canary:prodCanary});
  await assertOriginsStillBound(s);
  const body={
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:PERMANENT_EVIDENCE,
    description:"ULC permanent Production-only verified Worker release",
    transient_environment:false,production_environment:true,
    payload:{
      kind:"ulc-permanent-production-worker-live",
      mainSha:env("GITHUB_SHA"),runId:Number(env("GITHUB_RUN_ID")),
      priorProductionVersion:s.productionVersion,
      productionVersion:s.newVersion,stageVersion:s.stageVersion,
      stageUnchanged:true,sourceReviewedSha:s.reviewedSourceSha,
      sourceMode:"canonical-protected-one-worker",
      bundleDigest:s.bundleDigest,existingBackupRunId:s.backupRunId,
      databaseWrites:0,roleChanges:0,secretChanges:0,
      prodIngressWorkersDev:true,stageTrafficChanges:0,
      pending:"Production user functional acceptance; Stage mirror separate GO",
    },
  };
  const receipt=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(receipt?.id)&&receipt.id>0&&
    receipt.sha===env("GITHUB_SHA")&&
    receipt.environment===PERMANENT_EVIDENCE,
    "Permanent production receipt mutation failed");
  await github("/deployments/"+receipt.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:"Permanent Production-only technical LIVE PASS; awaiting Fachabnahme",
      environment_url:K04_PRODUCTION_URL},
  });
  await journal({...s,receiptId:receipt.id},"receipt-signed");
  console.log("PERMANENT PRODUKTION WORKER VERIFIED "+JSON.stringify({
    newProductionVersion:s.newVersion,
    priorProductionVersion:s.productionVersion,
    stageUnchanged:true,bundleDigest:s.bundleDigest,
    receiptId:receipt.id,backupRunId:s.backupRunId,
    databaseWrites:0,pending:"User Production Functional Acceptance",
  }));
}
async function cleanup(){
  for(const name of [STAGE_CONFIG,PROD_CONFIG])
    await rm(join(APP,name),{force:true});
  await rm(join(DIR,"auth.json"),{force:true});
  await rm(DIR,{recursive:true,force:true});
}
const modes=Object.freeze({preflight,build,upload,deploy,record,cleanup});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];must(Object.hasOwn(modes,name),"unknown mode");
  if(name!=="cleanup")guard();
  await modes[name]();
}
