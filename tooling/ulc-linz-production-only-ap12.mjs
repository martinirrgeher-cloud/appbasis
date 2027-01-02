/** AP12: immutable history after the reconciled AP5.1 Worker.
 * No general exemption for policy changes, AGENTS.md, SQL or protected UI.
 * Each manifest binds the parent, reviewed head and complete path/status/risk
 * inventory. The separately verified Git tree binds the contents and modes.
 */
import {createHash} from "node:crypto";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {AP51_LIVE,RECONCILE_PATHS} from "./ulc-linz-production-only-reconcile.mjs";

const must=(ok,why)=>{if(!ok)throw Error("AP12 admission STOP: "+why);};
const repo="martinirrgeher-cloud/appbasis";
const sha=/^[a-f0-9]{40}$/;
export const AP12_HISTORY=Object.freeze([
  {number:1011,risk:"CRITICAL",policy:true,
    merge:"6b778225fac98965d0186da29846462e1bf488b2",head:"78dd1e93606257c5c83939d7315d75af4c234d57",
    tree:"cbee91a90a19f613df593745d9dccb410e0cdb94",
    manifest:"8f24e421031b246883b384ed2cae90e0fc27387fc5badc6982a728aebfa53b73"},
  {number:1005,risk:"CRITICAL",policy:false,
    merge:"e3337f0d4f66d018f062224532d91df04d998934",head:"26e5c61ecd435761bae3e8f123f1a77ae9202f1d",
    tree:"101245284433e6d7e84fc6a2b302ed41373e6227",
    manifest:"fbc035a274b6a28ddc0aec04283cd62730b4c19cd6edc4ef5f184b78bdaa015f"},
  {number:1013,risk:"CRITICAL",policy:true,
    merge:"eace9b2ffdff474408278490a6cb7190643105e2",head:"f2ebc9fcf42855d2736cb66b60a3ab11c11e9e91",
    tree:"332c4a04988010acb45e90e385af1062ed90f13d",
    manifest:"fc166340a7a2171abb00c085f1e920dac1aafbde8e79d2abf85defaf32ee6b62"},
  {number:1014,risk:"CRITICAL",policy:true,
    merge:"d74d88bc5e2ca49b585aa7390097969ec180d0ae",head:"252096882eef4eb63c090fe7f94a0294b1edc2f2",
    tree:"e4e17f17a0d29e4fd019e01f05ff476e8c93aee0",
    manifest:"f44f51925b0c75f3190788f627ce16b85f241ddbdc0c421a7fe5b7604106ec69"},
  {number:1015,risk:"CRITICAL",policy:true,
    merge:"06999fe58960c96794358938d2a0ec3f955970a9",head:"1b60ca86eb3d17516ad8947aa7d1f0472f4b966c",
    tree:"87a77a907b193fa573efdb67bd27a86509530b4d",
    manifest:"3a9a6492ba22823bf87150d44e32eb8e43c7eae5bd0f5ac8d3395d97a3552088"},
  {number:1016,risk:"CRITICAL",policy:true,
    merge:"4c43e7a6f22d98c6dcf7b222778f074d4b52df5d",head:"c784c4a00ad18b47b54ccea180f2769bf9038dc7",
    tree:"f625b03bd2685641a8334cce1779c64564a56f20",
    manifest:"484d4ccb432634dcaa20631107b7f2107d1c90012bccfcf85cfbaa4364ceebfc"},
  {number:1017,risk:"NONE",policy:false,
    merge:"3ac1c37079ee3faaa254c2591d38a4c62b8de07d",head:"51ba087afdfa7b300de98b2554685f41af6f39ea",
    tree:"3b8a2ba3d20b57b02daea7601e63a02084170513",
    manifest:"d95ac60d776256657bfbca5631d7f4168cf5a211ded977730125212a18de46e4"},
  {number:1018,risk:"NONE",policy:false,
    merge:"77a685ebcb05cc4cd85c5064faba67ce1195118c",head:"81f0c9ae17c17e6677d8835b9dc4ce6a564d4256",
    tree:"1f6bc77cfc1a821b2868f63d28c5d7d69d6f44f5",
    manifest:"0a936c77518375efa9e2a708f54612372b32a0a740fe9ba3b79a1684a774c744"},
  {number:1019,risk:"STANDARD",policy:false,
    merge:"b6b2376f64fa242f61df179e6f35310fbfca8682",head:"4f952ea101da008a5dae303eda80965163e2de9c",
    tree:"1bfebf98b986980915897cdb7ad977549097e2c9",
    manifest:"d1865d4843b1983f03d60717ff399df421d07f1b7924505342299532189b51e3"},
].map(Object.freeze));
export const AP12_MODE="reviewed-ap12-recovery";
const anchor=AP12_HISTORY[0],app=AP12_HISTORY.at(-1);
const recoveryPaths=new Map([
  ["tooling/ULC-LINZ-RELEASE.md","M"],
  ["tooling/ulc-linz-production-only-ap12.mjs","A"],
  ["tooling/ulc-linz-production-only-ap12.test.mjs","A"],
  ["tooling/ulc-linz-production-only-release.mjs","M"],
  ["tooling/ulc-linz-release-v2-admission.mjs","M"],
  ["tooling/ulc-linz-release-v2-admission.test.mjs","M"],
]);

