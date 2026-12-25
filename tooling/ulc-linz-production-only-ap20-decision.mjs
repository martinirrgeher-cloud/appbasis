/** Default-branch-only recorder. No PR checkout, no provider credentials,
 * no evaluation of user text, no merge/deploy. Every subsequent owner event
 * (including ordinary comments, edits and deletions) permanently vetoes a PR.
 */
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {AP20_OWNER,AP20_REPOSITORY,AP20_WORKFLOW_PATH,AP20_LEDGER_SHA,
  parseAp20AssessmentComment,ap20Context,ap20DecisionDigest,AP202_VERSION,validAp202Assessment} from "./ulc-linz-production-only-ap20.mjs";
const id=x=>Number.isSafeInteger(x)&&x>0;
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const flags=["authorizationChanged","dataAccessChanged","dataWriteChanged","schemaChanged","securityControlsChanged","releasePolicyChanged","testProtectionReduced","uncertainScope"];
const actor=x=>x?.login===AP20_OWNER&&x.type==="User";
export async function recordAp20Event({event,env,github}={}){
  const number=event?.issue?.number,c=event?.comment;
  if(env?.GITHUB_REPOSITORY!==AP20_REPOSITORY||env.GITHUB_REF!=="refs/heads/main"||
    env.GITHUB_EVENT_NAME!=="issue_comment"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!==`${AP20_REPOSITORY}/${AP20_WORKFLOW_PATH}@refs/heads/main`||
    !sha(env.GITHUB_SHA)||!id(Number(env.GITHUB_RUN_ID))||event.repository?.full_name!==AP20_REPOSITORY||
    !event.issue?.pull_request||!id(number)||!id(c?.id)||
    !["created","edited","deleted"].includes(event.action)||
    !(c.user?.login===AP20_OWNER||event.sender?.login===AP20_OWNER))throw Error("AP20 invalid recorder event");
  let success=false;
  const a=parseAp20AssessmentComment(c.body);
  if(event.action==="created"&&actor(c.user)&&actor(event.sender)&&env.GITHUB_ACTOR===AP20_OWNER&&
    c.author_association==="OWNER"&&typeof c.created_at==="string"&&c.created_at===c.updated_at&&
    a?.prNumber===number&&a.baseSha===env.GITHUB_SHA&&sha(a.headSha)&&
    /^[a-f0-9]{64}$/.test(a.inventorySha256||"")&&a.diffReviewed===true&&flags.every(k=>a[k]===false)&&
    (a.policyVersion===undefined||a.policyVersion===AP202_VERSION&&validAp202Assessment(a))){
    const [pr,comments]=await Promise.all([github(`/pulls/${number}`),github(`/issues/${number}/comments?per_page=100`)]);
    const own=Array.isArray(comments)?comments.filter(x=>x?.user?.login===AP20_OWNER):[];
    success=pr?.number===number&&pr.state==="open"&&pr.merged===false&&actor(pr.user)&&
      pr.base?.ref==="main"&&pr.base?.sha===a.baseSha&&pr.head?.sha===a.headSha&&
      pr.head?.repo?.full_name===AP20_REPOSITORY&&pr.head?.repo?.owner?.login===AP20_OWNER&&
      Array.isArray(comments)&&comments.length<100&&own.length===1&&own[0].id===c.id&&
      own[0].body===c.body&&own[0].created_at===c.created_at&&own[0].updated_at===c.updated_at&&
      own[0].author_association==="OWNER"&&actor(own[0].user);
  }
  const body={state:success?"success":"failure",context:ap20Context(number),
    description:success?ap20DecisionDigest(number,c):"AP20 adverse owner event (permanent veto)",
    target_url:`https://github.com/${AP20_REPOSITORY}/actions/runs/${Number(env.GITHUB_RUN_ID)}`};
  const result=await github(`/statuses/${AP20_LEDGER_SHA}`,{method:"POST",body});
  if(result?.state!==body.state||result?.context!==body.context||result?.description!==body.description||
    result?.target_url!==body.target_url||result?.creator?.login!=="github-actions[bot]"||!id(result.id))throw Error("AP20 ledger write not verified");
  return body.state;
}
async function main(){
  const env=process.env;if(!env.GH_TOKEN||!env.GITHUB_EVENT_PATH)throw Error("AP20 runner environment missing");
  const event=JSON.parse(await readFile(env.GITHUB_EVENT_PATH,"utf8"));
  const github=async(path,{method="GET",body}={})=>{
    const response=await fetch(`https://api.github.com/repos/${AP20_REPOSITORY}${path}`,{
      method,headers:{Authorization:`Bearer ${env.GH_TOKEN}`,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error(`AP20 GitHub ${method} HTTP ${response.status}`);
    return response.json();
  };
  console.log("AP20 event recorded: "+await recordAp20Event({event,env,github}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
