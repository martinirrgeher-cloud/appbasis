import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {capturePublicUpload,inspectPublicUpload,replayPublicUpload} from './ulc-linz-release-upload-artifact.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const meta={main_module:'main.js',bindings:[{type:'plain_text',name:'APPBASIS_BUILD_SHA',text:'a'.repeat(40)},{type:'hyperdrive',name:'HYPERDRIVE',id:'1'.repeat(32)}],compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat']};
const metadata=Buffer.from(JSON.stringify(meta));
const approved={sourceSha:'a'.repeat(40),treeSha:'b'.repeat(40),targetSha256:'c'.repeat(64),metadataSha256:hash(metadata)};
const js=Buffer.from('export default {fetch(){return new Response("ok")}};\r\n'),wasm=Buffer.from([0,97,115,109,1,0,0,0]),map=Buffer.from('{"version":3}');
const parts=[{name:'metadata',filename:null,type:null,bytes:metadata},{name:'main.js',filename:'main.js',type:'application/javascript+module',bytes:js},{name:'module.wasm',filename:'module.wasm',type:'application/wasm',bytes:wasm},{name:'main.js.map',filename:'main.js.map',type:'application/json',bytes:map}];
function multipart(ps=parts,boundary='fixture_123'){
  const chunks=[];for(const p of ps){chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"${p.filename===null?'':`; filename="${p.filename}"`}\r\n${p.type===null?'':`Content-Type: ${p.type}\r\n`}\r\n`),p.bytes,Buffer.from('\r\n'));}chunks.push(Buffer.from(`--${boundary}--\r\n`));return Buffer.concat(chunks);
}
test('N4.4b capture and replay binds every exact module and public metadata byte; no compiler or network',async()=>{
  const artifact=capturePublicUpload(multipart(),approved),digest=hash(artifact);
  assert.deepEqual(capturePublicUpload(multipart(parts,'other_boundary'),approved),artifact);
  const checked=inspectPublicUpload(artifact,approved,digest);assert.deepEqual(checked.parts.map(x=>x.bytes),parts.map(x=>x.bytes));
  assert.equal(checked.allowsRelease,false);assert.equal(checked.signatureVerified,false);
  const replay=await replayPublicUpload({artifact,approved,expectedSha256:digest});
  assert.deepEqual(capturePublicUpload(replay.body,approved),artifact);assert.equal(replay.publicPartParity,true);assert.equal(replay.providerUploadVerified,false);assert.equal(replay.deploymentAuthorized,false);
  // The actual body bytes are replayed into the independent platform parser, not merely a JS-directory hash.
  const f=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':replay.contentType},body:replay.body}).formData();
  assert.deepEqual([...f.keys()],parts.map(p=>p.name));for(const p of parts){const value=f.get(p.name);assert.deepEqual(typeof value==='string'?Buffer.from(value):Buffer.from(await value.arrayBuffer()),p.bytes);}
});
test('N4.4b refuses mutation of any code, WASM, map, metadata or identity',()=>{
 const raw=capturePublicUpload(multipart(),approved),digest=hash(raw);
 for(const field of ['sourceSha','treeSha','targetSha256','metadataSha256'])assert.throws(()=>inspectPublicUpload(raw,{...approved,[field]:'d'.repeat(approved[field].length)},digest),/STOP/);
 for(const ps of [parts.slice(0,-1),parts.map((p,i)=>i===1?{...p,bytes:Buffer.from('bad')}:p),parts.map((p,i)=>i===2?{...p,bytes:Buffer.from([1,2,3])}:p),parts.map((p,i)=>i===3?{...p,bytes:Buffer.from('{}')}:p)]){
   const drift=capturePublicUpload(multipart(ps),approved);assert.notEqual(hash(drift),digest);assert.throws(()=>inspectPublicUpload(drift,approved,digest),/STOP/);
 }
 const bad=Buffer.from(raw);bad[bad.length-1]^=1;assert.throws(()=>inspectPublicUpload(bad,approved,digest),/STOP/);assert.throws(()=>inspectPublicUpload(bad,approved,hash(bad)),/STOP/);
});
test('N4.4b rejects malformed/ambiguous multipart and nonpublic metadata even with matching candidate digest',()=>{
 for(const ps of [[...parts,parts[1]],parts.filter((p,i)=>i!==1),parts.map((p,i)=>i===1?{...p,filename:'../main.js'}:p),parts.map((p,i)=>i===2?{...p,type:'unknown/type'}:p)])assert.throws(()=>capturePublicUpload(multipart(ps),approved),/STOP/);
 for(const bad of [Buffer.concat([multipart(),Buffer.from('garbage')]),multipart().subarray(0,-15),Buffer.from('not multipart')])assert.throws(()=>capturePublicUpload(bad,approved),/STOP/);
 for(const m of [{...meta,bindings:[{type:'secret_text',name:'BETTER_AUTH_SECRET',text:'synthetic'}]},{...meta,bindings:[{type:'plain_text',name:'DATABASE_URL',text:'synthetic'}]},{...meta,unknown:'synthetic'},{...meta,bindings:[meta.bindings[0],meta.bindings[0]]}]){
   const bytes=Buffer.from(JSON.stringify(m));assert.throws(()=>capturePublicUpload(multipart([{...parts[0],bytes},...parts.slice(1)]),{...approved,metadataSha256:hash(bytes)}),/STOP/);
 }
 const duplicate=Buffer.from('{"main_module":"bad.js",'+metadata.toString().slice(1));assert.throws(()=>capturePublicUpload(multipart([{...parts[0],bytes:duplicate},...parts.slice(1)]),{...approved,metadataSha256:hash(duplicate)}),/STOP/);
});

test('N4.4b P2 preserves filename-less JSON MIME and all accepted metadata filename/MIME combinations',async()=>{
 for(const filename of [null,'metadata.json','metadata','blob'])for(const type of ['application/json','text/plain']){
   const ps=[{...parts[0],filename,type},...parts.slice(1)];
   const artifact=capturePublicUpload(multipart(ps),approved),digest=hash(artifact);
   const replay=await replayPublicUpload({artifact,approved,expectedSha256:digest});
   const roundtrip=inspectPublicUpload(capturePublicUpload(replay.body,approved),approved,digest);
   assert.deepEqual(roundtrip.parts[0],{...ps[0]});
   const decoded=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':replay.contentType},body:replay.body}).formData();
   const observed=decoded.get('metadata');
   if(filename===null){assert.equal(typeof observed,'string');assert.deepEqual(Buffer.from(observed),metadata);}
   else{assert.equal(observed.name,filename);assert.equal(observed.type,type);assert.deepEqual(Buffer.from(await observed.arrayBuffer()),metadata);}
   assert.equal(replay.publicPartParity,true);assert.equal(replay.providerUploadVerified,false);
 }
});

test('N4.4b binary serialization retains nested module paths, MIME, CRLF and boundary-like payload bytes',async()=>{
 const binary=Buffer.concat([Buffer.from([0,255,1,13,10]),Buffer.from('--fixture_123\r\n--not-the-real-boundary\r\n'),Buffer.from([0,254,13,10])]);
 const extra={name:'assets/nested/module.bin',filename:'assets/nested/module.bin',type:'application/octet-stream',bytes:binary};
 const ps=[...parts,extra],artifact=capturePublicUpload(multipart(ps,'actual_fixture_boundary'),approved),digest=hash(artifact);
 const replay=await replayPublicUpload({artifact,approved,expectedSha256:digest});
 const recaptured=inspectPublicUpload(capturePublicUpload(replay.body,approved),approved,digest);
 assert.deepEqual(recaptured.parts.at(-1),extra);
 const decoded=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':replay.contentType},body:replay.body}).formData();
 const file=decoded.get(extra.name);assert.equal(file.type,extra.type);assert.deepEqual(Buffer.from(await file.arrayBuffer()),binary);
});
test('N4.4b rejects hidden non-ASCII header prefixes, injected header lines and invalid filename variants',()=>{
 const raw=multipart(),prefix=raw.indexOf('Content-Disposition:');
 const bom=Buffer.concat([raw.subarray(0,prefix),Buffer.from([0xef,0xbb,0xbf]),raw.subarray(prefix)]);
 assert.throws(()=>capturePublicUpload(bom,approved),/STOP/);
 const bad=Buffer.from(raw.toString('latin1').replace('Content-Disposition: form-data; name="metadata"','Content-Disposition: form-data; name="metadata"\r\nX-Injected: yes'),'latin1');
 assert.throws(()=>capturePublicUpload(bad,approved),/STOP/);
 for(const filename of ['a\r\nContent-Type: text/plain','../../metadata.json','wrong.json'])assert.throws(()=>capturePublicUpload(multipart([{...parts[0],filename,type:'application/json'},...parts.slice(1)]),approved),/STOP/);
});

import {offlineCanonicalInputs,assertOfflineCanonicalConfig,assertOfflineCanonicalMetadata,expectedOfflinePackageDependencies,expectedOfflineDependencyInventory,readOfflineWranglerDependency} from './ulc-linz-release-upload-app-contract.mjs';
test('N4.4c independent offline canonical app metadata/config fence rejects semantic drift',()=>{
  const sha='a'.repeat(40), origin='https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev';
  const cfg={$schema:'./node_modules/wrangler/config-schema.json',name:'appbasis-ulc-linz-production',main:'./worker/canonical-protected.ts',
    compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat'],workers_dev:true,preview_urls:false,keep_vars:true,
    vars:{APPBASIS_BASE_URL:origin,APPBASIS_BUILD_SHA:sha},
    hyperdrive:[{binding:'HYPERDRIVE',id:'1'.repeat(32)},{binding:'SECURITY_LOG_HYPERDRIVE',id:'2'.repeat(32)}]};
  assert.match(assertOfflineCanonicalConfig(cfg,sha),/^[a-f0-9]{64}$/);
  const inputs=offlineCanonicalInputs(sha);
  assert.equal(new Set([...inputs.productionBindings,...inputs.stageBindings].filter(x=>x.type==='hyperdrive').map(x=>x.id)).size,4);
  assert.ok([...inputs.productionBindings,...inputs.stageBindings].filter(x=>x.type==='secret_text').every(x=>Object.keys(x).length===2));
  for(const delta of [{name:'other'},{main:'./worker/index.ts'},{keep_vars:false},{routes:[]},{vars:{...cfg.vars,EXTRA:'x'}},{hyperdrive:cfg.hyperdrive.slice(0,1)}])
    assert.throws(()=>assertOfflineCanonicalConfig({...cfg,...delta},sha));
  const dependencies=expectedOfflinePackageDependencies({
    name:'@appbasis/app-ulc-linz',dependencies:{'@appbasis/identity':'workspace:*',hono:'4.13.1'},
    devDependencies:{'@types/node':'24.13.3',typescript:'5.9.3',vitest:'4.1.10'}},
    (name,version)=>({name,version,wranglerVersion:version,resolution:'resolved'}));
  const m={main_module:'canonical-protected.js',compatibility_date:cfg.compatibility_date,compatibility_flags:cfg.compatibility_flags,
    keep_bindings:['plain_text','json','secret_text','secret_key'],annotations:{},package_dependencies:dependencies,
    bindings:[{type:'plain_text',name:'APPBASIS_BASE_URL',text:origin},{type:'plain_text',name:'APPBASIS_BUILD_SHA',text:sha},
      {type:'hyperdrive',name:'HYPERDRIVE',id:'1'.repeat(32)},{type:'hyperdrive',name:'SECURITY_LOG_HYPERDRIVE',id:'2'.repeat(32)}]};
  assert.equal(assertOfflineCanonicalMetadata(m,sha,dependencies),true);
  assert.equal(assertOfflineCanonicalMetadata({...m,bindings:[...m.bindings].reverse(),package_dependencies:[...dependencies].reverse()},sha,dependencies),true);
  for(const delta of [{main_module:'index.js'},{compatibility_date:'2026-08-20'},{compatibility_flags:[]},{keep_bindings:['secret_text']},
    {keep_bindings:[...m.keep_bindings,'unknown']},{keep_bindings:m.keep_bindings.slice(0,3)},{keep_bindings:[...m.keep_bindings,'secret_key']},{bindings:m.bindings.slice(0,3)},{bindings:[...m.bindings,m.bindings[0]]},
    {bindings:m.bindings.map((b,i)=>i===2?{...b,id:'9'.repeat(32)}:b)},{bindings:m.bindings.map((b,i)=>i===1?{...b,text:'b'.repeat(40)}:b)},
    {bindings:[...m.bindings,{name:'BETTER_AUTH_SECRET',type:'secret_text',text:'not-allowed'}]},
    {observability:{enabled:true}},{annotations:{extra:'x'}},{annotations:undefined},{unknown:true},
    {package_dependencies:undefined},{package_dependencies:dependencies.slice(1)},{package_dependencies:[...dependencies,dependencies[0]]},
    {package_dependencies:dependencies.map((d,i)=>i===0?{...d,installedVersion:'0.0.1'}:d)},
    {package_dependencies:dependencies.map((d,i)=>i===0?{...d,installedVersion:'0.0.1',packageJsonVersion:'0.0.1'}:d)},
    {package_dependencies:[...dependencies,{name:'extra',packageJsonVersion:'1.0.0',installedVersion:'1.0.0'}]}])
    assert.throws(()=>assertOfflineCanonicalMetadata({...m,...delta},sha,dependencies));
});



test('N4.4c independent dependency inventory fails closed for missing/unpinned/ambiguous installed manifests',()=>{
  const base={name:'@appbasis/app-ulc-linz',dependencies:{hono:'4.13.1','@appbasis/identity':'workspace:*'},devDependencies:{}};
  const read=name=>({name,version:'4.13.1',wranglerVersion:'4.13.1',resolution:'resolved'});
  assert.deepEqual(expectedOfflinePackageDependencies(base,read),[{name:'hono',packageJsonVersion:'4.13.1',installedVersion:'4.13.1'}]);
  for(const delta of [{name:'other'},{dependencies:{hono:'^4.13.1'}},{dependencies:{hono:'file:../hono'}},
    {dependencies:{hono:'4.13.1','../unsafe':'1.0.0'}},{dependencies:{'other':'workspace:*'}},
    {devDependencies:{hono:'4.13.1'}},{dependencies:{}},{devDependencies:null}])
    assert.throws(()=>expectedOfflinePackageDependencies({...base,...delta},read));
  for(const bad of [()=>null,()=>({name:'other',version:'4.13.1'}),()=>({name:'hono',version:'4.13.2'}),()=>({name:'hono',version:'4.13.1',wranglerVersion:null,resolution:'unverified'}),()=>({name:'hono',version:'4.13.1',wranglerVersion:'4.13.2',resolution:'resolved'}),()=>{throw Error('missing');}])
    assert.throws(()=>expectedOfflinePackageDependencies(base,bad));
});

test('N4.4c public dependency metadata is byte-bound and schema-checked even with a matching fresh candidate pin',async()=>{
  const row={name:'hono',packageJsonVersion:'4.13.1',installedVersion:'4.13.1'};
  const pack=rows=>{
    const bytes=Buffer.from(JSON.stringify({...meta,package_dependencies:rows}));
    return {raw:multipart([{...parts[0],bytes},...parts.slice(1)]),pin:{...approved,metadataSha256:hash(bytes)},bytes};
  };
  const good=pack([row]),artifact=capturePublicUpload(good.raw,good.pin),digest=hash(artifact);
  const replay=await replayPublicUpload({artifact,approved:good.pin,expectedSha256:digest});
  assert.deepEqual(capturePublicUpload(replay.body,good.pin),artifact);
  assert.deepEqual(inspectPublicUpload(artifact,good.pin,digest).parts[0].bytes,good.bytes);
  const drift=pack([{...row,packageJsonVersion:'4.13.2',installedVersion:'4.13.2'}]);
  assert.throws(()=>capturePublicUpload(drift.raw,good.pin),/STOP/);
  assert.throws(()=>inspectPublicUpload(capturePublicUpload(drift.raw,drift.pin),drift.pin,digest),/STOP/);
  for(const rows of [null,{},[],[row,row],[{...row,installedVersion:'4.13.2'}],
    [{...row,packageJsonVersion:'^4.13.1'}],[{...row,name:'../unsafe'}],
    [{...row,name:'https://example.invalid/package'}],[{...row,secret:'synthetic'}],
    [{...row,installedVersion:'4.13.1\n'}],[{...row,name:'hono\n'}],
    [{...row,packageJsonVersion:'4.13.1\n',installedVersion:'4.13.1\n'}],Array.from({length:201},(_,i)=>({...row,name:'pkg'+i}))]){
    const bad=pack(rows);assert.throws(()=>capturePublicUpload(bad.raw,bad.pin),/STOP/);
  }
});


test('N4.4c independent Wrangler 4.121.0 package resolution matches real Node export and nearest-manifest behavior',()=>{
  const root=mkdtempSync(join(tmpdir(),'ulc-dep-resolution-'));
  const put=(file,data)=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,typeof data==='string'?data:JSON.stringify(data));};
  const version='1.2.3',manifest={name:'@appbasis/app-ulc-linz',
    dependencies:{'public-pkg':version,'nested-type-only':version,'import-only':version,'fallback-pkg':version},
    devDependencies:{'@types/direct':version}};
  const pkg=(name,extra)=>{const dir=join(root,'node_modules',name);put(join(dir,'package.json'),{name,version,...extra});return dir;};
  try{
    put(join(root,'package.json'),manifest);
    pkg('public-pkg',{exports:{'./package.json':'./package.json'}});
    pkg('@types/direct',{types:'index.d.ts'});
    const nested=pkg('nested-type-only',{exports:{'.':{require:'./dist/cjs/index.cjs'}}});
    put(join(nested,'dist/cjs/index.cjs'),'module.exports = {};');
    put(join(nested,'dist/cjs/package.json'),{type:'commonjs'});
    const esm=pkg('import-only',{type:'module',exports:{'.':{import:'./index.js'}}});
    put(join(esm,'index.js'),'export default {};');
    const fallback=pkg('fallback-pkg',{exports:{'.':'./dist/index.cjs'}});
    put(join(fallback,'dist/index.cjs'),'module.exports = {};');
    const read=(name,v)=>readOfflineWranglerDependency(root,name,v);
    const inventory=expectedOfflineDependencyInventory(manifest,read);
    assert.deepEqual(inventory.rows.map(d=>d.name),['@types/direct','fallback-pkg','public-pkg']);
    assert.deepEqual(inventory.omitted,[{name:'import-only',reason:'unresolvable'},{name:'nested-type-only',reason:'versionless-subpackage'}]);
    assert.deepEqual(expectedOfflineDependencyInventory(manifest,read),inventory);
    assert.throws(()=>read('public-pkg','1.2.4'));
    assert.throws(()=>read('missing','1.2.3'));
    // A nested version override or a malformed manifest must stop, not omit.
    put(join(nested,'dist/cjs/package.json'),{name:'nested-type-only',version:'9.9.9'});
    assert.throws(()=>read('nested-type-only',version));
    put(join(nested,'dist/cjs/package.json'),'{bad');
    assert.throws(()=>read('nested-type-only',version));
    const escape=pkg('escape-pkg',{exports:{'.':'./index.cjs'}});
    const elsewhere=join(root,'elsewhere/index.cjs');
    put(elsewhere,'module.exports = {};');
    symlinkSync(elsewhere,join(escape,'index.cjs'));
    assert.throws(()=>read('escape-pkg',version));
  }finally{rmSync(root,{recursive:true,force:true});}
});

