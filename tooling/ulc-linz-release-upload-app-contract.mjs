/** N4.4c: independent semantic fence for the actual app's OFFLINE public upload.
 * No permissions, provider calls, signing or production metadata approval. */
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const exact=(actual,expected,message)=>assert.ok(isDeepStrictEqual(actual,expected),message||'unexpected metadata value');
import {createHash} from 'node:crypto';
import {assertPublicPackageDependencies} from './ulc-linz-release-upload-artifact.mjs';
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
// Construct the independent public inventory from the checked-out manifest
// and direct installed package manifests, never from Wrangler's upload bytes.
// Wrangler skips workspace dependencies. Reject any other non-exact version
// spec rather than silently filtering a dependency or accepting mutable ranges.
export function expectedOfflinePackageDependencies(manifest,readInstalled){
  assert.equal(manifest?.name,'@appbasis/app-ulc-linz','wrong application manifest');
  const result=[],seen=new Set();
  for(const group of ['dependencies','devDependencies']){
    const deps=manifest[group];
    assert.ok(deps&&typeof deps==='object'&&!Array.isArray(deps),'missing dependency group');
    for(const [name,version] of Object.entries(deps)){
      assert.ok(!seen.has(name),'ambiguous dependency declaration');seen.add(name);
      if(version==='workspace:*'){
        assert.ok(/^@appbasis\/[a-z0-9][a-z0-9-]*$/.test(name)&&!/\s/.test(name),'unexpected workspace dependency');
        continue;
      }
      // Validate before passing a name to the filesystem reader.
      assertPublicPackageDependencies([{name,packageJsonVersion:version,installedVersion:version}]);
      const installed=readInstalled(name);
      assert.ok(installed?.name===name&&installed.version===version,'installed dependency differs from exact manifest pin');
      result.push({name,packageJsonVersion:version,installedVersion:installed.version});
    }
  }
  assertPublicPackageDependencies(result);
  return result.sort(byName);
}
// Do NOT accept arbitrary fields just because they came from the compiler.
// The byte pin is minted only after checking against independently specified
// binding values and metadata semantics. It is an offline candidate pin only.
export function assertOfflineCanonicalMetadata(m,sourceSha,expectedDependencies){
  assert.match(sourceSha,SHA);
  assert.ok(m&&typeof m==='object'&&!Array.isArray(m));
  const allowed=['main_module','bindings','compatibility_date','compatibility_flags','keep_bindings','annotations','tail_consumers','package_dependencies'];
  const unknown=Object.keys(m).filter(k=>!allowed.includes(k));
  assert.equal(unknown.length,0,'unexpected actual metadata field count');
  assertPublicPackageDependencies(expectedDependencies);
  assertPublicPackageDependencies(m.package_dependencies);
  exact([...m.package_dependencies].sort(byName),[...expectedDependencies].sort(byName),'unexpected actual public package dependency inventory');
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
  // Pinned versions-upload always retains both secret kinds in addition to
  // keep_vars. No secret payload is permitted; retention metadata is exact.
  assert.ok(Array.isArray(m.keep_bindings),'missing keep_bindings policy');
  exact([...m.keep_bindings].sort(),['json','plain_text','secret_key','secret_text'],'unexpected keep_bindings policy');
  exact(m.annotations,{});
  if(Object.hasOwn(m,'tail_consumers'))exact(m.tail_consumers,[]);
  return true;
}

