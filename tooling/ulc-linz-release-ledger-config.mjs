/** N4.5: actual GET-only ruleset inventory, independently pinned configuration.
 * Never creates rulesets, tags, signatures, or production/provider mutations.
 */
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const REPO='martinirrgeher-cloud/appbasis',API='https://api.github.com/repos/'+REPO;
const stop=(ok,code)=>{if(!ok)throw Error('ULC ledger config STOP: '+code);};
const id=x=>Number.isSafeInteger(x)&&x>0;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&x!=='0'.repeat(64);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x)&&x!=='0'.repeat(40);
const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===(x.length===20?x.slice(0,-1)+'.000Z':x);
// Ruleset REST timestamps may use a numeric offset and fractional seconds.
// Normalize only the API revision fields. Preserve sub-millisecond precision
// so a changed revision cannot compare equal after Date.parse truncation.
export function normalizeGitHubRuleTimestamp(x){
  const m=typeof x==='string'&&/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(x);
  stop(m&&m[0]===x,'RULE_REVISION_TIME');
  const [,day,clock,part='',zone]=m;
  const fraction=part.padEnd(3,'0');
  const wall=day+'T'+clock+'.'+fraction.slice(0,3)+'Z',ms=Date.parse(wall);
  stop(Number.isFinite(ms)&&new Date(ms).toISOString()===wall,'RULE_REVISION_TIME');
  let offset=0;
  if(zone!=='Z'){
    const h=Number(zone.slice(1,3)),min=Number(zone.slice(4,6));
    stop(h<=23&&min<=59&&zone!=='-00:00','RULE_REVISION_TIME');
    offset=(zone[0]==='-'?-1:1)*(h*60+min)*60000;
  }
  const utc=new Date(ms-offset).toISOString();
  stop(/^\d{4}-/.test(utc),'RULE_REVISION_TIME');
  const tail=fraction.slice(3).replace(/0+$/,'');
  return utc.slice(0,-1)+tail+'Z';
}
// All inputs are normalized UTC instants; compare at fixed nanosecond width.
const revisionOrder=x=>x.replace(/\.(\d+)Z$/,(_,f)=>'.'+f.padEnd(9,'0')+'Z');
const MAX_AGE=15*60*1000;
const hash=x=>createHash('sha256').update(x).digest('hex');
const keys=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...fields].sort());
const pattern='refs/tags/ulc-n4-*';
export function parseLedgerConfiguration(raw,pin){
  stop(typeof raw==='string'&&Buffer.byteLength(raw)<=4096&&hex(pin)&&hash(raw)===pin,'POLICY_PIN');
  let p;try{p=JSON.parse(raw);}catch{stop(false,'POLICY_JSON');}
  stop(JSON.stringify(p)===raw&&keys(p,['format','immutableRulesetId'])&&
    p.format==='ulc-n45-ledger-config-v2'&&id(p.immutableRulesetId),'POLICY_FIELDS');
  return p;
}
export function inspectLedgerRules({policy,repository,inventory,immutable}){
  stop(repository?.id===1331284462&&repository.full_name===REPO&&repository.private===false,'REPOSITORY');
  stop(Array.isArray(inventory)&&inventory.length<100&&inventory.every(x=>id(x?.id))&&new Set(inventory.map(x=>x.id)).size===inventory.length,'INVENTORY');
  const tags=inventory.filter(x=>x.target==='tag');
  stop(tags.length===1&&tags[0].enforcement==='active'&&tags[0].source_type==='Repository'&&tags[0].source===REPO&&
    tags[0].id===policy.immutableRulesetId,'TAG_RULESETS');
  const r=immutable;
  stop(r?.id===policy.immutableRulesetId&&r.target==='tag'&&r.source_type==='Repository'&&r.source===REPO&&r.enforcement==='active'&&
    isDeepStrictEqual(r.conditions,{ref_name:{exclude:[],include:[pattern]}})&&
    Array.isArray(r.rules)&&r.rules.every(x=>keys(x,['type']))&&
    isDeepStrictEqual(r.rules.map(x=>x.type).sort(),['deletion','update'])&&isDeepStrictEqual(r.bypass_actors,[]),'RULESET_CONTRACT');
  return {rulesetMatchesPolicy:true,exclusiveWriterVerified:false,writerCapabilityVerified:false,protectedRetentionVerified:false,allowsSigning:false,allowsRelease:false};
}
async function get(path,token){
  let r;try{r=await fetch(path==='/user'?'https://api.github.com/user':API+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{
    Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});}catch{stop(false,'HTTP');}
  stop(r.status===200&&r.body&&!r.headers.get('link')?.includes('rel="next"'),'HTTP_OR_PAGINATION');
  const reader=r.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=1024*1024,'RESPONSE_SIZE');chunks.push(Buffer.from(value));}
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}
  catch{stop(false,'RESPONSE');}finally{await reader.cancel().catch(()=>{});}
}
function requiredToken(token){stop(typeof token==='string'&&token.length>0&&token.length<=4096,'TOKEN');return token;}
async function readRules(p,token){
  const [repository,inventory,immutable]=await Promise.all([get('',token),get('/rulesets?per_page=100&page=1&includes_parents=true',token),
    get('/rulesets/'+p.immutableRulesetId,token)]);
  return {policy:p,repository,inventory,immutable};
}
function projectRepository(r){return {id:r?.id,full_name:r?.full_name,private:r?.private};}
function projectInventory(rows){
  stop(Array.isArray(rows)&&rows.length<100&&rows.every(x=>id(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length,'INVENTORY');
  return rows.filter(x=>x.target==='tag').map(x=>({id:x.id,target:x.target,source_type:x.source_type,source:x.source,enforcement:x.enforcement})).sort((a,b)=>a.id-b.id);
}
function projectRule(r){
  const created_at=normalizeGitHubRuleTimestamp(r?.created_at),updated_at=normalizeGitHubRuleTimestamp(r?.updated_at);
  stop(typeof r?.node_id==='string'&&r.node_id.length>0&&r.node_id.length<=256&&revisionOrder(created_at)<=revisionOrder(updated_at),'RULE_REVISION');
  return {id:r.id,node_id:r.node_id,created_at,updated_at,target:r.target,source_type:r.source_type,source:r.source,
    enforcement:r.enforcement,conditions:r.conditions,rules:r.rules};
}
function fullRule(r){return {...projectRule(r),bypass_actors:r.bypass_actors};}
function administrativeState(data){
  inspectLedgerRules(data);
  return {repository:projectRepository(data.repository),inventory:projectInventory(data.inventory),immutable:fullRule(data.immutable)};
}
async function mainSha(token){
  const r=await get('/git/ref/heads/main',token);
  stop(r?.ref==='refs/heads/main'&&r.object?.type==='commit'&&sha(r.object.sha),'MAIN_REF');return r.object.sha;
}
/** Administrative evidence producer. Local owner session only, GET-only.
 * The private record is never an artifact or a public tag. The caller must
 * transfer it and its independent pin through the protected input channel.
 * No signing, writer capability or ongoing bypass authority is established.
 */
export async function captureAdministrativeLedgerSnapshot(){
  const e=process.env;
  stop(!e.GITHUB_ACTIONS&&!e.GITHUB_RUN_ID&&!e.CI,'ADMIN_LOCAL_ONLY');
  const token=requiredToken(e.ULC_N4_LEDGER_ADMIN_TOKEN),rid=Number(e.ULC_N4_LEDGER_RULESET_ID);
  stop(/^[1-9][0-9]*$/.test(e.ULC_N4_LEDGER_RULESET_ID??'')&&id(rid),'RULESET_ID');
  const p={format:'ulc-n45-ledger-config-v2',immutableRulesetId:rid};
  const started=Date.now(),who=await get('/user',token);
  stop(who?.id===237611517&&who.login==='martinirrgeher-cloud'&&who.type==='User','ADMIN_OWNER');
  const sourceSha=await mainSha(token),first=await readRules(p,token);
  stop(first.repository?.permissions?.admin===true,'ADMIN_PERMISSION');
  const state=administrativeState(first),second=await readRules(p,token);
  stop(second.repository?.permissions?.admin===true&&isDeepStrictEqual(state,administrativeState(second))&&
    await mainSha(token)===sourceSha,'ADMIN_DRIFT');
  const now=Date.now();stop(now>=started&&now-started<=60000,'ADMIN_DURATION');
  const observedAt=new Date(now).toISOString();
  stop(revisionOrder(state.immutable.updated_at)<=revisionOrder(observedAt),'ADMIN_SNAPSHOT_REVISION');
  return JSON.stringify({format:'ulc-n45-admin-ledger-observation-v2',sourceSha,policy:p,observedAt,...state});
}
/** One-time independent administrative baseline. For ordinary releases it is
 * reused only while the same live visible rule revision and policy match.
 * The initial preparation additionally requires exact source and freshness.
 * Hidden bypass state is NOT continuously verified and the ordinary token
 * does NOT have an exclusive identity. This is the single-owner contract.
 */
function parseObservation(raw,pin,now){
  stop(typeof raw==='string'&&Buffer.byteLength(raw)<=16384&&hex(pin)&&hash(raw)===pin&&Number.isSafeInteger(now),'ADMIN_SNAPSHOT_PIN');
  let s;try{s=JSON.parse(raw);}catch{stop(false,'ADMIN_SNAPSHOT_JSON');}
  stop(JSON.stringify(s)===raw&&keys(s,['format','sourceSha','policy','observedAt','repository','inventory','immutable'])&&
    s.format==='ulc-n45-admin-ledger-observation-v2'&&sha(s.sourceSha)&&stamp(s.observedAt)&&Date.parse(s.observedAt)<=now,'ADMIN_SNAPSHOT_CONTEXT');
  const rawPolicy=JSON.stringify(s.policy),policy=parseLedgerConfiguration(rawPolicy,hash(rawPolicy));
  stop(isDeepStrictEqual(administrativeState({policy,...s}),{repository:s.repository,inventory:s.inventory,immutable:s.immutable}),'ADMIN_SNAPSHOT_FIELDS');
  stop(revisionOrder(s.immutable.updated_at)<=revisionOrder(normalizeGitHubRuleTimestamp(s.observedAt)),'ADMIN_SNAPSHOT_REVISION');
  return s;
}
export function inspectAdministrativeLedgerSnapshot({raw,pin,sourceSha,now,live,preparation=true}){
  stop(sha(sourceSha),'SOURCE_SHA');
  const s=parseObservation(raw,pin,now);
  if(preparation)stop(s.sourceSha===sourceSha&&now-Date.parse(s.observedAt)<=MAX_AGE,'ADMIN_SNAPSHOT_CONTEXT');
  stop(isDeepStrictEqual(projectRepository(live.repository),s.repository)&&isDeepStrictEqual(projectInventory(live.inventory),s.inventory),'LIVE_INVENTORY_DRIFT');
  const {bypass_actors,...visible}=s.immutable,r=live.immutable;
  stop(isDeepStrictEqual(projectRule(r),visible),'LIVE_RULE_DRIFT');
  if(Object.hasOwn(r,'bypass_actors'))stop(isDeepStrictEqual(r.bypass_actors,bypass_actors),'LIVE_BYPASS_DRIFT');
  return {publicRulesMatchPolicy:true,protectedAdministrativeSnapshotMatches:true,
    liveBypassVerified:Object.hasOwn(r,'bypass_actors'),continuousAdministrativeStateVerified:false,
    exclusiveWriterVerified:false,writerCapabilityVerified:false,protectedRetentionVerified:false,
    allowsSigning:false,allowsRelease:false};
}
async function verifyCurrentRules(preparation){
  const e=process.env;
  stop(e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'ADMIN_TOKEN_FORBIDDEN');
  const token=requiredToken(e.GH_TOKEN),raw=e.ULC_N4_LEDGER_ADMIN_OBSERVATION,pin=e.ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256;
  const s=parseObservation(raw,pin,Date.now());
  stop(await mainSha(token)===e.GITHUB_SHA,'MAIN_DRIFT');
  const live=await readRules(s.policy,token);
  stop(await mainSha(token)===e.GITHUB_SHA,'MAIN_DRIFT');
  return inspectAdministrativeLedgerSnapshot({raw,pin,sourceSha:e.GITHUB_SHA,now:Date.now(),live,preparation});
}
export async function verifyPreparationRules(){return verifyCurrentRules(true);}
// Same read-only fence before each store operation; an old baseline is not
// a grant. Any visible rule revision drift requires fresh owner observation.
export async function verifyProtectedLedgerRules(){return verifyCurrentRules(false);}
/** Inspect all parsed triggers, conservatively rejecting any create or
 * unfiltered/tag-capable push. Unknown trigger shapes stop, not pass.
 */
export function inspectLedgerWorkflowTriggers(workflows){
  stop(Array.isArray(workflows)&&workflows.length>0&&workflows.length<=200,'WORKFLOW_INVENTORY');
  const names=new Set();
  for(const w of workflows){
    stop(keys(w,['name','events'])&&typeof w.name==='string'&&/^[A-Za-z0-9._-]+\.ya?ml$/.test(w.name)&&!names.has(w.name),'WORKFLOW_FILE');
    names.add(w.name);
    const e=w.events;
    stop(e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length>0,'TRIGGERS');
    stop(!Object.hasOwn(e,'create'),'TAG_CREATE_TRIGGER');
    if(Object.hasOwn(e,'push')){
      const p=e.push;
      stop(p&&typeof p==='object'&&!Array.isArray(p)&&!Object.hasOwn(p,'tags')&&!Object.hasOwn(p,'tags-ignore')&&
        ['branches','branches-ignore'].filter(k=>Object.hasOwn(p,k)).length===1&&
        ['branches','branches-ignore'].some(k=>Array.isArray(p[k])&&p[k].length>0&&p[k].every(x=>typeof x==='string')),'TAG_PUSH_TRIGGER');
    }
  }
  return {workflowTriggerInventoryVerified:true,workflowCount:workflows.length,allowsSigning:false,allowsRelease:false};
}
function loadWorkflowTriggers(){
  // PyYAML is a hosted-runner prerequisite; no package installation or
  // fallback parser. A missing parser, duplicate key or ambiguous shape stops.
  const script=`import json, pathlib, yaml
class Strict(yaml.SafeLoader): pass
def mapping(loader,node):
    result={}
    for k,v in node.value:
        key=loader.construct_object(k,deep=True)
        if key in result: raise ValueError("duplicate key")
        result[key]=loader.construct_object(v,deep=True)
    return result
Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,mapping)
rows=[]
for p in sorted(pathlib.Path(".github/workflows").iterdir()):
    if p.suffix not in (".yml",".yaml"): continue
    if not p.is_file() or p.is_symlink() or p.stat().st_size>1048576: raise ValueError("workflow file")
    d=yaml.load(p.read_text(),Loader=Strict)
    if not isinstance(d,dict) or ("on" in d and True in d): raise ValueError("workflow shape")
    e=d.get("on",d.get(True))
    if isinstance(e,str): e={e:None}
    elif isinstance(e,list):
        if len(set(e))!=len(e): raise ValueError("duplicate event")
        e={k:None for k in e}
    if not isinstance(e,dict) or any(not isinstance(k,str) for k in e): raise ValueError("events")
    rows.append({"name":p.name,"events":e})
print(json.dumps(rows))`;
  let raw;try{raw=execFileSync('python3',['-c',script],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore'],env:{PATH:process.env.PATH??'/usr/bin:/bin',PYTHONNOUSERSITE:'1'}});}
  catch{stop(false,'WORKFLOW_PARSER');}
  try{return JSON.parse(raw);}catch{stop(false,'WORKFLOW_JSON');}
}
const PILOT_WORKFLOW='.github/workflows/ulc-linz-production-only-release.yml';
const owner=x=>x?.id===237611517&&x.login==='martinirrgeher-cloud';
const pilotRepo=x=>x?.id===1331284462&&x.full_name===REPO;
/** The prior successful configuration-only run is read independently; the
 * current pinned observation and live rules are rechecked separately.
 * The old run does not authenticate the current secret bytes. */
export function inspectSigningPilotPreparationEvidence({run,inventory,preparationRunId,observationSourceSha,now}){
  stop(id(preparationRunId)&&sha(observationSourceSha)&&Number.isSafeInteger(now)&&
    run?.id===preparationRunId&&run.workflow_id===451191301&&run.event==='workflow_dispatch'&&
    run.head_sha===observationSourceSha&&run.head_branch==='main'&&run.path===PILOT_WORKFLOW&&
    pilotRepo(run.repository)&&pilotRepo(run.head_repository)&&owner(run.actor)&&owner(run.triggering_actor)&&
    run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success'&&
    stamp(run.created_at)&&stamp(run.updated_at)&&Date.parse(run.created_at)<=Date.parse(run.updated_at)&&
    Date.parse(run.updated_at)<=now,'PILOT_PREPARATION_RUN');
  const jobs=inventory?.jobs;
  stop(Array.isArray(jobs)&&inventory.total_count===jobs.length&&[2,3,5].includes(jobs.length)&&
    new Set(jobs.map(j=>j.id)).size===jobs.length&&new Set(jobs.map(j=>j.name)).size===jobs.length&&
    jobs.every(j=>id(j.id)&&j.run_id===preparationRunId&&j.head_sha===observationSourceSha&&j.run_attempt===1&&j.status==='completed'),
    'PILOT_PREPARATION_JOBS');
  const prep=jobs.find(j=>j.name==='n4-pilot-preparation');
  stop(prep?.conclusion==='success'&&Array.isArray(prep.steps)&&prep.steps.length<=100&&
    jobs.filter(j=>j!==prep).every(j=>(jobs.length===5?['production-only-worker','n4-signing-pilot','n4-release-signing','n4-production-apply']:['production-only-worker','n4-signing-pilot']).includes(j.name)&&j.conclusion==='skipped'&&Array.isArray(j.steps)&&j.steps.length===0)&&
    jobs.some(j=>j.name==='production-only-worker'),'PILOT_PREPARATION_JOBS');
  let last=0;
  for(const name of ['Require independent owner preparation GO before protected input access','Verify protected ledger configuration and tag triggers (no signature)']){
    const s=prep.steps.filter(s=>s.name===name);
    stop(s.length===1&&id(s[0].number)&&s[0].number>last&&s[0].status==='completed'&&s[0].conclusion==='success','PILOT_PREPARATION_STEP');
    last=s[0].number;
  }
  return {preparationRunId,preparationSourceSha:observationSourceSha,preparationJobId:prep.id,preparationEvidenceVerified:false,allowsSigning:false,allowsRelease:false};
}
export function inspectSigningPilotContext(e){
  const confirmation=e?.ULC_N4_SIGNING_PILOT_CONFIRMATION,match=typeof confirmation==='string'&&/^ULC-N4-SIGN-PILOT:([a-f0-9]{40}):([1-9][0-9]*)$/.exec(confirmation);
  const runId=Number(e?.GITHUB_RUN_ID),preparationRunId=Number(match?.[2]);
  stop(e?.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
    e.GITHUB_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_RUN_ATTEMPT==='1'&&
    sha(e.GITHUB_SHA)&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&e.GITHUB_WORKFLOW_REF===REPO+'/'+PILOT_WORKFLOW+'@refs/heads/main'&&
    e.GITHUB_JOB==='n4-signing-pilot'&&match&&match[0]===confirmation&&match[1]===e.GITHUB_SHA&&
    id(runId)&&String(runId)===e.GITHUB_RUN_ID&&id(preparationRunId)&&String(preparationRunId)===match[2]&&
    preparationRunId!==runId&&e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'SIGNING_PILOT_CONTEXT');
  return {sourceSha:e.GITHUB_SHA,runId,preparationRunId};
}
export async function verifySigningPilotLedger(){
  const e=process.env,context=inspectSigningPilotContext(e);
  const s=parseObservation(e.ULC_N4_LEDGER_ADMIN_OBSERVATION,e.ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256,Date.now());
  const token=requiredToken(e.GH_TOKEN),path='/actions/runs/'+context.preparationRunId;
  const trigger=inspectLedgerWorkflowTriggers(loadWorkflowTriggers()),rules=await verifyProtectedLedgerRules();
  const [run,inventory]=await Promise.all([get(path,token),get(path+'/jobs?per_page=100&page=1',token)]);
  const evidence=inspectSigningPilotPreparationEvidence({run,inventory,preparationRunId:context.preparationRunId,observationSourceSha:s.sourceSha,now:Date.now()});
  stop(await mainSha(token)===context.sourceSha,'MAIN_DRIFT');
  stop(rules.protectedAdministrativeSnapshotMatches&&rules.publicRulesMatchPolicy&&trigger.workflowTriggerInventoryVerified&&
    !rules.allowsSigning&&!rules.allowsRelease&&!rules.exclusiveWriterVerified,'PILOT_LEDGER');
  return {...context,preparationSourceSha:evidence.preparationSourceSha,preparationJobId:evidence.preparationJobId};
}

export async function inspectProtectedPilotConfiguration(){
  const e=process.env;
  stop(e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'ADMIN_TOKEN_FORBIDDEN');
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
    e.GITHUB_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_RUN_ATTEMPT==='1'&&
    /^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&
    e.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main'&&
    e.GITHUB_JOB==='n4-pilot-preparation'&&e.ULC_N4_PILOT_CONFIRMATION==='ULC-N4-PILOT-PREPARE:'+e.GITHUB_SHA,'CONTEXT');
  const trigger=inspectLedgerWorkflowTriggers(loadWorkflowTriggers()),rules=await verifyPreparationRules();
  return {format:'ulc-n45-protected-preparation-v3',sourceSha:e.GITHUB_SHA,...trigger,...rules,
    signatureVerified:false,providerUploadVerified:false,deploymentAuthorized:false};
}

// The administrator runs this reviewed source locally, not through Actions.
// The file is created exclusively, with no overwrite; stdout is digest only.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    stop(process.argv.length===4&&process.argv[2]==='--admin-observe','ADMIN_COMMAND');
    stop(!process.env.GITHUB_ACTIONS&&!process.env.GITHUB_RUN_ID&&!process.env.CI,'ADMIN_LOCAL_ONLY');
    // The admin credential is never passed to a subprocess. Review/checkout
    // of the exact source is an operator prerequisite, not a proof of trust.
    const {ULC_N4_LEDGER_ADMIN_TOKEN,GH_TOKEN,GITHUB_TOKEN,...gitEnv}=process.env;
    const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore'],env:gitEnv}).trim();
    const head=git(['rev-parse','HEAD']);
    stop(sha(head)&&git(['status','--porcelain','--untracked-files=no'])==='','ADMIN_SOURCE');
    const raw=await captureAdministrativeLedgerSnapshot();
    stop(head===JSON.parse(raw).sourceSha&&git(['rev-parse','HEAD'])===head&&git(['status','--porcelain','--untracked-files=no'])==='','ADMIN_SOURCE');
    writeFileSync(process.argv[3],raw,{flag:'wx',mode:0o600});
    console.log(hash(raw));
  }catch{console.error('N4_ADMIN_OBSERVATION_STOP');process.exitCode=1;}
}
