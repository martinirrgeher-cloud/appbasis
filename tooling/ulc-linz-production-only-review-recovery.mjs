/** Cumulative source review recovery, not a review waiver or release route.
 * All GitHub records must be obtained by the authenticated read-only runner.
 * A historical negative/unknown outcome is preserved; only a new cumulative
 * independent review can cover it. Never write provider state here. */
import {createHash} from "node:crypto";
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>Number.isSafeInteger(x)&&x>0;
const hash=x=>createHash("sha256").update(x).digest("hex");
const must=(v,why)=>{if(!v)throw Error("CUMULATIVE REVIEW RECOVERY STOP: "+why);};
const repo="martinirrgeher-cloud/appbasis";
const bot="chatgpt-codex-connector[bot]";
const inventory=(rows,name)=>{
  must(Array.isArray(rows)&&rows.length<100&&rows.every(r=>id(r?.id))&&
    new Set(rows.map(r=>r.id)).size===rows.length,name+" unavailable, ambiguous or truncated");
  return [...rows].sort((a,b)=>a.id-b.id);
};
const bodyDigest=r=>hash(typeof r.body==="string"?r.body:"");
function recorder(issueComments,head){
  const reports=issueComments.filter(r=>r.user?.login===bot&&
    typeof r.body==="string"&&r.body.includes("<!-- codex-review-state:v1 "));
  if(!reports.length)return {status:"unknown",id:null,sha:null,digest:null};
  const r=reports.at(-1),matches=[...r.body.matchAll(/<!-- codex-review-state:v1 ([^\r\n]*?) -->/g)];
  let s;try{if(matches.length===1)s=JSON.parse(matches[0][1]).code_review;}catch{}
  const clean=s?.commit_sha===head&&s.status==="completed"&&s.has_any_findings===false&&s.has_unresolved_findings===false;
  return {status:clean?"clean":"not-clean",id:r.id,sha:sha(s?.commit_sha)?s.commit_sha:null,digest:bodyDigest(r)};
}
function gitSha(git,...args){
  const result=git(...args).trim();must(sha(result),"immutable Git object missing");return result;
}
function prIdentity(pr,mergeSha){
  must(id(pr?.number)&&pr.merged===true&&pr.merge_commit_sha===mergeSha&&pr.base?.ref==="main"&&
    pr.head?.repo?.full_name===repo&&pr.head.repo.owner?.login==="martinirrgeher-cloud"&&sha(pr.head.sha),
    "foreign or unmerged PR");
}
/** Build the scope to send to an independent reviewer before the correction
 * PR is merged. The returned SHA binds the entire historical range and each
 * obligation, not just filenames or newly fixed lines. */
