/** N4.4c: independent semantic fence for the actual app's OFFLINE public upload.
 * No permissions, provider calls, signing or production metadata approval. */
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const exact=(actual,expected,message)=>assert.ok(isDeepStrictEqual(actual,expected),message||'unexpected metadata value');
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const SHA=/^[a-f0-9]{40}$/;
const ORIGIN='https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev';
const HYPERDRIVE='1'.repeat(32),AUDIT='2'.repeat(32);
const ENTRY='./worker/canonical-protected.ts';
export function offlineCanonicalInputs(sourceSha){
  assert.match(sourceSha,SHA);
  const rows=(origin,app,audit)=>[
    {name:'APPBASIS_BASE_URL',type:'plain_text',text:origin},
    {name:'HYPERDRIVE',type:'hyperdrive',id:app},
    {name:'SECURITY_LOG_HYPERDRIVE',type:'hyperdrive',id:audit},
    {name:'BETTER_AUTH_SECRET',type:'secret_text'}, // name only, NEVER a value
  ];
  return {buildSha:sourceSha,productionBindings:rows(ORIGIN,HYPERDRIVE,AUDIT),
    stageBindings:[...rows('https://appbasis-ulc-linz.martin-irrgeher.workers.dev','3'.repeat(32),'4'.repeat(32)),
      {name:'APPBASIS_RUNTIME_ENVIRONMENT',type:'plain_text',text:'generated-preview-ulc-linz'},
      {name:'APPBASIS_REGISTRATION_CALENDAR_V17',type:'plain_text',text:'t19-stage-protected'},
      {name:'APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD',type:'plain_text',text:'disabled'}]};
}
// Check the entire rendered config against a separately specified offline
// target. A future configuration change requires an explicit reviewed update.
export function assertOfflineCanonicalConfig(config,sourceSha){
  assert.match(sourceSha,SHA);
  exact(config,{
    $schema:'./node_modules/wrangler/config-schema.json',
    name:'appbasis-ulc-linz-production',main:ENTRY,
    compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat'],
    workers_dev:true,preview_urls:false,keep_vars:true,
    vars:{APPBASIS_BASE_URL:ORIGIN,APPBASIS_BUILD_SHA:sourceSha},
    hyperdrive:[{binding:'HYPERDRIVE',id:HYPERDRIVE},{binding:'SECURITY_LOG_HYPERDRIVE',id:AUDIT}],
  },'offline canonical production config differs from explicit contract');
  return hash(Buffer.from(JSON.stringify(config)));
}
const byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
// Do NOT accept arbitrary fields just because they came from the compiler.
// The byte pin is minted only after checking against independently specified
// binding values and metadata semantics. It is an offline candidate pin only.
export function assertOfflineCanonicalMetadata(m,sourceSha){
  assert.match(sourceSha,SHA);
  assert.ok(m&&typeof m==='object'&&!Array.isArray(m));
  const allowed=['main_module','bindings','compatibility_date','compatibility_flags','keep_bindings','logpush','observability','annotations','tail_consumers'];
  assert.ok(Object.keys(m).every(k=>allowed.includes(k)),'unexpected actual metadata field');
  assert.equal(m.main_module,'canonical-protected.js');
  assert.equal(m.compatibility_date,'2026-08-21');
  exact(m.compatibility_flags,['nodejs_compat']);
  assert.ok(Array.isArray(m.bindings));
  exact([...m.bindings].sort(byName),[
    {type:'plain_text',name:'APPBASIS_BASE_URL',text:ORIGIN},
    {type:'plain_text',name:'APPBASIS_BUILD_SHA',text:sourceSha},
    {type:'hyperdrive',name:'HYPERDRIVE',id:HYPERDRIVE},
    {type:'hyperdrive',name:'SECURITY_LOG_HYPERDRIVE',id:AUDIT},
  ],'unexpected actual public bindings');
  // Wrangler may additionally preserve existing secret kinds for versions
  // upload. No secret payload is permitted; keep_vars must retain both kinds.
  const k=m.keep_bindings;
  assert.ok(Array.isArray(k)&&new Set(k).size===k.length&&
    k.includes('plain_text')&&k.includes('json')&&
    k.every(x=>['plain_text','json','secret_text','secret_key'].includes(x)),
    'unexpected keep_bindings policy');
  if(Object.hasOwn(m,'logpush'))assert.equal(m.logpush,false);
  if(Object.hasOwn(m,'observability'))exact(m.observability,{enabled:false});
  if(Object.hasOwn(m,'annotations'))exact(m.annotations,{});
  if(Object.hasOwn(m,'tail_consumers'))exact(m.tail_consumers,[]);
  return true;
}
