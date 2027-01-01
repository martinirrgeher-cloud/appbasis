/** N4.5: actual GET-only ruleset inventory, independently pinned configuration.
 * Never creates rulesets, tags, signatures, or production/provider mutations.
 */
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
const REPO='martinirrgeher-cloud/appbasis',API='https://api.github.com/repos/'+REPO;
const stop=(ok,code)=>{if(!ok)throw Error('ULC ledger config STOP: '+code);};
const id=x=>Number.isSafeInteger(x)&&x>0;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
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
  let r;try{r=await fetch(API+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{
    Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});}catch{stop(false,'HTTP');}
  stop(r.status===200&&r.body&&!r.headers.get('link')?.includes('rel="next"'),'HTTP_OR_PAGINATION');
  const reader=r.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=1024*1024,'RESPONSE_SIZE');chunks.push(Buffer.from(value));}
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}
  catch{stop(false,'RESPONSE');}finally{await reader.cancel().catch(()=>{});}
}
export async function verifyProtectedLedgerRules(){
  const token=process.env.GH_TOKEN,p=parseLedgerConfiguration(process.env.ULC_N4_LEDGER_POLICY,process.env.ULC_N4_LEDGER_POLICY_SHA256);
  stop(typeof token==='string'&&token.length>0&&token.length<=4096,'TOKEN');
  const [repository,inventory,creation,immutable]=await Promise.all([get('',token),get('/rulesets?per_page=100&page=1&includes_parents=true',token),
    get('/rulesets/'+p.creationRulesetId,token),get('/rulesets/'+p.immutableRulesetId,token)]);
  return inspectLedgerRules({policy:p,repository,inventory,creation,immutable});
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
  let raw;try{raw=execFileSync('python3',['-c',script],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']});}
  catch{stop(false,'WORKFLOW_PARSER');}
  try{return JSON.parse(raw);}catch{stop(false,'WORKFLOW_JSON');}
}
export async function inspectProtectedPilotConfiguration(){
  const e=process.env;
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
    e.GITHUB_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_RUN_ATTEMPT==='1'&&
    /^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&
    e.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main'&&
    e.GITHUB_JOB==='n4-pilot-preparation'&&e.ULC_N4_PILOT_CONFIRMATION==='ULC-N4-PILOT-PREPARE:'+e.GITHUB_SHA,'CONTEXT');
  const trigger=inspectLedgerWorkflowTriggers(loadWorkflowTriggers()),rules=await verifyProtectedLedgerRules();
  return {format:'ulc-n45-protected-preparation-v1',sourceSha:e.GITHUB_SHA,...trigger,...rules,
    signatureVerified:false,providerUploadVerified:false,deploymentAuthorized:false};
}