export function buildCumulativeReviewRecoveryScope({baseSha,headSha,previousSha,segments,git}={}){
  must(sha(baseSha)&&sha(headSha)&&sha(previousSha)&&typeof git==="function"&&
    baseSha!==previousSha&&previousSha!==headSha&&Array.isArray(segments)&&segments.length>0&&segments.length<=31,
    "invalid recovery scope");
  must(gitSha(git,"merge-base","--all",previousSha,headSha)===previousSha,"candidate not based on exact Main");
  const actual=git("rev-list","--first-parent","--reverse",baseSha+".."+previousSha).trim().split(/\s+/);
  must(actual.length===segments.length&&actual.every(sha)&&actual.at(-1)===previousSha,"incomplete main ancestry");
  let prev=baseSha;
  const seen=new Set(),rows=[],obligations=[];
  for(let i=0;i<segments.length;i++){
    const {pr,mergeSha,reviews,comments,issueComments}=segments[i]??{};
    prIdentity(pr,mergeSha);
    must(!seen.has(pr.number)&&mergeSha===actual[i]&&git("show","-s","--format=%P",mergeSha).trim()===prev,
      "non-linear or duplicate reviewed segment");
    seen.add(pr.number);
    must(gitSha(git,"merge-base","--all",prev,pr.head.sha)===prev,"review base drift");
    const tree=gitSha(git,"rev-parse",mergeSha+"^{tree}");
    must(tree===gitSha(git,"rev-parse",pr.head.sha+"^{tree}"),"reviewed and squash tree differ");
    const rs=inventory(reviews,"reviews"),cs=inventory(comments,"inline comments"),is=inventory(issueComments,"issue comments");
    const state=recorder(is,pr.head.sha);
    const findings=cs.filter(c=>c.user?.login===bot||c.in_reply_to_id==null);
    const changesRequested=rs.filter(r=>r.state==="CHANGES_REQUESTED");
    must(findings.every(c=>sha(c.original_commit_id)&&typeof c.path==="string"&&c.path.length>0&&typeof c.body==="string"),
      "inline finding provenance missing");
    // All historical top-level findings are explicit obligations, even if a
    // thread was marked resolved. Replies cannot manufacture closure.
    for(const c of findings)obligations.push({key:pr.number+":inline:"+c.id,kind:"finding",sha:c.original_commit_id,
      digest:bodyDigest(c),path:c.path});
    for(const r of changesRequested)obligations.push({key:pr.number+":review:"+r.id,kind:"finding",sha:sha(r.commit_id)?r.commit_id:null,
      digest:bodyDigest(r)});
    if(state.status!=="clean")obligations.push({key:pr.number+":recorder:"+(state.id??"missing"),kind:"recorder",sha:state.sha,digest:state.digest});
    rows.push({prNumber:pr.number,previousSha:prev,reviewHead:pr.head.sha,mergeSha,tree,recorder:state,
      reviewInventorySha256:hash(JSON.stringify([rs,cs,is].map(group=>group.map(r=>[r.id,r.user?.login??null,r.state??null,r.original_commit_id??r.commit_id??null,bodyDigest(r)]))))});
    prev=mergeSha;
  }
  must(obligations.length>0&&new Set(obligations.map(x=>x.key)).size===obligations.length,"no identifiable recovery obligation");
  const tree=gitSha(git,"rev-parse",headSha+"^{tree}");
  const body={version:1,baseSha,previousSha,headSha,tree,segments:rows,obligations};
  return Object.freeze({...body,scopeSha256:hash(JSON.stringify(body)),historicalReviewReclassified:false,allowsRelease:false});
}
const marker="<!-- ulc-cumulative-review-recovery:v1 ";
/** Call only AFTER the existing authenticated owner-confirmed independent
 * review verifier has accepted the final PR/merge pin/recorder evidence.
 * This extra report binding does not replace that verifier. */
export function assertCumulativeReviewReport({scope,reportBody}={}){
  must(scope?.version===1&&sha(scope.baseSha)&&sha(scope.previousSha)&&sha(scope.headSha)&&sha(scope.tree)&&hex(scope.scopeSha256)&&
    Array.isArray(scope.segments)&&Array.isArray(scope.obligations)&&scope.obligations.length>0&&typeof reportBody==="string",
    "invalid scope or original report");
  const canonical={version:1,baseSha:scope.baseSha,previousSha:scope.previousSha,headSha:scope.headSha,
    tree:scope.tree,segments:scope.segments,obligations:scope.obligations};
  must(hash(JSON.stringify(canonical))===scope.scopeSha256,"scope was modified");
  const lines=reportBody.split(/\r?\n/).filter(x=>x.startsWith(marker));
  must(lines.length===1&&lines[0].endsWith(" -->"),"exact cumulative review marker required");
  let r;try{r=JSON.parse(lines[0].slice(marker.length,-4));}catch{must(false,"invalid cumulative review marker");}
  must(r?.version===1&&r.baseSha===scope.baseSha&&r.headSha===scope.headSha&&r.tree===scope.tree&&r.scopeSha256===scope.scopeSha256&&
    r.verdict==="PASS"&&r.fullCumulativeDiffReviewed===true&&r.openFindings===0&&Array.isArray(r.dispositions)&&
    r.dispositions.length===scope.obligations.length,"review does not cover the exact cumulative source");
  for(const obligation of scope.obligations){
    const hits=r.dispositions.filter(x=>x?.key===obligation.key);
    must(hits.length===1&&hits[0].disposition===(obligation.kind==="recorder"?"covered-by-new-review":"resolved-in-candidate")&&
      typeof hits[0].evidence==="string"&&hits[0].evidence.trim().length>=20,"unresolved or undocumented obligation: "+obligation.key);
  }
  return Object.freeze({status:"scope-matched",scopeSha256:scope.scopeSha256,reviewHead:scope.headSha,
    historicalReviewReclassified:false,reviewAuthenticated:false,allowsRelease:false});
}

