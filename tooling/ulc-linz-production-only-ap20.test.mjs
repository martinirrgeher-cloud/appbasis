import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {classifyReviewCandidate,reviewInventoryDigest,isAp20PatchNoncritical,isAp20SourceNoncritical,
  verifyAp20ReviewAdmission,buildAp20AssessmentComment,readAp20DecisionEvidence,ap20DecisionDigest,
  ap20Context,ap20RunTitle,AP20_LEDGER_SHA,AP20_OWNER,AP20_REPOSITORY,AP20_STATUS_ROOT,AP20_WORKFLOW_PATH} from "./ulc-linz-production-only-ap20.mjs";
import {recordAp20Event} from "./ulc-linz-production-only-ap20-decision.mjs";
const baseSha="a".repeat(40),headSha="b".repeat(40),mergedSha="e".repeat(40);
const help="apps/ulc-linz/worker/start-help-ui.ts",design="apps/ulc-linz/worker/design-system.ts",css="apps/ulc-linz/src/layout.css";
const mixed="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const f=(path,more={})=>({path,status:"M",beforeSha:"c".repeat(40),afterSha:"d".repeat(40),beforeMode:"100644",afterMode:"100644",...more});
const flags={authorizationChanged:false,dataAccessChanged:false,dataWriteChanged:false,
  schemaChanged:false,securityControlsChanged:false,releasePolicyChanged:false,testProtectionReduced:false,uncertainScope:false};
function input(changes){const x={baseSha,headSha,changes};return {...x,sourceProofs:changes.map(({path,status})=>({path,status,noncritical:true})),assessment:{
  ...flags,baseSha,headSha,diffReviewed:true,inventorySha256:reviewInventoryDigest(x)}};}
const time="2026-12-24T10:00:00Z",owner={login:AP20_OWNER,type:"User"},repo={full_name:AP20_REPOSITORY,owner:{login:AP20_OWNER}};
const pr={number:2000,merged:true,created_at:"2026-12-24T09:00:00Z",merged_at:"2026-12-24T11:00:00Z",merge_commit_sha:mergedSha,
 base:{ref:"main"},head:{sha:headSha,repo},user:owner};
