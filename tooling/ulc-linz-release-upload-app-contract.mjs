/** N4.4c: independent semantic fence for the actual app's OFFLINE public upload.
 * No permissions, provider calls, signing or production metadata approval. */
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const exact=(actual,expected,message)=>assert.ok(isDeepStrictEqual(actual,expected),message||'unexpected metadata value');
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {dirname,join,relative,isAbsolute} from 'node:path';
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
// Wrangler 4.121.0 uses CommonJS resolution (package.json export first,
// entrypoint second) and reads the NEAREST package.json above that result.
// In particular an installed ESM-only package or an entrypoint under a
// type-only subpackage.json can be absent from instrumentation. Merely
// reading node_modules/<name>/package.json does not model this behavior.
// Always verify that direct installed manifest independently, and only omit
// an entry for a locally proven resolver miss, never because emitted metadata
// is missing it. No arbitrary ranges, aliases or escaping package roots.
export function readOfflineWranglerDependency(projectRoot,name,version){
  assertPublicPackageDependencies([{name,packageJsonVersion:version,installedVersion:version}]);
  const pkgRoot=realpathSync(join(projectRoot,'node_modules',name));
  const readManifest=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
  const direct=readManifest(join(pkgRoot,'package.json'));
  assert.ok(direct?.name===name&&direct.version===version,'installed dependency differs from exact manifest pin');
  const require=createRequire(join(projectRoot,'package.json'));
  const resolveRequest=request=>{
    try{return require.resolve(request,{paths:[projectRoot]});}
    catch(e){
      if(e?.code==='MODULE_NOT_FOUND'||e?.code==='ERR_PACKAGE_PATH_NOT_EXPORTED')return null;
      throw e;
    }
  };
  const entry=resolveRequest(name+'/package.json')??resolveRequest(name);
  if(entry===null)return {name,version,wranglerVersion:null,resolution:'unresolvable'};
  const contains=path=>{
    const rel=relative(pkgRoot,path);
    return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../')&&!rel.startsWith('..\\'));
  };
  let dir=dirname(realpathSync(entry));
  assert.ok(contains(dir),'resolved dependency escaped its direct installed package');
  while(contains(dir)){
    const candidate=join(dir,'package.json');
    let file=false;
    try{file=statSync(candidate).isFile();}
    catch(e){if(e?.code!=='ENOENT'&&e?.code!=='ENOTDIR')throw e;}
    if(file){
      assert.ok(contains(realpathSync(candidate)),'resolved package manifest escaped its installed package');
      const manifest=readManifest(candidate);
      assert.ok(manifest&&typeof manifest==='object'&&!Array.isArray(manifest),'invalid resolved dependency manifest');
      // Wrangler's collector skips when nearest package.json has no version,
      // e.g. nested {"type":"module"}. Never treat malformed or different
      // versions, aliases or bundled-version override as a permissible miss.
      if(dir!==pkgRoot&&!Object.hasOwn(manifest,'version')&&
        (!Object.hasOwn(manifest,'name')||manifest.name===name)&&!Object.hasOwn(manifest,'bundledVersions'))
        return {name,version,wranglerVersion:null,resolution:'versionless-subpackage'};
      assert.ok(manifest.name===name&&manifest.version===version&&!Object.hasOwn(manifest,'bundledVersions'),
        'resolved dependency differs from exact manifest pin');
      return {name,version,wranglerVersion:version,resolution:'resolved'};
    }
    const parent=dirname(dir);if(parent===dir)break;dir=parent;
  }
  throw Error('offline dependency resolution stopped: no package manifest inside direct installation');
}
// Derive exact expected rows and the bounded explanation of omission before
// compiling; neither is derived from the serialized upload.
export function expectedOfflineDependencyInventory(manifest,readInstalled){
  assert.equal(manifest?.name,'@appbasis/app-ulc-linz','wrong application manifest');
  const rows=[],omitted=[],seen=new Set();
  for(const group of ['dependencies','devDependencies']){
    const deps=manifest[group];
    assert.ok(deps&&typeof deps==='object'&&!Array.isArray(deps),'missing dependency group');
    for(const [name,version] of Object.entries(deps)){
      assert.ok(!seen.has(name),'ambiguous dependency declaration');seen.add(name);
      if(version==='workspace:*'){
        assert.ok(/^@appbasis\/[a-z0-9][a-z0-9-]*$/.test(name)&&!/\s/.test(name),'unexpected workspace dependency');
        continue;
      }
      assertPublicPackageDependencies([{name,packageJsonVersion:version,installedVersion:version}]);
      const installed=readInstalled(name,version);
      assert.ok(installed?.name===name&&installed.version===version,'installed dependency differs from exact manifest pin');
      if(installed.wranglerVersion===null&&['unresolvable','versionless-subpackage'].includes(installed.resolution)){
        omitted.push({name,reason:installed.resolution});continue;
      }
      assert.ok(installed.wranglerVersion===version&&installed.resolution==='resolved','unexpected dependency resolution result');
      rows.push({name,packageJsonVersion:version,installedVersion:version});
    }
  }
  assertPublicPackageDependencies(rows);
  return {rows:rows.sort(byName),omitted:omitted.sort(byName)};
}
export function expectedOfflinePackageDependencies(manifest,readInstalled){
  return expectedOfflineDependencyInventory(manifest,readInstalled).rows;
}
// Do NOT accept arbitrary fields just because they came from the compiler.
// The byte pin is minted only after checking against independently specified
// binding values and metadata semantics. It is an offline candidate pin only.
export function assertOfflineCanonicalMetadata(m,sourceSha,expectedDependencies,expectedAnnotations={}){
  assert.match(sourceSha,SHA);
  assert.ok(m&&typeof m==='object'&&!Array.isArray(m));
  const allowed=['main_module','bindings','compatibility_date','compatibility_flags','keep_bindings','annotations','tail_consumers','package_dependencies'];
  const unknown=Object.keys(m).filter(k=>!allowed.includes(k));
  assert.equal(unknown.length,0,'unexpected actual metadata field count');
  assertPublicPackageDependencies(expectedDependencies);
  assertPublicPackageDependencies(m.package_dependencies);
  const actual=[...m.package_dependencies].sort(byName),expected=[...expectedDependencies].sort(byName);
  // Only print independently declared public names and mismatch counts, no
  // unknown actual package names/values or serialized metadata.
  const seen=new Map(actual.map(d=>[d.name,d]));
  const expectedNames=new Set(expected.map(d=>d.name));
  const missing=expected.filter(d=>!seen.has(d.name)).map(d=>d.name);
  const mismatch=expected.filter(d=>seen.has(d.name)&&!isDeepStrictEqual(seen.get(d.name),d)).map(d=>d.name);
  const extra=actual.filter(d=>!expectedNames.has(d.name)).length;
  assert.ok(isDeepStrictEqual(actual,expected),'unexpected actual public package dependency inventory: '+JSON.stringify({
    expectedCount:expected.length,actualCount:actual.length,missing,mismatch,extra}));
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
  exact(m.annotations,expectedAnnotations);
  if(Object.hasOwn(m,'tail_consumers'))exact(m.tail_consumers,[]);
  return true;
}