/** Same HEAD may have two separate PR lifetimes. Partition only where each
 * run has exactly one historical owner, and excluded runs belong to closed
 * unmerged predecessors. Never discard an attempt of the selected PR. */
export function selectRecoveryPRRunInventory({pr,branchPrs,inventory}={}){
  must(Array.isArray(branchPrs)&&branchPrs.length>0&&branchPrs.length<100&&
    Array.isArray(inventory?.workflow_runs)&&inventory.total_count===inventory.workflow_runs.length&&inventory.total_count<100,
    "historical CI inventory missing or truncated");
  const eligible=branchPrs.filter(p=>p?.head?.sha===pr.head.sha&&p.head.ref===pr.head.ref&&
    p.head.repo?.full_name===repo&&p.head.repo.owner?.login==="martinirrgeher-cloud"&&p.base?.ref==="main");
  must(eligible.some(p=>p.number===pr.number&&p.created_at===pr.created_at),"selected PR lifetime absent");
  const selected=[];
  for(const run of inventory.workflow_runs){
    const at=Date.parse(run.created_at);
    must(Number.isFinite(at)&&run.head_sha===pr.head.sha&&run.head_branch===pr.head.ref&&run.event==="pull_request"&&
      Array.isArray(run.pull_requests)&&run.pull_requests.length<=1,"foreign CI run");
    const owners=eligible.filter(p=>Number.isFinite(Date.parse(p.created_at))&&Date.parse(p.created_at)<=at&&
      (p.closed_at===null||Number.isFinite(Date.parse(p.closed_at))&&at<=Date.parse(p.closed_at)));
    must(owners.length===1&&(!run.pull_requests.length||run.pull_requests[0]?.number===owners[0].number&&run.pull_requests[0]?.head?.sha===pr.head.sha),
      "ambiguous CI PR lifetime");
    const owner=owners[0];
    if(owner.number===pr.number)selected.push(run);
    else must(owner.state==="closed"&&owner.merged_at===null&&Date.parse(owner.closed_at)<Date.parse(pr.created_at),
      "excluded CI run is not an unmerged predecessor");
  }
  return {...inventory,total_count:selected.length,workflow_runs:selected};
}
/** Recover exact historical applicability from the immutable workflow bytes,
 * not a new rule or an assumption that all four checks always ran. */
export function recoveryCanonicalRequired({workflowText,changes}={}){
  const block=typeof workflowText==="string"&&workflowText.match(/^on:\n  pull_request:\n    paths:\n((?:      - "[A-Za-z0-9._/*-]+"\n)+)/m);
  must(block&&Array.isArray(changes)&&changes.length>0,"canonical workflow path contract unavailable");
  const paths=block[1].trimEnd().split("\n").map(line=>line.match(/^      - "([^"]+)"$/)?.[1]);
  must(paths.every(p=>p&&(!p.includes("*")||p.endsWith("/**")&&p.indexOf("*")===p.length-2)),"unsupported canonical path filter");
  return changes.some(c=>paths.some(p=>p.endsWith("/**")?c.path.startsWith(p.slice(0,-2)):c.path===p));
}