// Preserve the historical trigger contract; an expanded filter must not
// retroactively require a CI run that could not have been triggered.
export const LEGACY_SOURCE_POLICY_PATHS=Object.freeze([
  "tooling/ulc-linz-production-only-*.mjs",
  "tooling/ulc-linz-release-v2-admission*.mjs",
  ".github/workflows/ulc-linz-production-only-*.yml",
  "docs/ulc-linz/B12-PERMANENT-PRODUCTION-ONLY-RELEASE.md",
  "releases/ulc-linz/production-only/current.json",
  "tooling/fixtures/ulc-linz-production-only-first-release.json"
]);
const PRE_N46_SOURCE_POLICY_PATHS=Object.freeze([
  ...LEGACY_SOURCE_POLICY_PATHS.slice(0,2),
  "apps/ulc-linz/worker/ap15-schema-readiness.ts",
  "apps/ulc-linz/worker/registration-calendar-activation.ts",
  "apps/ulc-linz/worker/role-profile-schema-readiness.ts",
  "apps/ulc-linz/worker/videolab-schema-readiness.ts",
  "packages/database/src/node-runtime.mjs",
  "tooling/appbasis-release-v2-risk.mjs",
  "tooling/ulc-linz-ap15-restore-shape.mjs",
  "tooling/ulc-linz-f11-reviewed-cumulative-bridge.mjs",
  "tooling/ulc-linz-k04-canonical-release-adapter.mjs",
  "tooling/ulc-linz-m5-provider-receipt-validation.mjs",
  "tooling/ulc-linz-k2-restore-proof.mjs",
  ".github/workflows/ulc-linz-k2-offline-restore.yml",
  "apps/ulc-linz/privacy/m5-provider-compliance-inventory.json",
  "tooling/ulc-linz-release-provenance.mjs",
  "tooling/ulc-linz-t41-production-evidence.mjs",
  "tooling/ulc-linz-t45-worker-only-release.mjs",
  "tooling/ulc-linz-t54-production-readiness.mjs",
  "tooling/ulc-linz-v2-reviewed-retirement-bridge.mjs",
  "tooling/ulc-linz-v27-release-readiness.mjs",
  "tooling/ulc-linz-v27-retention-hyperdrive.mjs",
  "tooling/ulc-linz-v28-*.mjs",
  "apps/ulc-linz/worker/v28-*.ts",
  "apps/ulc-linz/worker/athlete-v28-*.ts",
  "apps/ulc-linz/worker/athlete-module-delegation*.ts",
  "apps/ulc-linz/test/athlete-v28-*.test.ts",
  "apps/ulc-linz/tsconfig.json",
  "apps/ulc-linz/tsconfig.postgres-test.json",
  ...LEGACY_SOURCE_POLICY_PATHS.slice(2),
]);
export const SOURCE_POLICY_PATHS=Object.freeze([...PRE_N46_SOURCE_POLICY_PATHS,"tooling/ulc-linz-release-*.mjs"]);
// Last Main before the N4.6 protected workflow dependency expansion.
export const SOURCE_POLICY_N46_MAIN="87ffde0c8cc17b96eef008aa1bca57229e01b2e1";
// Last Main before the B42-P1 expansion. Only its proven ancestors use
// the legacy classifier; all later (or unrelated) commits stay strict.
export const SOURCE_POLICY_LEGACY_MAIN="e2d680bd3327f1f666cd94b47dd2965975934038";
const policyMatcher=patterns=>{
  must(patterns.every(pattern=>/^[A-Za-z0-9._/*-]+$/.test(pattern)&&!pattern.includes("**")),
    "unsupported source-policy pattern");
  const regexes=patterns.map(pattern=>new RegExp("^"+pattern.split("*").map(
    part=>part.replaceAll(".","\\.")).join("[^/]*")+"$"));
  return files=>files.some(({path})=>regexes.some(regex=>regex.test(path)));
};
export const requiresLegacySourcePolicy=policyMatcher(LEGACY_SOURCE_POLICY_PATHS);
export const requiresSourcePolicy=policyMatcher(SOURCE_POLICY_PATHS);
const requiresPreN46SourcePolicy=policyMatcher(PRE_N46_SOURCE_POLICY_PATHS);
export function requiresSourcePolicyAt(files,commitSha,mergeBase){
  must(sha.test(commitSha)&&typeof mergeBase==="function","invalid source-policy history reference");
  return mergeBase(commitSha,SOURCE_POLICY_LEGACY_MAIN)===commitSha
    ?requiresLegacySourcePolicy(files):mergeBase(commitSha,SOURCE_POLICY_N46_MAIN)===commitSha?requiresPreN46SourcePolicy(files):requiresSourcePolicy(files);
}

export function isAp12Recovery({baseline,compare,mainSha}){
  return baseline?.sourceSha===anchor.merge&&baseline.productionVersion===AP51_LIVE.productionVersion&&
    baseline.deploymentReceiptId===8644775682&&baseline.runId===50150942525&&
    baseline.environment==="ulc-linz-production-only-evidence"&&
    compare?.status==="ahead"&&compare.base_commit?.sha===anchor.merge&&
    compare.merge_base_commit?.sha===anchor.merge&&compare.behind_by===0&&
    compare.total_commits===AP12_HISTORY.length&&compare.ahead_by===compare.total_commits&&
    Array.isArray(compare.commits)&&compare.commits.length===compare.total_commits&&
    AP12_HISTORY.every((pin,i)=>{
      const commit=compare.commits[i],next=AP12_HISTORY[i+1];
      return commit?.parents?.length===1&&commit.parents[0].sha===pin.merge&&
        (!next||(commit.sha===next.merge&&commit.commit?.tree?.sha===next.tree));
    })&&
    sha.test(mainSha)&&compare.commits.at(-1)?.sha===mainSha&&
    !AP12_HISTORY.some(pin=>pin.merge===mainSha)&&mainSha!==AP51_LIVE.sourceSha;
}

function matches(pr,pin){
  return pr?.number===pin.number&&pr.head?.sha===pin.head&&pr.merge_commit_sha===pin.merge;
}
export function ap12Docs(pr,changes){
  const paths=pr?.number===1017?["AGENTS.md","docs/ULC-LINZ-PLUS-DELIVERY.md"]:["CURRENT-GATE.md"];
  return AP12_HISTORY.some(pin=>pin.risk==="NONE"&&matches(pr,pin))&&
    Array.isArray(changes)&&changes.length===paths.length&&
    paths.every(path=>changes.some(x=>x.path===path&&x.status==="M"));
}

// #1017 was Markdown-only. Codex failed on a superseded head due to quota.
// Preserve this as a failed historic attempt, never as a successful review.
// Require the exact bot messages, no reviews/inline objections and no later report.
export function isAp12QuotaOnly({pr,changes,reviews,comments,issueComments}){
  if(pr?.number!==1017||!ap12Docs(pr,changes)||!Array.isArray(reviews)||reviews.length||
     !Array.isArray(comments)||comments.length||!Array.isArray(issueComments)||issueComments.length>=100)return false;
  const bot=issueComments.filter(x=>x.user?.login==="chatgpt-codex-connector[bot]");
  const message=(x,id,digest)=>x?.id===id&&typeof x.body==="string"&&
    createHash("sha256").update(x.body).digest("hex")===digest;
  return bot.length===2&&
    message(bot[0],7849961060,"030106d901997694196633ffc49eba839987ef6837c19cd9512deb89365af51e")&&
    message(bot[1],7849961954,"619c9f9f66a93f7e7ea60049aa147d2cf183fb706a71e11a710216ed2ba19d92");
}

function identity(pr,previousSha,mergedSha){
  return pr?.merged===true&&typeof pr.merged_at==="string"&&Number.isFinite(Date.parse(pr.merged_at))&&pr.merge_commit_sha===mergedSha&&
    pr.base?.ref==="main"&&pr.base.sha===previousSha&&pr.base.repo?.full_name===repo&&
    pr.user?.login==="martinirrgeher-cloud"&&pr.head?.repo?.full_name===repo&&
    pr.head.repo.owner?.login==="martinirrgeher-cloud"&&sha.test(pr.head.sha);
}
export function verifyAp12Segment(pin,{pr,previousSha,changes,tree,verifiedSourceTree,
  verifiedPRGates,verifiedMainCI,verifiedReview,quotaOnly,policyRequired}){
  const index=AP12_HISTORY.indexOf(pin);
  must(index>=0&&previousSha===(index===0?AP51_LIVE.sourceSha:AP12_HISTORY[index-1].merge)&&
    matches(pr,pin)&&identity(pr,previousSha,pin.merge)&&tree===pin.tree&&
    verifiedSourceTree===true&&verifiedPRGates===true&&verifiedMainCI===true,
    "historical identity, ancestry, tree or gates differ for #"+pin?.number);
  must(verifiedReview===true||(quotaOnly===true&&verifiedReview===false&&pr.number===1017&&ap12Docs(pr,changes)),
    "missing independent review for #"+pin.number);
  const manifest=classifyReleaseChanges(changes,{baseSha:previousSha,headSha:pr.head.sha});
  must(policyRequired===pin.policy&&requiresLegacySourcePolicy(changes)===pin.policy&&
    manifest.risk===pin.risk&&manifest.manifestSha256===pin.manifest,
    "policy applicability or risk inventory differs for #"+pin.number);
}

export function verifyAp12Recovery({baseline,mainSha,compare,pr,changes,maintenanceEvidence,confirmation}){
  const {segments,finalChanges,verifiedFinalSourceTree,finalPolicyRequired,liveSourceSha}=maintenanceEvidence;
  must(isAp12Recovery({baseline,compare,mainSha})&&liveSourceSha===AP51_LIVE.sourceSha&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&
    Array.isArray(segments)&&segments.length===AP12_HISTORY.length-1,
    "wrong signed baseline, bounded chain or SHA-bound GO");
  const inventory=new Map();
  function add(files){
    for(const {path,status} of files){
      must(status==="M"||(status==="A"&&!inventory.has(path)),"deletion or repeated addition");
      if(!inventory.has(path))inventory.set(path,status);
    }
  }
  for(const [i,pin] of AP12_HISTORY.slice(1).entries()){
    verifyAp12Segment(pin,segments[i]);
    add(segments[i].changes);
  }
  must(identity(pr,app.merge,mainSha)&&pr.number>app.number&&pr.head.ref==="codex/ap12-release-recovery"&&
    verifiedFinalSourceTree===true&&maintenanceEvidence.verifiedFinalPRGates===true&&
    finalPolicyRequired===true&&sha.test(maintenanceEvidence.finalTree)&&
    compare.commits.at(-1).commit?.tree?.sha===maintenanceEvidence.finalTree&&Array.isArray(finalChanges)&&
    finalChanges.length===recoveryPaths.size&&finalChanges.every(x=>recoveryPaths.has(x.path)&&recoveryPaths.get(x.path)===x.status)&&
    requiresSourcePolicy(finalChanges)&&
    classifyReleaseChanges(finalChanges,{baseSha:app.merge,headSha:pr.head.sha}).risk==="CRITICAL",
    "expected only the reviewed recovery tooling after the exact AP12 app");
  add(finalChanges);
  function checkInventory(files){
    must(Array.isArray(files)&&files.length===inventory.size&&
      new Set(files.map(x=>x.path)).size===inventory.size&&
      files.every(x=>inventory.has(x.path)&&inventory.get(x.path)===x.status),
      "cumulative inventory differs from reviewed segments");
  }
  checkInventory(changes);
  // Reinsert the earlier tooling-only squash. The live diff must also
  // include the reconciliation workflow and retain its original A status.
  for(const {path,status} of RECONCILE_PATHS){
    must(inventory.get(path)!=="A","reconciliation path added twice");
    inventory.set(path,status);
  }
  checkInventory(maintenanceEvidence.liveChanges);
  return Object.freeze({sourceMode:AP12_MODE});
}