import {admitProductionPublicUpload,buildSyntheticProductionUpload,verifySyntheticProductionUpload} from './ulc-linz-release-upload-artifact.mjs';
const synth='ulc-n44d-synthetic-'+'a'.repeat(64);
const prodSource='1'.repeat(40),prodTree='2'.repeat(40);
const prodDeps=[{name:'typescript',packageJsonVersion:'5.9.3',installedVersion:'5.9.3'}];
const prodOrigin='https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev';
const prodConfig={$schema:'./node_modules/wrangler/config-schema.json',name:'appbasis-ulc-linz-production',main:'./worker/canonical-protected.ts',
  compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat'],workers_dev:true,preview_urls:false,keep_vars:true,
  vars:{APPBASIS_BASE_URL:prodOrigin,APPBASIS_BUILD_SHA:prodSource},
  hyperdrive:[{binding:'HYPERDRIVE',id:'1'.repeat(32)},{binding:'SECURITY_LOG_HYPERDRIVE',id:'2'.repeat(32)}]};
const prodMeta={main_module:'canonical-protected.js',bindings:[
  {type:'plain_text',name:'APPBASIS_BASE_URL',text:prodOrigin},{type:'plain_text',name:'APPBASIS_BUILD_SHA',text:prodSource},
  {type:'hyperdrive',name:'HYPERDRIVE',id:'1'.repeat(32)},{type:'hyperdrive',name:'SECURITY_LOG_HYPERDRIVE',id:'2'.repeat(32)}],
  compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat'],keep_bindings:['plain_text','json','secret_text','secret_key'],
  annotations:{'workers/message':'Permanent Production-only reviewed '+prodSource,'workers/tag':'ulc-linz-permanent-production-only'},
  package_dependencies:prodDeps};