export function ap20DecisionFixture(p,previous,current){
 const t=new Date(Date.parse(current.created_at)+1000).toISOString().replace(".000Z","Z"),end=new Date(Date.parse(current.created_at)+2000).toISOString().replace(".000Z","Z");
 const baseMergedAt=new Date(Date.parse(p.created_at)-1000).toISOString().replace(".000Z","Z");
 const run={id:501,workflow_id:502,display_title:ap20RunTitle(p.number,current.id,"created",AP20_OWNER,AP20_OWNER),
  event:"issue_comment",path:AP20_WORKFLOW_PATH,head_branch:"main",head_sha:previous,actor:owner,triggering_actor:owner,
  repository:repo,head_repository:repo,run_attempt:1,status:"completed",conclusion:"success",created_at:current.created_at,updated_at:end};
 const row={id:601,context:ap20Context(p.number),url:AP20_STATUS_ROOT,state:"success",creator:{login:"github-actions[bot]",type:"Bot"},
  description:ap20DecisionDigest(p.number,current),target_url:`https://github.com/${AP20_REPOSITORY}/actions/runs/${run.id}`,created_at:t,updated_at:t};
 return {complete:true,baseMergedAt,workflowId:502,statuses:[row],runs:[run],jobs:[{id:701,run_id:run.id,name:"append-decision",status:"completed",conclusion:"success",steps:[{name:"Append exact owner event to immutable status history",status:"completed",conclusion:"success"}]}]};
}
function goodReview(path=help){
 const x=input([f(path)]),changes=x.changes.map(({path,status})=>({path,status}));
 const marker={id:1,user:owner,author_association:"OWNER",created_at:time,updated_at:time,
  body:"<!-- ulc-ap20-scope:v2 "+JSON.stringify({...x.assessment,prNumber:pr.number})+" -->"};
 const reviewEvidence={baseSha,headSha,mergedSha,verifiedTree:true,verifiedPRGates:true,policyAlreadyPresent:true,
  inventory:x.changes,patchProofs:x.sourceProofs,decision:ap20DecisionFixture(pr,baseSha,marker)};
 return {pr,previousSha:baseSha,mergedSha,changes,reviewEvidence,reviews:[],comments:[],issueComments:[marker]};
}
test("FAST/ STANDARD only with exact structural proof; never deployment grant",()=>{
 for(const path of [css,help,design]){
  const x=input([f(path)]),r=classifyReviewCandidate(x);
  assert.equal(r.reviewRisk,[css,help].includes(path)?"FAST":"STANDARD");
  assert.equal(r.requiresIndependentReview,false);assert.equal(r.deploymentAuthorized,false);
  assert.equal(classifyReviewCandidate({...x,sourceProofs:undefined}).reviewRisk,"CRITICAL");
  assert.equal(verifyAp20ReviewAdmission(goodReview(path)),true);
 }
});
test("all mixed executable, new, test, critical and unknown paths are denied",()=>{
 for(const path of [mixed,"apps/ulc-linz/worker/training-blocks-ui.ts","apps/ulc-linz/worker/exercise-catalog-domain.ts",
  "apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/index.ts","apps/ulc-linz/worker/exercise-catalog-postgres.ts",
  "apps/ulc-linz/worker/role-profile-ui.ts","apps/ulc-linz/worker/registration-calendar-http.ts",
  "apps/ulc-linz/worker/training-plan-persistence-controller-script.ts","apps/ulc-linz/migrations/9999.sql","AGENTS.md",
  "tooling/ap20-review-policy-candidate.mjs",".github/workflows/ci.yml","apps/ulc-linz/appbasis.database.json",
  "apps/ulc-linz/test/help.test.ts","docs/ULC-LINZ-PLUS-DELIVERY.md"]){
  assert.equal(classifyReviewCandidate({baseSha,headSha,changes:[f(path)],assessment:flags}).reviewRisk,"CRITICAL",path);
  assert.throws(()=>reviewInventoryDigest({baseSha,headSha,changes:[f(path)]}));
 }
 for(const delta of [{status:"A",beforeSha:null,beforeMode:null},{afterMode:"120000"},{afterSha:null},{status:"R"},{status:"D"}])
  assert.equal(classifyReviewCandidate({baseSha,headSha,changes:[f(help,delta)]}).reviewRisk,"CRITICAL");
});
test("exact scope flags, duplicate inventory, stale assessment and mixed inventories fail closed",()=>{
 const good=input([f(help)]);
 for(const flag of Object.keys(flags))for(const value of [true,undefined])
  assert.equal(classifyReviewCandidate({...good,assessment:{...good.assessment,[flag]:value}}).reviewRisk,"CRITICAL");
 for(const assessment of [null,{...good.assessment,headSha:baseSha},{...good.assessment,inventorySha256:"f".repeat(64)},{...good.assessment,diffReviewed:false}])
  assert.equal(classifyReviewCandidate({...good,assessment}).reviewRisk,"CRITICAL");
 for(const changes of [[...good.changes,...good.changes],[{...good.changes[0],afterSha:"e".repeat(40)}],[f(mixed)], [...good.changes,f(mixed)]])
  assert.equal(classifyReviewCandidate({...good,changes}).reviewRisk,"CRITICAL");
});
// Pin the actual independently reviewed source fixture, not the current
// checkout (a future critical refactor must not fail CI just because this
// conservative waiver no longer applies). Local scratch has no .git.
function pinnedSource(path){
 const result=spawnSync("git",["show",AP20_LEDGER_SHA+":"+path],{encoding:"utf8"});
 if(result.status===0)return result.stdout;
 const repo=spawnSync("git",["rev-parse","--is-inside-work-tree"],{encoding:"utf8"});
 assert.notEqual(repo.status,0,"CI must retain the AP20 pinned source commit");
 return readFileSync(new URL("../"+path,import.meta.url),"utf8");
}
const html=t=>`export const ULC_START_HELP_HTML = \`<section class="ulc-help"><p>${t}</p></section>\`;\nexport const ULC_START_HELP_CSS = \`.ulc-help { gap: 8px; }\`;`;
test("F1 structural proof for actual static help markup and pinned design CSS; all other bytes fixed",()=>{
 assert.equal(isAp20SourceNoncritical(help,html("Help"),html("Hilfe &amp; Tipps")),true);
 const live=pinnedSource(help);
 assert.equal(isAp20SourceNoncritical(help,live,live.replace(/(<p class="eyebrow">)[^<]+/,(all,prefix)=>prefix+"AP20 Testtext")),true);
 const before=pinnedSource(design);
 const after=before.replace(/gap: ([0-9]|[12][0-9]|3[0-2])px;/,(all,n)=>`gap: ${Number(n)===8?9:8}px;`);
 assert.notEqual(before,after);assert.equal(isAp20SourceNoncritical(design,before,after),true);
 assert.equal(isAp20SourceNoncritical(design,before,after.replace("control.checked = defaultValue","control.checked = true")),false);
 assert.equal(isAp20SourceNoncritical(design,before+"// drift",after+"// drift"),false);
 for(const bad of [html("<img src=x onerror=alert(1)>"),html("${globalThis.secret}"),html("\\x3cscript>"),
  html("Hilfe").replace("ulc-help","admin"),html("Hilfe")+"\nfetch('/api')",html("Hilfe").replace("gap: 8px","gap: 9px")])
   assert.equal(isAp20SourceNoncritical(help,html("Help"),bad),false,bad);
 assert.equal(isAp20SourceNoncritical(mixed,"if (exerciseCatalogCanEdit) edit();","if (true) edit();"),false);
 assert.equal(isAp20SourceNoncritical(css,".box { gap: 4px; }",".box { gap: 8px; }"),true);
 for(const bad of [".box { display: none; }",".box { gap: 80px; }",".admin { gap: 8px; }",".box { gap: 8px; background: url(x); }"])
  assert.equal(isAp20SourceNoncritical(css,".box { gap: 4px; }",bad),false);
});
test("F1 actual immutable patch veto catches compound identifiers both directions",()=>{
 const patch=(a,b)=>"diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-"+a+"\n+"+b;
 assert.equal(isAp20PatchNoncritical(patch("const name = 'Help'","const name = 'Hilfe'")),true);
 for(const code of ["if (exerciseCatalogCanEdit) edit();","if (trainingBlocksCanView) show();","if (!authorizeUser()) return;","fetch('/api/athletes')",
  "element.innerHTML = text","const sql = 'SELECT * FROM athletes'","test.skip('important')","state.organizationId = id"]){
  assert.equal(isAp20PatchNoncritical(patch(code,"// removed")),false,code);assert.equal(isAp20PatchNoncritical(patch("const name = 'Help'",code)),false,code);
 }
 assert.equal(isAp20PatchNoncritical("Binary files a/x and b/x differ"),false);
});
test("exact proof and unchanged gates required; no review bypass with existing findings",()=>{
 for(const key of ["verifiedTree","verifiedPRGates","policyAlreadyPresent"]){const g=goodReview();g.reviewEvidence[key]=false;assert.equal(verifyAp20ReviewAdmission(g),false,key);}
 for(const key of ["baseSha","headSha","mergedSha"]){const g=goodReview();g.reviewEvidence[key]="f".repeat(40);assert.equal(verifyAp20ReviewAdmission(g),false,key);}
 for(const key of ["reviews","comments","issueComments"]){const g=goodReview();g[key].push({user:{login:"chatgpt-codex-connector[bot]"}});assert.equal(verifyAp20ReviewAdmission(g),false,key);}
 for(const delta of [{patchProofs:[]},{inventory:[]},{patchProofs:[{path:help,status:"M",noncritical:false}]},{decision:undefined}]){
  const g=goodReview();Object.assign(g.reviewEvidence,delta);assert.equal(verifyAp20ReviewAdmission(g),false);
 }
});
test("F2 no forged, edited, stale, removed or conflicting owner comment",()=>{
 for(const delta of [{user:{login:"someone-else",type:"User"}},{author_association:"CONTRIBUTOR"},
  {updated_at:"2026-12-24T11:01:00Z"},{created_at:"2026-12-24T11:01:00Z"},{body:"<!-- ulc-ap20-scope:v2 invalid -->"}]){
  const g=goodReview();Object.assign(g.issueComments[0],delta);assert.equal(verifyAp20ReviewAdmission(g),false,JSON.stringify(delta));
 }
 const g=goodReview();g.issueComments.push({...g.issueComments[0],id:2,body:"STOP, bitte nicht mergen"});assert.equal(verifyAp20ReviewAdmission(g),false);
 g.issueComments.pop(); // issue API no longer contains newer objection
 const d=g.reviewEvidence.decision;d.statuses.unshift({...d.statuses[0],id:602,state:"failure"});
 assert.equal(verifyAp20ReviewAdmission(g),false,"deleted adverse comment retains status");
 d.statuses.shift();d.runs.push({...d.runs[0],id:503,display_title:ap20RunTitle(pr.number,2,"deleted",AP20_OWNER,AP20_OWNER),status:"queued",conclusion:null});
 assert.equal(verifyAp20ReviewAdmission(g),false,"pending/unrecorded deletion still vetoes");
 d.runs.pop();d.statuses.push({...d.statuses[0],id:603,state:"success"});assert.equal(verifyAp20ReviewAdmission(g),false,"old or replayed PASS cannot reactivate");
});
test("F2 missing or forged ledger or workflow identity denies",()=>{
 for(const delta of [{complete:false},{statuses:[]},{runs:[]},{jobs:[]},{baseMergedAt:pr.created_at},{workflowId:99}]){
  const g=goodReview();Object.assign(g.reviewEvidence.decision,delta);assert.equal(verifyAp20ReviewAdmission(g),false);
 }
 for(const delta of [{creator:{login:"other",type:"Bot"}},{context:"other"},{description:"f".repeat(64)},{url:"https://other.invalid"},{target_url:"https://other.invalid"},{state:"pending"}]){
  const g=goodReview();Object.assign(g.reviewEvidence.decision.statuses[0],delta);assert.equal(verifyAp20ReviewAdmission(g),false);
 }
 for(const delta of [{run_attempt:2},{head_sha:headSha},{event:"pull_request"},{path:"other.yml"},{conclusion:"failure"},{actor:{login:"other"}},{workflow_id:99},{display_title:"other"}]){
  const g=goodReview();Object.assign(g.reviewEvidence.decision.runs[0],delta);assert.equal(verifyAp20ReviewAdmission(g),false);
 }
});
test("F3 assessment, ledger and recorder completion strictly precede squash merge",()=>{
 for(const field of ["comment","status","run"]){
  const g=goodReview(),d=g.reviewEvidence.decision;
  if(field==="comment")g.issueComments[0].created_at=g.issueComments[0].updated_at=pr.merged_at;
  if(field==="status")d.statuses[0].created_at=d.statuses[0].updated_at=pr.merged_at;
  if(field==="run")d.runs[0].updated_at=pr.merged_at;
  assert.equal(verifyAp20ReviewAdmission(g),false,field);
 }
});
test("assessment comment builder refuses critical or incomplete structural scope",()=>{
 const g=goodReview(),inventory=g.reviewEvidence.inventory,sourceProofs=g.reviewEvidence.patchProofs;
 const body=buildAp20AssessmentComment({prNumber:pr.number,baseSha,headSha,changes:inventory,sourceProofs,assessment:{...flags,diffReviewed:true}});
 g.issueComments[0].body=body;g.reviewEvidence.decision=ap20DecisionFixture(pr,baseSha,g.issueComments[0]);
 assert.match(body,/AP20 gezielte Diff-Pruefung: PASS/);assert.equal(verifyAp20ReviewAdmission(g),true);
 assert.throws(()=>buildAp20AssessmentComment({prNumber:pr.number,baseSha,headSha,changes:inventory,assessment:{...flags,diffReviewed:true}}),/critical/);
});
test("F4 actual API inventory reader loads full status history, active workflow, base and runs; incomplete denied",async()=>{
 const g=goodReview(),d=g.reviewEvidence.decision;
 const github=async path=>{
  if(path.includes("/statuses?"))return d.statuses;
  if(path.includes("/runs?"))return {total_count:d.runs.length,workflow_runs:d.runs};
  if(path.includes("/jobs?"))return {total_count:d.jobs.length,jobs:d.jobs};
    if(path.includes("/comments?"))return g.issueComments;
  if(path.includes("/pulls?"))return [{merge_commit_sha:baseSha,base:{ref:"main"},merged_at:d.baseMergedAt}];
  if(path.startsWith("/actions/workflows/"))return {id:d.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
  throw Error(path);
 };
 const request={pr,previousSha:baseSha,issueComments:g.issueComments,github};
 assert.deepEqual(await readAp20DecisionEvidence(request),d);
 const denied=await readAp20DecisionEvidence({...request,github:async path=>path.includes("/runs?")?{total_count:1000,workflow_runs:[]}:github(path)});
 assert.equal(denied,undefined);
 assert.equal(await readAp20DecisionEvidence({...request,github:async path=>path.startsWith("/actions/workflows/")&&!path.includes("/runs?")?{id:502,state:"disabled_manually",path:AP20_WORKFLOW_PATH}:github(path)}),undefined);
});
test("F4 recorder uses event payload, creates one append-only status, never executes PR code; edit/delete/ordinary event veto",async()=>{
 const g=goodReview(),comment=g.issueComments[0],env={GITHUB_REPOSITORY:AP20_REPOSITORY,GITHUB_REF:"refs/heads/main",GITHUB_EVENT_NAME:"issue_comment",
  GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:`${AP20_REPOSITORY}/${AP20_WORKFLOW_PATH}@refs/heads/main`,GITHUB_SHA:baseSha,GITHUB_RUN_ID:"501",GITHUB_ACTOR:AP20_OWNER};
 const event={action:"created",repository:repo,issue:{number:pr.number,pull_request:{}},sender:owner,comment};
 const writes=[];const github=async(path,options)=>{
  if(path===`/pulls/${pr.number}`)return {...pr,state:"open",merged:false,base:{ref:"main",sha:baseSha}};
  if(path.includes("/comments?"))return [comment];
  assert.equal(path,`/statuses/${AP20_LEDGER_SHA}`);assert.equal(options.method,"POST");writes.push(options.body);
  return {...options.body,id:601,creator:{login:"github-actions[bot]"}};
 };
 assert.equal(await recordAp20Event({event,env,github}),"success");
 for(const action of ["edited","deleted"])assert.equal(await recordAp20Event({event:{...event,action},env,github}),"failure");
 assert.equal(await recordAp20Event({event:{...event,comment:{...comment,body:"Stop!"}},env,github}),"failure");
 assert.deepEqual(writes.map(x=>x.state),["success","failure","failure","failure"]);
 await assert.rejects(recordAp20Event({event,env:{...env,GITHUB_RUN_ATTEMPT:"2"},github}),/invalid/);
 assert.equal(writes.length,4);
 const yaml=readFileSync(new URL("../"+AP20_WORKFLOW_PATH,import.meta.url),"utf8");
 assert.match(yaml,/types: \[created, edited, deleted\]/);assert.match(yaml,/statuses: write/);
 assert.match(yaml,/ref: \$\{\{ github.sha \}\}/);assert.match(yaml,/persist-credentials: false/);
 assert.doesNotMatch(yaml,/pull_request_target|secrets\.|deployments: write|contents: write/);
});
