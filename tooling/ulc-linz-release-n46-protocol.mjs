/** Exact owner-only first-successor mode selectors. This is NOT a provider authorization. */
const sha='[a-f0-9]{40}',pin='[a-f0-9]{64}',rid='[1-9][0-9]{0,15}';
const REPO='martinirrgeher-cloud/appbasis',OWNER='martinirrgeher-cloud';
export const N46_WORKFLOW='.github/workflows/ulc-linz-production-only-release.yml';
export const N46_WORKFLOW_ID=451191301;
export const N46_SIGNER_STEPS=['Validate protected inputs','Reserve protected release signing','Retain encrypted reservation','Verify retained reservation','Attest approved legacy anchor','Attest approved public build','Seal signed release inputs','Retain encrypted signed release inputs'];
const fail=()=>{throw Error('ULC N4.6 STOP: exact release protocol');};
export function parseN46Confirmation(value,sourceSha){
  if(typeof value!=='string')return null;
  let m;
  if((m=new RegExp('^ULC-N4-RELEASE-PREPARE:('+sha+')$').exec(value))){
    if(m[1]!==sourceSha)return null;
    return {mode:'prepare',sourceSha,title:value,job:'n4-pilot-preparation'};
  }
  if((m=new RegExp('^ULC-N4-RELEASE-SIGN:('+sha+'):('+pin+'):('+rid+'):('+pin+')$').exec(value))){
    if(m[1]!==sourceSha||!Number.isSafeInteger(Number(m[3])))return null;
    return {mode:'sign',sourceSha,title:value,job:'n4-release-signing',intentSha256:m[2],preparationRunId:Number(m[3]),packageSha256:m[4]};
  }
  if((m=new RegExp('^ULC-N4-RELEASE-APPLY:('+sha+'):('+rid+'):('+pin+')$').exec(value))){
    if(m[1]!==sourceSha||!Number.isSafeInteger(Number(m[2])))return null;
    return {mode:'apply',sourceSha,title:value,job:'n4-production-apply',signerRunId:Number(m[2]),packageSha256:m[3]};
  }
  return null;
}
export function protectedN46Mode(e){
  const m=parseN46Confirmation(e.PRODUCTION_OPERATOR_GO??e.ULC_N4_RELEASE_SIGNING_CONFIRMATION,e.GITHUB_SHA);
  if(!m)return null;
  if(e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    e.GITHUB_ACTOR!==OWNER||e.GITHUB_TRIGGERING_ACTOR!==OWNER||e.GITHUB_RUN_ATTEMPT!=='1'||
    e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.GITHUB_WORKFLOW_REF!==REPO+'/'+N46_WORKFLOW+'@refs/heads/main'||
    e.GITHUB_JOB!==m.job||!new RegExp('^'+rid+'$').test(e.GITHUB_RUN_ID??'')||!Number.isSafeInteger(Number(e.GITHUB_RUN_ID)))fail();
  return m;
}
// The historical admission contract is not an executable approval for a new Worker.
export function protectedN46ControllerMode(e){
  const m=protectedN46Mode(e);
  if(m){
    if(m.mode!=='prepare'&&m.mode!=='apply')fail();
    return m.mode;
  }
  if(e.GITHUB_JOB!=='production-only-worker'||e.GITHUB_REPOSITORY!==REPO||
    e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    e.GITHUB_ACTOR!==OWNER||e.GITHUB_TRIGGERING_ACTOR!==OWNER||e.GITHUB_RUN_ATTEMPT!=='1'||
    !new RegExp('^'+sha+'$').test(e.GITHUB_SHA??'')||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||
    e.GITHUB_WORKFLOW_REF!==REPO+'/'+N46_WORKFLOW+'@refs/heads/main'||
    !new RegExp('^'+rid+'$').test(e.GITHUB_RUN_ID??'')||!Number.isSafeInteger(Number(e.GITHUB_RUN_ID))||
    e.PRODUCTION_OPERATOR_GO!=='ULC-AP18-RECOVERY-APPROVED:'+e.GITHUB_SHA)fail();
  return 'ap18-recovery';
}
function owner(x){return x?.login===OWNER&&x.id===237611517&&x.type==='User';}
function repo(x){return x?.full_name===REPO&&x.id===1331284462;}
export function inspectN46Run(run,sourceSha,mode,expectedId,{completed=true}={}){
  const m=parseN46Confirmation(run?.display_title,sourceSha);
  if(!m||m.mode!==mode||run.id!==expectedId||run.workflow_id!==N46_WORKFLOW_ID||run.path!==N46_WORKFLOW||
    run.event!=='workflow_dispatch'||run.head_branch!=='main'||run.head_sha!==sourceSha||!owner(run.actor)||!owner(run.triggering_actor)||
    !repo(run.repository)||!repo(run.head_repository)||run.run_attempt!==1||
    (completed?(run.status!=='completed'||run.conclusion!=='success'):(run.status!=='in_progress'||run.conclusion!==null)))fail();
  return m;
}
export function inspectN46Job(inventory,runId,sourceSha,mode,steps,{completed=true}={}){
  const names=['n4-pilot-preparation','n4-signing-pilot','n4-release-signing','production-only-worker','n4-production-apply'];
  const expected={prepare:'n4-pilot-preparation',sign:'n4-release-signing',apply:'n4-production-apply'}[mode];
  const jobs=inventory?.jobs;
  if(!expected||!Array.isArray(jobs)||inventory.total_count!==5||jobs.length!==5||
    new Set(jobs.map(x=>x.name)).size!==5||new Set(jobs.map(x=>x.id)).size!==5||
    !jobs.every(j=>names.includes(j.name)&&Number.isSafeInteger(j.id)&&j.id>0&&j.run_id===runId&&j.head_sha===sourceSha&&j.run_attempt===1))fail();
  const active=jobs.find(j=>j.name===expected);
  if(!active||!jobs.filter(j=>j.name!==expected).every(j=>j.status==='completed'&&j.conclusion==='skipped'&&Array.isArray(j.steps)&&j.steps.length===0)||
    (completed?(active.status!=='completed'||active.conclusion!=='success'):(active.status!=='in_progress'||active.conclusion!==null))||!Array.isArray(active.steps))fail();
  let last=0;
  for(const name of steps){
    const hits=active.steps.filter(x=>x.name===name);
    if(hits.length!==1||!Number.isSafeInteger(hits[0].number)||hits[0].number<=last||hits[0].status!=='completed'||hits[0].conclusion!=='success')fail();
    last=hits[0].number;
  }
  return active.id;
}
export function inspectN46DispatchHistory(inventory,current,runId){
  const rows=inventory?.workflow_runs,expected=current.mode==='prepare'?['prepare']:current.mode==='sign'?['prepare','sign']:['prepare','sign','apply'];
  if(!Array.isArray(rows)||inventory.total_count!==rows.length||rows.length!==expected.length)fail();
  const found={};
  for(const row of rows){
    const parsed=parseN46Confirmation(row.display_title,current.sourceSha);
    if(!parsed||!expected.includes(parsed.mode)||found[parsed.mode])fail();
    const isCurrent=row.id===runId;
    if(isCurrent!==(parsed.mode===current.mode)||isCurrent&&parsed.title!==current.title)fail();
    found[parsed.mode]={id:row.id,...inspectN46Run(row,current.sourceSha,parsed.mode,row.id,{completed:!isCurrent})};
  }
  if(!expected.every(x=>found[x])||found.sign&&found.sign.preparationRunId!==found.prepare.id||
    found.apply&&found.apply.signerRunId!==found.sign.id)fail();
  return found;
}
