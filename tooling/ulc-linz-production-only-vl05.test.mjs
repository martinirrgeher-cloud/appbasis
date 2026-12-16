import test from "node:test";
import assert from "node:assert/strict";
import {VL05_LIVE_BASE,VL05_CHAIN,VL05_F1_REVIEWED_HEAD,VL05_F1_REVIEW_DELTA,
  VL05_REPAIR_PATHS,VL05_FINAL_PATHS,VL05_MODE,isExactVl05Chain,
  verifyVl05F1Review,verifyVl05KnownFindings,verifyVl05ReviewedChain,readVl05F1Compare,
  permanentProductionDbShape} from "./ulc-linz-production-only-vl05.mjs";

const sha="a".repeat(40);
const trusted=(x)=>({number:x.pr,merged:true,merged_at:"2026-12-14T20:00:00Z",
  merge_commit_sha:x.merge,base:{ref:"main"},head:{sha:x.head,repo:{
    full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"}});
const summary=(head,findings)=>({user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+JSON.stringify({code_review:{
    commit_sha:head,status:"completed",has_any_findings:findings,has_unresolved_findings:findings}})+" -->"});
const base={sourceSha:VL05_LIVE_BASE};
const compare={status:"ahead",total_commits:4,commits:[...VL05_CHAIN.map(x=>({sha:x.merge})),{sha}]};
const f1={pr:trusted(VL05_CHAIN[0]),reviews:[],comments:[],
  issueComments:[summary(VL05_F1_REVIEWED_HEAD,false)],delta:VL05_F1_REVIEW_DELTA,
  parents:[VL05_CHAIN[0].head,VL05_F1_REVIEWED_HEAD]};
const finding=(id,path,title)=>({id,path,user:{login:"chatgpt-codex-connector[bot]"},
  original_commit_id:VL05_CHAIN[1].head,body:title+" <!-- codex-code-review-finding:v1 -->"});
const prior={pr:trusted(VL05_CHAIN[1]),reviews:[{state:"COMMENTED"}],
  comments:[finding(4919854073,"apps/ulc-linz/worker/videolab-postgres.ts","Revalidate account security state for existing sync grants"),
    finding(4919854083,"apps/ulc-linz/worker/videolab-ui.ts","Discard statistics responses from previous login sessions")],
  issueComments:[summary(VL05_CHAIN[1].head,true)]};
const segments=VL05_CHAIN.map((x,i)=>({pr:trusted(x),
  previousSha:i===0?VL05_LIVE_BASE:VL05_CHAIN[i-1].merge,
  verifiedPRGates:true,verifiedMainCI:true,verifiedReview:i===2,
  verifiedVl05F1:i===0,verifiedVl05Findings:i===1,
  changes:i===2?VL05_REPAIR_PATHS:[{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]}));
const finalPr=trusted({pr:984,merge:sha,head:"b".repeat(40)});
const changes=[{path:"apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql",status:"A"},
  ...Array.from({length:84},(_,i)=>({path:"apps/ulc-linz/test/fixture"+i+".ts",status:"M"})),
  ...VL05_FINAL_PATHS];
const good={baseline:base,compare,mainSha:sha,segments,finalChanges:VL05_FINAL_PATHS,finalPr,changes};
const fail=x=>assert.throws(()=>verifyVl05ReviewedChain({...good,...x}),/VL05 RELEASE STOP/);
test("VL05 only exact signed base and 3 pinned predecessors plus separately reviewed policy",()=>{
  assert.equal(verifyVl05ReviewedChain(good).sourceMode,VL05_MODE);
  assert.equal(isExactVl05Chain({baseline:{sourceSha:sha},compare,mainSha:sha}),false);
  fail({compare:{...compare,total_commits:5}});
  fail({finalChanges:[...VL05_FINAL_PATHS,{path:".github/workflows/ci.yml",status:"M"}]});
  fail({changes:[...changes,{path:"unexpected.sql",status:"A"}]});
  fail({segments:segments.map((x,i)=>i===1?{...x,verifiedVl05Findings:false}:x)});
  fail({segments:segments.map((x,i)=>i===2?{...x,verifiedReview:false}:x)});
  fail({segments:segments.map((x,i)=>i===2?{...x,verifiedMainCI:false}:x)});
  fail({segments:segments.map((x,i)=>i===2?{...x,changes:x.changes.slice(1)}:x)});
});
test("VL05 obtains historical squash-merged PR parent and exact delta without local Git objects",()=>{
  const head=VL05_CHAIN[0].head,reviewed=VL05_F1_REVIEWED_HEAD;
  const evidence={status:"ahead",ahead_by:1,behind_by:0,total_commits:1,
    base_commit:{sha:reviewed},merge_base_commit:{sha:reviewed},
    commits:[{sha:head,parents:[{sha:reviewed}]}],
    files:VL05_F1_REVIEW_DELTA.map(x=>({filename:x.path,status:"modified"}))};
  assert.deepEqual(readVl05F1Compare(evidence),{delta:VL05_F1_REVIEW_DELTA,parents:[head,reviewed]});
  for(const x of [{...evidence,behind_by:1},{...evidence,total_commits:2},
    {...evidence,commits:[{sha:head,parents:[{sha:"f".repeat(40)}]}]},
    {...evidence,files:evidence.files.slice(1)},
    {...evidence,files:evidence.files.map((x,i)=>i===0?{...x,status:"renamed",previous_filename:x.filename}:x)},
    {...evidence,files:evidence.files.map((x,i)=>i===0?{...x,filename:"unexpected.ts"}:x)}])
    assert.throws(()=>readVl05F1Compare(x),/VL05 RELEASE STOP/);
});
test("VL05 preserves exact old F1 review and actual P1/P2 failure; no fabricated review",()=>{
  assert.equal(verifyVl05F1Review(f1),true);
  assert.throws(()=>verifyVl05F1Review({...f1,delta:[]}),/VL05 RELEASE STOP/);
  assert.throws(()=>verifyVl05F1Review({...f1,parents:[VL05_CHAIN[0].head]}),/VL05 RELEASE STOP/);
  assert.equal(verifyVl05KnownFindings(prior),true);
  assert.throws(()=>verifyVl05KnownFindings({...prior,issueComments:[summary(VL05_CHAIN[1].head,false)]}),/VL05 RELEASE STOP/);
  assert.throws(()=>verifyVl05KnownFindings({...prior,comments:prior.comments.slice(0,1)}),/VL05 RELEASE STOP/);
});
test("VL05 exact DB70 before worker-first activation; DB73 only after full proof",()=>{
  const row={database:"neondb",role:"ulc_linz_application",options:true,rules:true,
    exceptions:true,opt_insert:true,opt_delete:true,tables:70,video_objects:0,video_ready:false,video_backup_ready:false};
  const v20={...row,tables:73,video_objects:11,video_ready:true,video_backup_ready:true};
  assert.equal(permanentProductionDbShape(row,{workerFirst:true}),70);
  assert.equal(permanentProductionDbShape(v20),73);
  const v21={...v20,tables:74,selection_exists:true,selection_ready:true,selection_backup_ready:true};
  assert.equal(permanentProductionDbShape(v21),74);
  const old={...v21,statistics_ready:null,statistics_backup_ready:false};
  const v22={...v21,tables:75,statistics_ready:true,statistics_backup_ready:true};
  assert.equal(permanentProductionDbShape(old,{f3WorkerFirst:true}),74);
  assert.equal(permanentProductionDbShape(v20,{f3WorkerFirst:true}),null);
  assert.equal(permanentProductionDbShape(v22,{f3WorkerFirst:true}),null);
  assert.equal(permanentProductionDbShape(v22),75);
  const v23={...v22,tables:76,role_profiles_ready:true,role_profiles_backup_ready:true};
  assert.equal(permanentProductionDbShape(v23),76);
  for(const candidate of [{...v23,role_profiles_ready:false},{...v23,role_profiles_ready:null},
    {...v23,role_profiles_backup_ready:false},{...v23,statistics_ready:false},{...v23,tables:75},
    {...v22,role_profiles_ready:false}])assert.equal(permanentProductionDbShape(candidate),null);
  assert.equal(permanentProductionDbShape(v23,{f3WorkerFirst:true}),null);
  assert.equal(permanentProductionDbShape(v23,{workerFirst:true}),null);
  assert.equal(permanentProductionDbShape({...v22,statistics_ready:false}),null);
  assert.equal(permanentProductionDbShape({...v22,statistics_backup_ready:false}),null);
  assert.equal(permanentProductionDbShape({...old,statistics_ready:false}),null);
  assert.equal(permanentProductionDbShape({...v21,selection_ready:false}),null);
  assert.equal(permanentProductionDbShape({...v21,selection_backup_ready:false}),null);
  assert.equal(permanentProductionDbShape(v20,{workerFirst:true}),null);
  for(const x of [{...row,video_objects:1},{...v20,tables:71},{...v20,video_objects:10},
    {...v20,video_ready:false},{...v20,video_backup_ready:false},{...v20,role:"neondb_owner"},
    {...v20,opt_delete:false}])assert.equal(permanentProductionDbShape(x),null);
});