function productionFixture(m=prodMeta,{filename=null,type='text/plain',code=js}={}){
  const ps=[{name:'metadata',filename,type,bytes:Buffer.from(JSON.stringify(m))},
    {name:'canonical-protected.js',filename:'canonical-protected.js',type:'application/javascript+module',bytes:code},
    ...parts.slice(2)];
  const pin={sourceSha:prodSource,treeSha:prodTree,targetSha256:hash(Buffer.from(JSON.stringify(prodConfig))),metadataSha256:hash(ps[0].bytes)};
  const artifact=capturePublicUpload(multipart(ps),pin);
  return {artifact,policy:{...pin,workerArtifactSha256:hash(artifact),applicationHyperdriveId:'1'.repeat(32),
    securityLogHyperdriveId:'2'.repeat(32),packageDependencies:prodDeps},productionConfig:prodConfig,syntheticSecret:synth};
}
test('N4.4d independent production config and metadata admission blocks changed policy and freshly re-pinned semantic drift',()=>{
  const f=productionFixture();
  const ok=admitProductionPublicUpload(f);
  assert.equal(ok.publicMetadataMatchesPolicy,true);assert.equal(ok.policyAuthenticated,false);
  assert.equal(ok.signatureVerified,false);assert.equal(ok.allowsRelease,false);
  for(const field of ['sourceSha','treeSha','targetSha256','metadataSha256','workerArtifactSha256','applicationHyperdriveId','securityLogHyperdriveId'])
    assert.throws(()=>admitProductionPublicUpload({...f,policy:{...f.policy,[field]:'f'.repeat(f.policy[field].length)}}),/STOP/);
  for(const config of [{...prodConfig,workers_dev:false},{...prodConfig,vars:{...prodConfig.vars,EXTRA:'x'}},
    {...prodConfig,hyperdrive:[...prodConfig.hyperdrive].reverse()},{...prodConfig,preview_urls:true},{...prodConfig,secrets:{required:['BETTER_AUTH_SECRET']}}])
    assert.throws(()=>admitProductionPublicUpload({...f,productionConfig:config}),/STOP/);
  for(const delta of [{compatibility_date:'2026-08-20'},{compatibility_flags:[]},{annotations:{}},
    {annotations:{...prodMeta.annotations,'workers/tag':'other'}},{annotations:{...prodMeta.annotations,'workers/alias':'x'}},
    {keep_bindings:['plain_text','json','secret_text']},{tail_consumers:[{service:'other'}]},{logpush:false},
    {bindings:prodMeta.bindings.slice(0,3)},{bindings:prodMeta.bindings.map((b,i)=>i===2?{...b,id:'9'.repeat(32)}:b)},
    {bindings:[...prodMeta.bindings,{type:'plain_text',name:'EXTRA',text:'x'}]},
    {package_dependencies:[{...prodDeps[0],packageJsonVersion:'5.9.4',installedVersion:'5.9.4'}]}]){
    const candidate=productionFixture({...prodMeta,...delta});
    assert.throws(()=>admitProductionPublicUpload(candidate),/STOP/);
  }
  assert.throws(()=>admitProductionPublicUpload({...f,policy:{...f.policy,packageDependencies:[{...prodDeps[0],installedVersion:'5.9.4'}]}}),/STOP/);
  assert.throws(()=>admitProductionPublicUpload({...f,policy:{...f.policy,allowsRelease:true}}),/STOP/);
});
test('N4.4d synthetic secret projection preserves exact public artifact including binary/maps and all metadata header variants',async()=>{
  for(const filename of [null,'metadata.json','metadata','blob'])for(const type of ['application/json','text/plain']){
    const f=productionFixture(prodMeta,{filename,type});
    const original=Buffer.from(f.artifact),request=buildSyntheticProductionUpload(f);
    try{
      assert.equal(request.publicPartParity,true);assert.equal(request.syntheticSecretProjectionVerified,true);
      assert.equal(request.providerUploadVerified,false);assert.equal(request.policyAuthenticated,false);assert.equal(request.allowsRelease,false);
      const verified=verifySyntheticProductionUpload({...f,body:request.body,contentType:request.contentType});
      assert.equal(verified.workerArtifactSha256,f.policy.workerArtifactSha256);
      const form=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':request.contentType},body:request.body}).formData();
      const value=form.get('metadata');
      const b=typeof value==='string'?Buffer.from(value):Buffer.from(await value.arrayBuffer());
      const m=JSON.parse(b),row=m.bindings.pop();
      assert.ok(row.name==='BETTER_AUTH_SECRET'&&row.type==='secret_text'&&row.text===synth);
      assert.deepEqual(m,prodMeta);
      assert.deepEqual(Buffer.from(await form.get('module.wasm').arrayBuffer()),wasm);
      assert.deepEqual(Buffer.from(await form.get('main.js.map').arrayBuffer()),map);
      assert.ok(f.artifact.equals(original));assert.ok(!f.artifact.includes(Buffer.from(synth)));
      if(filename!==null){assert.equal(value.name,filename);assert.equal(value.type,type);}
    }finally{request.body.fill(0);}
  }
});
test('N4.4d rejects tampered actual request, extra or relocated secret, MIME/filename and every part mutation',()=>{
  const f=productionFixture(),r=buildSyntheticProductionUpload(f);
  const verify=(body,contentType=r.contentType)=>verifySyntheticProductionUpload({...f,body,contentType});
  const mutate=(a,b)=>{const src=r.body.toString('latin1');assert.ok(src.includes(a));return Buffer.from(src.replace(a,b),'latin1');};
  try{
    for(const bad of [
      mutate(synth,'ulc-n44d-synthetic-'+'b'.repeat(64)),
      mutate('"name":"BETTER_AUTH_SECRET"','"name":"OTHER_SECRET"'),
      mutate('"type":"secret_text"','"type":"plain_text"'),
      mutate('"name":"BETTER_AUTH_SECRET"','"name":"BETTER_AUTH_SECRET","extra":true'),
      mutate('"workers/tag":"ulc-linz-permanent-production-only"','"workers/tag":"other"'),
      mutate('Content-Type: text/plain','Content-Type: application/json'),
      mutate('filename="canonical-protected.js"','filename="other.js"'),
      mutate('application/javascript+module','text/javascript'),
      mutate('export default','export const x'),
      mutate('{"version":3}','{"version":4}'),
      mutate('Content-Disposition: form-data; name="metadata"','Content-Disposition: form-data; name="metadata"\r\nX-Extra: x'),
      Buffer.concat([r.body,Buffer.from('trailing')]),r.body.subarray(0,-10),
    ])assert.throws(()=>verify(bad),/STOP/);
    const boundary=r.contentType.split('boundary=')[1];
    const secretRow={name:'BETTER_AUTH_SECRET',type:'secret_text',text:synth};
    const requestParts=[{name:'metadata',filename:null,type:'text/plain',bytes:Buffer.from(JSON.stringify({...prodMeta,bindings:[...prodMeta.bindings,secretRow]}))},
      {name:'canonical-protected.js',filename:'canonical-protected.js',type:'application/javascript+module',bytes:js},...parts.slice(2)];
    for(const bad of [requestParts.slice(0,-1),[...requestParts,requestParts[1]],
      [requestParts[1],requestParts[0],...requestParts.slice(2)],
      requestParts.map((p,i)=>i===0?{...p,bytes:Buffer.from(JSON.stringify({...prodMeta,bindings:[secretRow,...prodMeta.bindings]}))}:p),
      requestParts.map((p,i)=>i===0?{...p,bytes:Buffer.from(JSON.stringify({...prodMeta,bindings:[...prodMeta.bindings,secretRow,secretRow]}))}:p),
      requestParts.map((p,i)=>i===0?{...p,bytes:Buffer.from(JSON.stringify(prodMeta))}:p),
      requestParts.map((p,i)=>i===2?{...p,bytes:Buffer.from([1,2,3])}:p)])
      assert.throws(()=>verify(multipart(bad,boundary)),/STOP/);
    assert.throws(()=>verify(r.body,'multipart/form-data; boundary=other'),/STOP/);
    assert.throws(()=>verify(r.body,r.contentType+'; charset=utf-8'),/STOP/);
    for(const secret of ['', 'not-a-fixture',synth+'\n',null])assert.throws(()=>buildSyntheticProductionUpload({...f,syntheticSecret:secret}),/STOP/);
    assert.throws(()=>buildSyntheticProductionUpload(productionFixture(prodMeta,{code:Buffer.from(synth)})),/STOP/);
  }finally{r.body.fill(0);}
});
