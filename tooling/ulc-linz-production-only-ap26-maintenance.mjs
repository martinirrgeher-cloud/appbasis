/** Exact, read-only AP26 maintenance checkpoint. Never a live release receipt.
 * This one historical bridge is anchored to the observed existing Production
 * source. A later real app update still requires all ordinary V28 gates.
 */
import {createHash} from "node:crypto";
export const AP26_BASE="ed9db6e808c73bbb153ef0081e2ed8bf0757a25d";
export const AP26_HEAD="b80f8f6e4fae069f0ed49e83625284ad250383ea";
export const AP26_HISTORY=Object.freeze([
  [
    1083,
    "ed9db6e808c73bbb153ef0081e2ed8bf0757a25d",
    "999059900ff42ca6e8d73c319f8291860cf805a2",
    "1a0f0c1df629530bade53b91b67eaa1c2c687bfc"
  ],
  [
    1084,
    "1a0f0c1df629530bade53b91b67eaa1c2c687bfc",
    "f891c7c3327c9f2d5c8f2886db229aa769f8b81c",
    "9e9019d7226f57d4596719866289cb2ad8ac83af"
  ],
  [
    1085,
    "9e9019d7226f57d4596719866289cb2ad8ac83af",
    "264024e60efea487a9121dec7d4181b322aa09bd",
    "e5589233377f8f626d38d3ed9b65bad7dc921422"
  ],
  [
    1086,
    "e5589233377f8f626d38d3ed9b65bad7dc921422",
    "19823dc775aab9fc74ce7970416934af570bf087",
    "04442440524af57c9caadb0d57d8ac90dfb75b73"
  ],
  [
    1087,
    "04442440524af57c9caadb0d57d8ac90dfb75b73",
    "d9e45ed838b1a661854b4e1f285c6e9886bd5217",
    "be8156fdc8dd485133b32d814edaac660dd6efcb"
  ],
  [
    1088,
    "be8156fdc8dd485133b32d814edaac660dd6efcb",
    "e54fccbe0634e89579aad94d5ce6adafd76483c5",
    "f903cab4a1cefab637470322249ab733dea1f132"
  ],
  [
    1089,
    "f903cab4a1cefab637470322249ab733dea1f132",
    "cd2a8fc8ae7707a75e1195cef1efd5cae00286a2",
    "eef6eb6ccbbc6f702710f20f7a44796cbb1f2e6b"
  ],
  [
    1090,
    "eef6eb6ccbbc6f702710f20f7a44796cbb1f2e6b",
    "862efee62c3d1d51a84aeef395793e3f762331e5",
    "ecd6a4d035498efeae515f649d2b9d1c863c137d"
  ],
  [
    1091,
    "ecd6a4d035498efeae515f649d2b9d1c863c137d",
    "b70d90d1788cfb871e20cbd5325a4aafbb8092f9",
    "b13d5cc0903d440f2a018e37774b649fd144810d"
  ],
  [
    1092,
    "b13d5cc0903d440f2a018e37774b649fd144810d",
    "4bdc504dfc76741dc6f423985dba4a943c39d1aa",
    "5b8d43a27e06c077b8e5eeffcf66e85be055ef07"
  ],
  [
    1093,
    "5b8d43a27e06c077b8e5eeffcf66e85be055ef07",
    "7c6ccc6964db6022481ee8a457da0b11d618264f",
    "fe0a1f115d95098e4adaaf40b782ac7d2135c100"
  ],
  [
    1094,
    "fe0a1f115d95098e4adaaf40b782ac7d2135c100",
    "03ff9e8eeb8a245b490320779f7ccc449b9e205d",
    "2d8686aacd478d243fdfc368853759def592394b"
  ],
  [
    1095,
    "2d8686aacd478d243fdfc368853759def592394b",
    "1c7439a13b74796db617d1361a34a7a66d2e61c9",
    "b0050a2b432bffeac481930a0d4b1b43c90504f5"
  ],
  [
    1096,
    "b0050a2b432bffeac481930a0d4b1b43c90504f5",
    "4e1fd150ce5b96507221f1b78e37ecea4db261a4",
    "14311e701eb20dc5e68cbd82a51557ff9a2594f6"
  ],
  [
    1099,
    "14311e701eb20dc5e68cbd82a51557ff9a2594f6",
    "fee6ddac2231292965206c76e12cb07302ba1338",
    "33a0c82d25bcb1cd5526e42a978281fd64dc8ad1"
  ],
  [
    1101,
    "33a0c82d25bcb1cd5526e42a978281fd64dc8ad1",
    "bf7b98657c4f864dc94f58624ccd5a08a4be8b93",
    "e5092628efd1d6568278aec7d32168a47b6337e8"
  ],
  [
    1102,
    "e5092628efd1d6568278aec7d32168a47b6337e8",
    "7143054ee1bca501f004de158e3b4838cba626db",
    "d1e1bd9903fe56bfb7b746f94549d898145547bf"
  ],
  [
    1103,
    "d1e1bd9903fe56bfb7b746f94549d898145547bf",
    "8160337b7ad74407e784b9ead5c1eed40684e9ed",
    "e3f7801c8839c3f74fe533884884feebb7a2153b"
  ],
  [
    1104,
    "e3f7801c8839c3f74fe533884884feebb7a2153b",
    "5ee7050ae5134eb71ed5942285d3afc86cd56115",
    "fdb25a31b4593e9431639e02953fd1d386ccc93a"
  ],
  [
    1105,
    "fdb25a31b4593e9431639e02953fd1d386ccc93a",
    "d2aab20e80e40c5507b275c11f7cb425293ba5b8",
    "8d2240fc7143a81b834de3a07dc9ca5320a7dbe3"
  ],
  [
    1106,
    "8d2240fc7143a81b834de3a07dc9ca5320a7dbe3",
    "64de0025c94925e6cf7b7035d0c7f9a6de0367eb",
    "6d4a2cf1aab86b9078633fb04f19779b07fd128f"
  ],
  [
    1107,
    "6d4a2cf1aab86b9078633fb04f19779b07fd128f",
    "3e00b3dea68a19ebd0507e5193cffcb0e764020a",
    "30800c7893ff2fc6ac1ed679fe5ff580fbe00eca"
  ],
  [
    1108,
    "30800c7893ff2fc6ac1ed679fe5ff580fbe00eca",
    "422a775eee1a054d530adf92c80fc845a932f26f",
    "28f51271fd63647a318aea2b86b9feb5f550ca83"
  ],
  [
    1109,
    "28f51271fd63647a318aea2b86b9feb5f550ca83",
    "05d9aac7908510cec453b284770b8789ea18cf03",
    "ab30cffca5d2951dcf8f8f0cb6ec77f285a26b5e"
  ],
  [
    1110,
    "ab30cffca5d2951dcf8f8f0cb6ec77f285a26b5e",
    "e54ed9929296f16bbfdbc0f740c1110429503e57",
    "8391ba1c3702a82e215f89c7deee86a46e2a4ad9"
  ],
  [
    1111,
    "8391ba1c3702a82e215f89c7deee86a46e2a4ad9",
    "8990661698a23b4207488fb54b0d030df084639d",
    "87ffde0c8cc17b96eef008aa1bca57229e01b2e1"
  ],
  [
    1112,
    "87ffde0c8cc17b96eef008aa1bca57229e01b2e1",
    "e59627ad18a74ce4b5a9b1240ae883e31f2654c6",
    "b80f8f6e4fae069f0ed49e83625284ad250383ea"
  ]
].map(x=>Object.freeze({pr:x[0],previousSha:x[1],reviewHead:x[2],mergedSha:x[3]})));
export const AP26_CHECKPOINT_STEP="Verify exact AP26 technical maintenance checkpoint (READ ONLY)";
export const AP26_CHECKPOINT_MARKER="ULC AP26 TECHNICAL MAINTENANCE CHECKPOINT ";
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const must=(v,why)=>{if(!v)throw Error("AP26 MAINTENANCE STOP: "+why);};
export const AP26_CHECKPOINT_PATHS=Object.freeze([
 ".github/workflows/ci.yml",
 ".github/workflows/ulc-linz-k03c-canonical-build.yml",
 "docs/ulc-linz/AP26-N4-SIGNING-INPUTS.md",
 "tooling/ulc-linz-production-only-ap26-maintenance.mjs",
 "tooling/ulc-linz-production-only-ap26-maintenance.test.mjs",
 "tooling/ulc-linz-production-only-release.mjs",
 "tooling/ulc-linz-production-only-v28-api-budget.mjs",
 "tooling/ulc-linz-production-only-v28-controller.test.mjs",
 "tooling/ulc-linz-production-only-v28-update.mjs",
 "tooling/ulc-linz-production-only-v28-update.test.mjs",
]);
export function assertAP26History(chain){
 must(Array.isArray(chain)&&chain.length===AP26_HISTORY.length&&
  chain.every((s,i)=>s.previousSha===AP26_HISTORY[i].previousSha&&s.mergedSha===AP26_HISTORY[i].mergedSha),
  "complete exact historical chain required");
 return true;
}
export function assertAP26HistoricalIdentity(segment,pr,files){
 const expected=AP26_HISTORY.find(x=>x.mergedSha===segment.mergedSha);
 must(expected&&expected.previousSha===segment.previousSha&&expected.pr===pr.number&&
  expected.reviewHead===pr.head?.sha&&expected.mergedSha===pr.merge_commit_sha&&
  Array.isArray(files)&&files.length>0&&files.every(x=>["A","M"].includes(x.status)&&
   /^(?:tooling\/|docs\/ulc-linz\/|\.github\/workflows\/|apps\/ulc-linz\/(?:test\/|package\.json$|appbasis\.production\.json$|postgres-test-selection\.ts$|tsconfig\.postgres-test\.json$|vitest\.postgres\.config\.ts$))/.test(x.path)),
  "historical identity or non-runtime scope changed");
 return expected;
}
export function isAP26CheckpointDelta(previousSha,files){
 return previousSha===AP26_HEAD&&Array.isArray(files)&&files.length===AP26_CHECKPOINT_PATHS.length&&
  [...files.map(x=>x.path)].sort().join("\n")===[...AP26_CHECKPOINT_PATHS].sort().join("\n")&&
  files.every(x=>["A","M"].includes(x.status));
}
export function splitAP26PendingChain(baseSha,chain){
 if(baseSha!==AP26_BASE)return {history:[],pending:chain};
 must(chain.length>=AP26_HISTORY.length+1&&chain.length<=32,"bounded complete maintenance + app chain required");
 const history=chain.slice(0,AP26_HISTORY.length);assertAP26History(history);
 const pending=chain.slice(AP26_HISTORY.length);
 must(pending[0].previousSha===AP26_HEAD&&pending.length<=4,"checkpoint successor or active corridor missing");
 return {history,pending};
}
export function reviewInventoryDigest(reviews,comments,issueComments){
 const row=x=>[x.id,x.user?.login??null,x.user?.type??null,x.author_association??null,x.state??null,
  x.original_commit_id??null,x.commit_id??null,x.created_at??null,x.updated_at??null,x.submitted_at??null,x.body??null];
 const groups=[reviews,comments,issueComments];
 must(groups.every(g=>Array.isArray(g)&&g.length<100&&g.every(x=>Number.isSafeInteger(x?.id))&&new Set(g.map(x=>x.id)).size===g.length),"incomplete review inventory");
 return digest(groups.map(g=>g.map(row)));
}
export function makeAP26CheckpointProof({candidateSha,treeSha,runId,segments}){
 must(sha(candidateSha)&&sha(treeSha)&&Number.isSafeInteger(runId)&&runId>0&&
  Array.isArray(segments)&&segments.length===AP26_HISTORY.length&&segments.every((x,i)=>{
   const p=AP26_HISTORY[i];return Object.keys(x).sort().join(",")==="mainCiRun,mergedSha,pr,prRunIds,previousSha,reviewDigest,reviewHead"&&x.pr===p.pr&&x.previousSha===p.previousSha&&x.reviewHead===p.reviewHead&&x.mergedSha===p.mergedSha&&
    /^[a-f0-9]{64}$/.test(x.reviewDigest)&&Number.isSafeInteger(x.mainCiRun)&&x.mainCiRun>0&&
    Array.isArray(x.prRunIds)&&x.prRunIds.length===(p.pr===1112?4:3)&&x.prRunIds.every(y=>Number.isSafeInteger(y)&&y>0)&&new Set(x.prRunIds).size===x.prRunIds.length;
  }),"incomplete authenticated maintenance proof");
 const body={format:"ulc-ap26-technical-maintenance-v1",baseSha:AP26_BASE,maintenanceHead:AP26_HEAD,candidateSha,treeSha,runId,segments,allowsRelease:false};
 return Object.freeze({...body,proofSha256:digest(body)});
}
export function readAP26CheckpointProof({log,head,tree,run,job}){
 must(typeof log==="string"&&run?.head_sha===head&&run.event==="pull_request"&&run.path===".github/workflows/ci.yml"&&run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1&&
  job?.run_id===run.id&&job.head_sha===head&&job.name==="Quality gate"&&job.conclusion==="success"&&job.run_attempt===1&&
  job.steps?.filter(s=>s.name===AP26_CHECKPOINT_STEP).length===1&&
  job.steps.some(s=>s.name===AP26_CHECKPOINT_STEP&&s.status==="completed"&&s.conclusion==="success"),"exact checkpoint CI job required");
 const lines=log.split(/\r?\n/).filter(l=>l.includes(AP26_CHECKPOINT_MARKER));
 must(lines.length===1,"missing or duplicate checkpoint proof");
 const line=lines[0],value=JSON.parse(line.slice(line.indexOf(AP26_CHECKPOINT_MARKER)+AP26_CHECKPOINT_MARKER.length));
 const rebuilt=makeAP26CheckpointProof({candidateSha:head,treeSha:tree,runId:run.id,segments:value.segments});
 must(JSON.stringify(value)===JSON.stringify(rebuilt),"checkpoint proof identity or digest mismatch");
 return rebuilt;
}
