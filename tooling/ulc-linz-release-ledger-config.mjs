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
const MAX_AGE=15*60*1000;
const hash=x=>createHash('sha256').update(x).digest('hex');
const keys=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...fields].sort());
const pattern='refs/tags/ulc-n4-*';
export function parseLedgerConfiguration(raw,pin){
  stop(typeof raw==='string'&&Buffer.byteLength(raw)<=4096&&hex(pin)&&hash(raw)===pin,'POLICY_PIN');
  let p;try{p=JSON.parse(raw);}catch{stop(false,'POLICY_JSON');}
  stop(JSON.stringify(p)===raw&&keys(p,['format','creationRulesetId','immutableRulesetId','writerAppId'])&&
    p.format==='ulc-n45-ledger-config-v1'&&[p.creationRulesetId,p.immutableRulesetId,p.writerAppId].every(id)&&
    p.creationRulesetId!==p.immutableRulesetId,'POLICY_FIELDS');
  return p;
}
export function inspectLedgerRules({policy,repository,inventory,creation,immutable}){
  stop(repository?.id===1331284462&&repository.full_name===REPO&&repository.private===false,'REPOSITORY');
  stop(Array.isArray(inventory)&&inventory.length<100&&inventory.every(x=>id(x?.id))&&new Set(inventory.map(x=>x.id)).size===inventory.length,'INVENTORY');
  const tags=inventory.filter(x=>x.target==='tag');
  stop(tags.length===2&&tags.every(x=>x.enforcement==='active'&&x.source_type==='Repository'&&x.source===REPO)&&
    tags.some(x=>x.id===policy.creationRulesetId)&&tags.some(x=>x.id===policy.immutableRulesetId),'TAG_RULESETS');
  const check=(r,rid,types,bypass)=>{
    stop(r?.id===rid&&r.target==='tag'&&r.source_type==='Repository'&&r.source===REPO&&r.enforcement==='active'&&
      isDeepStrictEqual(r.conditions,{ref_name:{exclude:[],include:[pattern]}})&&
      Array.isArray(r.rules)&&r.rules.every(x=>keys(x,['type']))&&
      isDeepStrictEqual(r.rules.map(x=>x.type).sort(),types)&&isDeepStrictEqual(r.bypass_actors,bypass),'RULESET_CONTRACT');
  };
  check(creation,policy.creationRulesetId,['creation'],[{actor_id:policy.writerAppId,actor_type:'Integration',bypass_mode:'always'}]);
  check(immutable,policy.immutableRulesetId,['deletion','update'],[]);
  return {rulesetMatchesPolicy:true,writerCapabilityVerified:false,protectedRetentionVerified:false,allowsSigning:false,allowsRelease:false};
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
  const [repository,inventory,creation,immutable]=await Promise.all([get('',token),get('/rulesets?per_page=100&page=1&includes_parents=true',token),
    get('/rulesets/'+p.creationRulesetId,token),get('/rulesets/'+p.immutableRulesetId,token)]);
  return {policy:p,repository,inventory,creation,immutable};
}
// The original live store must STILL obtain actual full bypass fields. A
// preparation snapshot cannot substitute for them or authorize a write.
export async function verifyProtectedLedgerRules(){
  const e=process.env;
  stop(e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'ADMIN_TOKEN_FORBIDDEN');
  const p=parseLedgerConfiguration(e.ULC_N4_LEDGER_POLICY,e.ULC_N4_LEDGER_POLICY_SHA256);
  return inspectLedgerRules(await readRules(p,requiredToken(e.GH_TOKEN)));
}
function projectRepository(r){return {id:r?.id,full_name:r?.full_name,private:r?.private};}
function projectInventory(rows){
  stop(Array.isArray(rows)&&rows.length<100&&rows.every(x=>id(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length,'INVENTORY');
  return rows.filter(x=>x.target==='tag').map(x=>({id:x.id,target:x.target,source_type:x.source_type,source:x.source,enforcement:x.enforcement})).sort((a,b)=>a.id-b.id);
}
function projectRule(r){
  stop(typeof r?.node_id==='string'&&r.node_id.length>0&&r.node_id.length<=256&&stamp(r.created_at)&&stamp(r.updated_at)&&Date.parse(r.created_at)<=Date.parse(r.updated_at),'RULE_REVISION');
  return {id:r.id,node_id:r.node_id,created_at:r.created_at,updated_at:r.updated_at,target:r.target,source_type:r.source_type,source:r.source,
    enforcement:r.enforcement,conditions:r.conditions,rules:r.rules};
}
function fullRule(r){return {...projectRule(r),bypass_actors:r.bypass_actors};}
function administrativeState(data){
  inspectLedgerRules(data);
  return {repository:projectRepository(data.repository),inventory:projectInventory(data.inventory),creation:fullRule(data.creation),immutable:fullRule(data.immutable)};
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
  const token=requiredToken(e.ULC_N4_LEDGER_ADMIN_TOKEN),pin=e.ULC_N4_LEDGER_POLICY_SHA256,
    p=parseLedgerConfiguration(e.ULC_N4_LEDGER_POLICY,pin);
  const started=Date.now(),who=await get('/user',token);
  stop(who?.id===237611517&&who.login==='martinirrgeher-cloud'&&who.type==='User','ADMIN_OWNER');
  const sourceSha=await mainSha(token),first=await readRules(p,token);
  stop(first.repository?.permissions?.admin===true,'ADMIN_PERMISSION');
  const state=administrativeState(first),second=await readRules(p,token);
  stop(second.repository?.permissions?.admin===true&&isDeepStrictEqual(state,administrativeState(second))&&
    await mainSha(token)===sourceSha,'ADMIN_DRIFT');
  const now=Date.now();stop(now>=started&&now-started<=60000,'ADMIN_DURATION');
  return JSON.stringify({format:'ulc-n45-admin-ledger-observation-v1',sourceSha,policySha256:pin,observedAt:new Date(now).toISOString(),...state});
}
/** Only matches a protected owner-supplied snapshot against current visible
 * fields. The pin authenticates the protected input boundary, not a signature
 * or continuous hidden bypass state. A missing live bypass field is never
 * represented as an empty list. No write path consumes this result.
 */
export function inspectAdministrativeLedgerSnapshot({raw,pin,policy,policySha256,sourceSha,now,live}){
  stop(typeof raw==='string'&&Buffer.byteLength(raw)<=16384&&hex(pin)&&hash(raw)===pin&&hex(policySha256)&&sha(sourceSha)&&Number.isSafeInteger(now),'ADMIN_SNAPSHOT_PIN');
  let s;try{s=JSON.parse(raw);}catch{stop(false,'ADMIN_SNAPSHOT_JSON');}
  stop(JSON.stringify(s)===raw&&keys(s,['format','sourceSha','policySha256','observedAt','repository','inventory','creation','immutable'])&&
    s.format==='ulc-n45-admin-ledger-observation-v1'&&s.sourceSha===sourceSha&&s.policySha256===policySha256&&
    stamp(s.observedAt)&&Date.parse(s.observedAt)<=now&&now-Date.parse(s.observedAt)<=MAX_AGE,'ADMIN_SNAPSHOT_CONTEXT');
  stop(isDeepStrictEqual(administrativeState({policy,...s}),{repository:s.repository,inventory:s.inventory,creation:s.creation,immutable:s.immutable}),'ADMIN_SNAPSHOT_FIELDS');
  stop([s.creation,s.immutable].every(r=>Date.parse(r.updated_at)<=Date.parse(s.observedAt)),'ADMIN_SNAPSHOT_REVISION');
  stop(isDeepStrictEqual(projectRepository(live.repository),s.repository)&&isDeepStrictEqual(projectInventory(live.inventory),s.inventory),'LIVE_INVENTORY_DRIFT');
  for(const key of ['creation','immutable']){
    const {bypass_actors,...visible}=s[key],r=live[key];
    stop(isDeepStrictEqual(projectRule(r),visible),'LIVE_RULE_DRIFT');
    if(Object.hasOwn(r,'bypass_actors'))stop(isDeepStrictEqual(r.bypass_actors,bypass_actors),'LIVE_BYPASS_DRIFT');
  }
  return {publicRulesMatchPolicy:true,protectedAdministrativeSnapshotMatches:true,
    liveBypassVerified:['creation','immutable'].every(k=>Object.hasOwn(live[k],'bypass_actors')),
    continuousAdministrativeStateVerified:false,writerCapabilityVerified:false,protectedRetentionVerified:false,
    allowsSigning:false,allowsRelease:false};
}
export async function verifyPreparationRules(){
  const e=process.env;
  stop(e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'ADMIN_TOKEN_FORBIDDEN');
  const token=requiredToken(e.GH_TOKEN),p=parseLedgerConfiguration(e.ULC_N4_LEDGER_POLICY,e.ULC_N4_LEDGER_POLICY_SHA256);
  stop(await mainSha(token)===e.GITHUB_SHA,'MAIN_DRIFT');
  const live=await readRules(p,token);
  stop(await mainSha(token)===e.GITHUB_SHA,'MAIN_DRIFT');
  return inspectAdministrativeLedgerSnapshot({raw:e.ULC_N4_LEDGER_ADMIN_OBSERVATION,pin:e.ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256,
    policy:p,policySha256:e.ULC_N4_LEDGER_POLICY_SHA256,sourceSha:e.GITHUB_SHA,now:Date.now(),live});
}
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
export async function inspectProtectedPilotConfiguration(){
  const e=process.env;
  stop(e.ULC_N4_LEDGER_ADMIN_TOKEN===undefined,'ADMIN_TOKEN_FORBIDDEN');
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
    e.GITHUB_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_RUN_ATTEMPT==='1'&&
    /^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&
    e.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main'&&
    e.GITHUB_JOB==='n4-pilot-preparation'&&e.ULC_N4_PILOT_CONFIRMATION==='ULC-N4-PILOT-PREPARE:'+e.GITHUB_SHA,'CONTEXT');
  const trigger=inspectLedgerWorkflowTriggers(loadWorkflowTriggers()),rules=await verifyPreparationRules();
  return {format:'ulc-n45-protected-preparation-v2',sourceSha:e.GITHUB_SHA,...trigger,...rules,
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
