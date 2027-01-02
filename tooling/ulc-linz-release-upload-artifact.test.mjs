import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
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

import {prepareSigningInputs,inspectSigningContext} from './ulc-linz-release-signing-inputs.mjs';
import {inspectPreparedSigningEvidence} from './ulc-linz-release-github-evidence.mjs';
import {canonicalLegacyTransitionSubject,LEGACY_TRANSITION_KIND} from './ulc-linz-release-transition-contract.mjs';

const signNow=Date.parse('2027-01-01T10:00:00.000Z');
const signAt=offset=>new Date(signNow+offset).toISOString();
function signingFixture(){
  const f=productionFixture(),schema={format:'pg-dump-schema-ddl-v1',shapeSha256:'a'.repeat(64),ownerAclDdlSha256:'b'.repeat(64)};
  const anchor={kind:LEGACY_TRANSITION_KIND,legacy:{deploymentId:11,statusId:12,runId:13,workflowId:14,jobId:15,sourceSha:'f'.repeat(40),
    activeWorkerVersion:'01234567-1234-1234-1234-0123456789ab',legacyPayloadSha256:'c'.repeat(64),legacyBundleDigest:'d'.repeat(64)},
    targetSha256:'e'.repeat(64),runtimeConfigSha256:'f'.repeat(64),databaseTargetSha256:'a'.repeat(64),schema,
    effectiveAclFormat:'ulc-release-effective-acl-v4',effectiveAclSha256:'b'.repeat(64)};
  const legacyAnchorBytes=canonicalLegacyTransitionSubject(anchor);
  const signer=(kind,runId)=>({identity:{workflowPath:'.github/workflows/'+kind+'.yml',controllerSha:'9'.repeat(40)},runId,
    rule:{workflowId:22,event:'workflow_dispatch',actor:'fixture-operator',jobs:[{name:'signer',steps:['Validate','Sign']}]},signingJob:'signer',signingJobKey:'signer_job',signingStep:'Sign'});
  const p={format:'ulc-n44e-signing-policy-v1',legacyAnchorSha256:hash(legacyAnchorBytes),legacyObservedAt:signAt(-4000),
    candidate:{sourceSha:f.policy.sourceSha,treeSha:f.policy.treeSha,workerArtifactSha256:f.policy.workerArtifactSha256,
      runtimeConfigSha256:anchor.runtimeConfigSha256,targetSha256:anchor.targetSha256,schema:{replayManifestSha256:'d'.repeat(64),contract:schema}},
    uploadPolicy:f.policy,legacySigner:signer('legacy',21),buildSigner:signer('build',22),buildIssuedAt:signAt(-2000),buildExpiresAt:signAt(30000),maxBuildAgeMs:60000};
  const policyBytes=Buffer.from(JSON.stringify(p));
  const inputs={policyBytes,expectedPolicySha256:hash(policyBytes),legacyAnchorBytes,artifact:f.artifact,productionConfig:f.productionConfig};
  const prepared=prepareSigningInputs({...inputs,now:signNow});
  const statement=x=>[{verificationResult:{statement:{_type:'https://in-toto.io/Statement/v1',predicateType:x.predicateType,subject:[{name:'fixture',digest:{sha256:x.subjectSha256}}],predicate:structuredClone(x.predicate)}}}];
  const repo={id:1331284462,full_name:'martinirrgeher-cloud/appbasis'};
  const recordsFor=(s,claimedAt)=>({run:{id:s.runId,workflow_id:s.rule.workflowId,event:s.rule.event,head_sha:s.identity.controllerSha,
    head_branch:'main',path:s.identity.workflowPath,repository:repo,head_repository:repo,actor:{login:s.rule.actor},run_attempt:1,
    status:'completed',conclusion:'success',created_at:signAt(-10000),updated_at:signAt(-1000)},
    inventory:{total_count:1,jobs:[{id:s.runId+100,name:'signer',run_id:s.runId,run_attempt:1,head_sha:s.identity.controllerSha,
      status:'completed',conclusion:'success',started_at:signAt(-9000),completed_at:signAt(-1000),steps:[
        {name:'Validate',number:1,status:'completed',conclusion:'success'},
        {name:'Sign',number:2,status:'completed',conclusion:'success',started_at:signAt(-5000),completed_at:claimedAt}]}]}});
  return {p,inputs,legacyResult:statement(prepared.legacy),buildResult:statement(prepared.build),
    records:{legacy:recordsFor(p.legacySigner,p.legacyObservedAt),build:recordsFor(p.buildSigner,p.buildIssuedAt)},now:signNow};
}
const repin=f=>{f.inputs.policyBytes=Buffer.from(JSON.stringify(f.p));f.inputs.expectedPolicySha256=hash(f.inputs.policyBytes);};
test('N4.4e policy binds exact legacy and public upload subjects, distinct targets and proposed signer context without authority',()=>{
  const f=signingFixture(),v=prepareSigningInputs({...f.inputs,now:f.now}),s=f.p.buildSigner;
  assert.equal(v.legacy.subjectSha256,hash(f.inputs.legacyAnchorBytes));
  assert.equal(v.build.subjectSha256,hash(f.inputs.artifact));
  assert.notEqual(v.publicUploadTargetSha256,v.build.predicate.targetSha256);
  assert.equal(v.policyAuthenticated,false);assert.equal(v.signatureVerified,false);assert.equal(v.allowsRelease,false);
  const environment={GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:s.rule.event,
    GITHUB_SHA:s.identity.controllerSha,GITHUB_WORKFLOW_SHA:s.identity.controllerSha,GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/'+s.identity.workflowPath+'@refs/heads/main',
    GITHUB_RUN_ID:String(s.runId),GITHUB_JOB:s.signingJobKey,GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR:s.rule.actor};
  assert.equal(inspectSigningContext({...f.inputs,kind:'build',environment}).contextMatchesPolicy,true);
  for(const field of Object.keys(environment))assert.throws(()=>inspectSigningContext({...f.inputs,kind:'build',environment:{...environment,[field]:'foreign'}}),/STOP/);
  assert.throws(()=>inspectSigningContext({...f.inputs,kind:'legacy',environment}),/STOP/);
});
test('N4.4e fail closed on changed bytes, re-pinned contradictory policy and invalid time/pins',()=>{
  for(const mutate of [
    f=>{f.inputs.expectedPolicySha256='1'.repeat(64);},
    f=>{f.inputs.artifact=Buffer.concat([f.inputs.artifact,Buffer.from('x')]);},
    f=>{f.inputs.legacyAnchorBytes=Buffer.concat([f.inputs.legacyAnchorBytes,Buffer.from(' ')]);},
    f=>{f.inputs.productionConfig={...f.inputs.productionConfig,preview_urls:true};},
    f=>{f.p.candidate.targetSha256='1'.repeat(64);repin(f);},
    f=>{f.p.candidate.runtimeConfigSha256='1'.repeat(64);repin(f);},
    f=>{f.p.candidate.sourceSha='1'.repeat(39)+'2';repin(f);},
    f=>{f.p.candidate.treeSha='1'.repeat(40);repin(f);},
    f=>{f.p.candidate.workerArtifactSha256='1'.repeat(64);repin(f);},
    f=>{f.p.uploadPolicy.metadataSha256='1'.repeat(64);repin(f);},
    f=>{f.p.legacyAnchorSha256='1'.repeat(64);repin(f);},
    f=>{f.p.buildSigner.rule.event='pull_request';repin(f);},
    f=>{f.p.buildSigner.signingStep='other';repin(f);},
    f=>{f.p.buildSigner.rule.jobs.push(f.p.buildSigner.rule.jobs[0]);repin(f);},
    f=>{f.p.buildExpiresAt=signAt(0);repin(f);},
    f=>{f.p.legacyObservedAt=signAt(-61000);repin(f);},
    f=>{f.p.buildIssuedAt=signAt(1);repin(f);},
    f=>{f.p.allowsRelease=true;repin(f);},
    f=>{f.inputs.policyBytes=Buffer.from(f.inputs.policyBytes.toString().replace('{"format":','{"format":"foreign","format":'));f.inputs.expectedPolicySha256=hash(f.inputs.policyBytes);},
  ]){const f=signingFixture();mutate(f);assert.throws(()=>prepareSigningInputs({...f.inputs,now:f.now}),/STOP/);}
});
test('N4.4e standalone signed-claim and signer REST fixtures bind exact predicates, jobs and times without authenticity',()=>{
  const ok=inspectPreparedSigningEvidence(signingFixture());
  assert.equal(ok.signatureVerified,false);assert.equal(ok.runEvidenceVerified,false);assert.equal(ok.latestLegacyLedgerVerified,false);
  assert.equal(ok.legacyRun.signingJobId,121);assert.equal(ok.buildRun.signingJobId,122);
  const pred=f=>f.buildResult[0].verificationResult.statement.predicate;
  for(const mutate of [
    f=>{pred(f).sourceSha='a'.repeat(40);},
    f=>{pred(f).treeSha='a'.repeat(40);},
    f=>{pred(f).schema.contract.shapeSha256='c'.repeat(64);},
    f=>{pred(f).runId++;},
    f=>{pred(f).issuedAt=signAt(-3000);},
    f=>{pred(f).expiresAt=signAt(20000);},
    f=>{f.legacyResult[0].verificationResult.statement.predicate.observedAt=signAt(-3000);},
    f=>{f.legacyResult[0].verificationResult.statement.predicateType=f.buildResult[0].verificationResult.statement.predicateType;},
    f=>{f.records.build.run.run_attempt=2;},
    f=>{f.records.legacy.run.workflow_id++;},
    f=>{f.records.build.run.head_sha='a'.repeat(40);},
    f=>{f.records.build.run.actor.login='other';},
    f=>{f.records.build.run.head_branch='feature';},
    f=>{f.records.build.run.conclusion='failure';},
    f=>{f.records.build.inventory.total_count++;},
    f=>{f.records.build.inventory.jobs[0].conclusion='failure';},
    f=>{f.records.build.inventory.jobs[0].steps.reverse();f.records.build.inventory.jobs[0].steps[0].number=1;f.records.build.inventory.jobs[0].steps[1].number=2;},
    f=>{f.records.build.inventory.jobs[0].steps[1].started_at=signAt(-1000);},
    f=>{f.records.build.inventory.jobs[0].steps[1].completed_at=signAt(-4000);},
    f=>{f.records.build.inventory.jobs[0].run_id++;},
    f=>{f.records.build.inventory.jobs.push({...f.records.build.inventory.jobs[0],name:'extra',id:999});f.records.build.inventory.total_count++;},
  ]){const f=signingFixture();mutate(f);assert.throws(()=>inspectPreparedSigningEvidence(f),/STOP/);}
});

import {readProvisionedSigningPolicy,inspectProvisionedSigningInputs,prepareProvisionedSigningInputs} from './ulc-linz-release-signing-provision.mjs';
import {syntheticProvisionFixture} from './ulc-linz-release-signing-provision.fixture.mjs';
function provisionFixture(kind='build'){
  const f=signingFixture(),s=syntheticProvisionFixture(f.p,kind,f.now,f.inputs.legacyAnchorBytes);
  return {...s,artifact:f.inputs.artifact,productionConfig:f.inputs.productionConfig,now:f.now,claims:f};
}
const mutateProvision=(f,which,mutate,repin=false)=>{
  const name='ULC_N4_SIGNING_'+which,p=JSON.parse(f.environment[name]);mutate(p);
  f.environment[name]=JSON.stringify(p);
  if(repin)f.environment[name+'_SHA256']=hash(f.environment[name]);
};
test('N4.4f independent intent and run-specific grant materialize exact v1 policy, bind both unsigned subjects and reuse N4.4e verification',()=>{
  for(const kind of ['legacy','build']){
    const f=provisionFixture(kind),v=inspectProvisionedSigningInputs(f),p=readProvisionedSigningPolicy(f.environment);
    assert.ok(p.policyBytes.equals(f.finalBytes));assert.equal(v.policySha256,hash(f.finalBytes));
    assert.equal(v.subjectSha256,kind==='legacy'?hash(f.legacyObservation.subjectBytes):hash(f.artifact));
    assert.equal(v.runId,f.claims.p[kind+'Signer'].runId);
    for(const flag of ['signatureVerified','runEvidenceVerified','policyAuthenticated','legacyObservationAuthenticated','allowsRelease','deploymentAuthorized'])assert.equal(v[flag],false);
    assert.equal(Object.hasOwn(v,'policyBytes'),false);assert.equal(Object.hasOwn(v,'environment'),false);
    const c=f.claims,readback=inspectPreparedSigningEvidence({...c,inputs:{...c.inputs,policyBytes:p.policyBytes,expectedPolicySha256:p.expectedPolicySha256}});
    assert.equal(readback.policySha256,v.policySha256);assert.equal(readback.runEvidenceVerified,false);
  }
});
test('N4.4f missing, altered, noncanonical or contradictory approval and stale or foreign signer context stop',()=>{
  for(const mutate of [
    f=>{delete f.environment.ULC_N4_SIGNING_INTENT;},
    f=>{delete f.environment.ULC_N4_SIGNING_INTENT_SHA256;},
    f=>{delete f.environment.ULC_N4_SIGNING_GRANT;},
    f=>{delete f.environment.ULC_N4_SIGNING_GRANT_SHA256;},
    f=>{delete f.environment.ULC_N4_SIGNING_KIND;},
    f=>{delete f.environment.ULC_N4_SIGNING_CONFIRMATION;},
    f=>{mutateProvision(f,'INTENT',p=>p.candidate.treeSha='d'.repeat(40));},
    f=>{mutateProvision(f,'INTENT',p=>p.candidate.treeSha='d'.repeat(40),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.buildRunId++,true);},
    f=>{mutateProvision(f,'GRANT',p=>p.legacyRunId++,true);},
    f=>{mutateProvision(f,'GRANT',p=>p.intentSha256='a'.repeat(64),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.finalPolicySha256='d'.repeat(64),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.approvedAt=signAt(1000),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.approvalExpiresAt=signAt(0),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.approvedAt=signAt(-5000),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.approvalExpiresAt=signAt(60000),true);},
    f=>{mutateProvision(f,'GRANT',p=>p.signatureVerified=true,true);},
    f=>{f.environment.ULC_N4_SIGNING_GRANT=f.environment.ULC_N4_SIGNING_GRANT.replace('{"format":','{"format":"foreign","format":');f.environment.ULC_N4_SIGNING_GRANT_SHA256=hash(f.environment.ULC_N4_SIGNING_GRANT);},
    f=>{f.environment.ULC_N4_SIGNING_INTENT='x'.repeat(48001);f.environment.ULC_N4_SIGNING_INTENT_SHA256=hash(f.environment.ULC_N4_SIGNING_INTENT);},
    f=>{f.now=signNow+10000;},
    f=>{f.now=signNow-2;},
    f=>{f.environment.GITHUB_RUN_ID='999';},
    f=>{f.environment.GITHUB_RUN_ATTEMPT='2';},
    f=>{f.environment.GITHUB_JOB='foreign';},
    f=>{f.environment.GITHUB_REF='refs/heads/feature';},
    f=>{f.environment.GITHUB_ACTOR='other';},
    f=>{f.environment.ULC_N4_SIGNING_KIND='legacy';},
    f=>{f.legacyObservation.predicate.observedAt=signAt(-3000);},
    f=>{f.legacyObservation.predicate.runId++;},
    f=>{f.legacyObservation.signatureVerified=true;},
    f=>{f.legacyObservation.subjectBytes=Buffer.concat([f.legacyObservation.subjectBytes,Buffer.from('x')]);},
    f=>{f.artifact=Buffer.concat([f.artifact,Buffer.from('x')]);},
    f=>{f.productionConfig={...f.productionConfig,preview_urls:true};},
  ]){const f=provisionFixture();mutate(f);assert.throws(()=>inspectProvisionedSigningInputs(f),/STOP/);}
});
test('N4.4f runtime adapter ignores caller policy/environment/clock and fails closed without protected host inputs',()=>{
  const f=provisionFixture(),prior=process.env.ULC_N4_SIGNING_CONFIRMATION;
  try{delete process.env.ULC_N4_SIGNING_CONFIRMATION;
    assert.throws(()=>prepareProvisionedSigningInputs(f),/STOP: DISPATCH/);
  }finally{if(prior!==undefined)process.env.ULC_N4_SIGNING_CONFIRMATION=prior;}
});

import {inspectSigningApprovalDelivery} from './ulc-linz-release-signing-approval.mjs';
import {readProtectedSigningApproval} from './ulc-linz-release-github-evidence.mjs';
import {syntheticApprovalFixture} from './ulc-linz-release-signing-approval.fixture.mjs';
function approvalFixture(kind='build',now=signNow){
  const f=signingFixture(),p=structuredClone(f.p),shift=now-signNow;
  for(const field of ['legacyObservedAt','buildIssuedAt','buildExpiresAt'])p[field]=new Date(Date.parse(p[field])+shift).toISOString();
  const provision=syntheticProvisionFixture(p,kind,now,f.inputs.legacyAnchorBytes),a=syntheticApprovalFixture(provision,p,now);
  return {...a,inputs:{legacyObservation:provision.legacyObservation,artifact:f.inputs.artifact,productionConfig:f.inputs.productionConfig},provision};
}
test('N4.4g exact owner approval, stable issue/comment receipt and both active run/job steps bind unchanged unsigned inputs',()=>{
  const results=[];
  for(const kind of ['legacy','build']){
    const f=approvalFixture(kind),v=inspectSigningApprovalDelivery(f),u=inspectProvisionedSigningInputs({...f.inputs,environment:f.provision.environment,now:f.now});
    assert.deepEqual(v.unsigned,u);
    assert.equal(v.receipt.policySha256,u.policySha256);
    assert.equal(v.receipt.commentId,12345679);
    for(const flag of ['approvalReadVerified','activeRunReadVerified','policyAuthenticated','signatureVerified','runEvidenceVerified','consumptionVerified','allowsRelease','deploymentAuthorized'])assert.equal(v[flag],false);
    assert.equal(inspectSigningApprovalDelivery(f).receiptSha256,v.receiptSha256); // idempotent read, NOT durable consumption
    results.push(v);
  }
  assert.equal(results[0].receiptSha256,results[1].receiptSha256);
});
test('N4.4g foreign identity, changed/deleted/ambiguous approval, stale or cross-run replay and inactive jobs fail closed',()=>{
  const allRows=f=>[f.firstComments[0],f.directComment,f.lastComments[0]];
  for(const mutate of [
    f=>{f.environment.ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256='a'.repeat(64);},
    f=>{f.environment.ULC_N4_SIGNING_GRANT=f.provision.environment.ULC_N4_SIGNING_GRANT;},
    f=>{f.environment.GITHUB_ACTOR='other';},
    f=>{f.environment.GITHUB_RUN_ATTEMPT='2';},
    f=>{f.environment.GITHUB_RUN_ID='999';},
    f=>{f.firstIssue.locked=false;},
    f=>{f.firstIssue.id++;},
    f=>{f.firstIssue.state='closed';},
    f=>{f.firstIssue.pull_request={};},
    f=>{f.firstIssue.comments=100;},
    f=>{f.firstComments=[];},
    f=>{f.lastComments=[];f.lastIssue.comments=0;},
    f=>{f.firstComments.push({...f.firstComments[0],id:99});f.firstIssue.comments=2;},
    f=>{f.firstComments.push({...f.firstComments[0]});f.firstIssue.comments=2;},
    f=>{f.firstComments[0].user.id++;},
    f=>{f.firstComments[0].user.login='other';},
    f=>{f.firstComments[0].author_association='MEMBER';},
    f=>{f.firstComments[0].performed_via_github_app={id:1};},
    f=>{f.firstComments[0].issue_url='https://api.github.com/repos/other/repo/issues/1';},
    f=>{f.firstComments[0].updated_at=signAt(1000);},
    f=>{f.directComment.id++;f.directComment.url=f.directComment.url.replace(/\d+$/,'12345680');},
    f=>{f.directComment.body+=' ';},
    f=>{f.lastComments[0].body+=' ';},
    f=>{for(const r of allRows(f)){r.created_at=signAt(-40000);r.updated_at=r.created_at;}},
    f=>{for(const r of allRows(f)){r.created_at=signAt(1000);r.updated_at=r.created_at;}},
    f=>{for(const r of allRows(f)){r.body=r.body.replace(/"grantSha256":"[a-f0-9]+"/,'"grantSha256":"'+'f'.repeat(64)+'"');}},
    f=>{f.now=signNow+10000;},
    f=>{f.records.build.run.run_attempt=2;},
    f=>{f.records.build.run.status='completed';f.records.build.run.conclusion='success';},
    f=>{f.records.build.run.triggering_actor.login='other';},
    f=>{f.records.legacy.run.repository.id++;},
    f=>{f.records.build.run.head_sha='e'.repeat(40);},
    f=>{f.records.build.run.workflow_id++;},
    f=>{f.records.build.inventory.total_count++;},
    f=>{f.records.build.inventory.jobs[0].status='completed';},
    f=>{f.records.build.inventory.jobs[0].run_attempt=2;},
    f=>{f.records.build.inventory.jobs[0].run_id++;},
    f=>{f.records.build.inventory.jobs[0].steps[0].conclusion='failure';},
    f=>{f.records.build.inventory.jobs[0].steps[1].status='completed';},
    f=>{f.records.build.inventory.jobs[0].steps[1].started_at=signAt(-1000);},
    f=>{f.inputs.legacyObservation.predicate.observedAt=signAt(-3000);},
    f=>{f.inputs.artifact=Buffer.concat([f.inputs.artifact,Buffer.from('x')]);},
  ]){const f=approvalFixture();mutate(f);assert.throws(()=>inspectSigningApprovalDelivery(f),/STOP/);}
});
test('N4.4g protected adapter uses bounded authenticated GET only, rejects alternate grant source and changed direct read (synthetic transport)',async t=>{
  const f=approvalFixture('build',Date.now()),prior={};
  const grant=JSON.parse(f.directComment.body.split('\n')[1]);
  const channel=JSON.parse(f.environment.ULC_N4_SIGNING_APPROVAL_CHANNEL);
  channel.format='ulc-n45-approval-channel-v2';
  f.environment.ULC_N4_SIGNING_APPROVAL_CHANNEL=JSON.stringify(channel);
  f.environment.ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256=hash(JSON.stringify(channel));
  f.environment.ULC_N4_PRIVATE_SIGNING_GRANT=grant.grantJson;
  f.environment.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256=grant.grantSha256;
  const body='ULC_N4_SIGNING_APPROVAL_V2\n'+grant.grantSha256;
  for(const row of [...f.firstComments,...f.lastComments,f.directComment])if(row.id===f.directComment.id)row.body=body;
  const env={...f.environment,GH_TOKEN:'fixture-token-not-real'};
  for(const k of [...Object.keys(env),'ULC_N4_SIGNING_GRANT','ULC_N4_SIGNING_GRANT_SHA256']){
    prior[k]=process.env[k];
    if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k];
  }
  const api='https://api.github.com/repos/martinirrgeher-cloud/appbasis',path='/issues/'+f.firstIssue.number,
    direct='/issues/comments/'+f.directComment.id,calls=[];
  let changed=false;
  const fetchMock=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer fixture-token-not-real');
    assert.ok(url.startsWith(api+'/'));const key=url.slice(api.length);calls.push(key);
    let response;
    if(key===path)response=f.firstIssue;
    else if(key===path+'/comments?per_page=100&page=1')response=f.firstComments;
    else if(key===direct)response=changed?{...f.directComment,body:f.directComment.body+' '}:f.directComment;
    else{
      const m=/^\/actions\/runs\/(\d+)(\/jobs\?per_page=100&page=1)?$/.exec(key);assert.ok(m);
      const record=Object.values(f.records).find(x=>x.run.id===Number(m[1]));assert.ok(record);
      response=m[2]?record.inventory:record.run;
    }
    return new Response(JSON.stringify(response),{status:200});
  });
  try{
    const v=await readProtectedSigningApproval({...f.inputs,environment:{},now:0});
    assert.equal(v.approvalReadVerified,true);assert.equal(v.activeRunReadVerified,true);assert.equal(v.consumptionVerified,false);
    assert.equal(v.signatureVerified,false);assert.equal(v.policyAuthenticated,false);
    assert.equal(calls.length,9);assert.equal(calls.filter(x=>x===path).length,2);
    const countGood=calls.length;
    process.env.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256='f'.repeat(64);
    await assert.rejects(()=>readProtectedSigningApproval(f.inputs),/PRIVATE_GRANT_PIN/);
    assert.equal(calls.length,countGood);
    process.env.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256=grant.grantSha256;
    f.firstComments[0].body='ULC_N4_SIGNING_APPROVAL_V1\n'+JSON.stringify(grant);
    await assert.rejects(()=>readProtectedSigningApproval(f.inputs),/OWNER_APPROVAL/);
    f.firstComments[0].body=body;
    changed=true;await assert.rejects(()=>readProtectedSigningApproval(f.inputs),/STOP/);
    const count=calls.length;process.env.ULC_N4_SIGNING_GRANT='foreign';
    await assert.rejects(()=>readProtectedSigningApproval(f.inputs),/STOP: FOREIGN_GRANT_SOURCE/);assert.equal(calls.length,count);
  }finally{fetchMock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('N4.4g coordinated single run can prepare both subjects with one approval and identical receipt',()=>{
  const f=signingFixture(),p=structuredClone(f.p);
  p.buildSigner=structuredClone(p.legacySigner);
  const a=kind=>{
    const provision=syntheticProvisionFixture(p,kind,f.now,f.inputs.legacyAnchorBytes),records=syntheticApprovalFixture(provision,p,f.now);
    return inspectSigningApprovalDelivery({...records,inputs:{legacyObservation:provision.legacyObservation,artifact:f.inputs.artifact,productionConfig:f.inputs.productionConfig}});
  };
  const legacy=a('legacy'),build=a('build');
  assert.equal(legacy.receiptSha256,build.receiptSha256);
  assert.equal(build.receipt.legacyRunId,build.receipt.buildRunId);
  assert.equal(build.receipt.legacyJobId,build.receipt.buildJobId);
  assert.notEqual(legacy.unsigned.subjectSha256,build.unsigned.subjectSha256);
  assert.equal(build.consumptionVerified,false);
});

import {exerciseFinalSource,verifyRetainedSigningReadback} from './ulc-linz-release-final-controller.mjs';
import {protectedFinalStore} from './ulc-linz-release-final-store.mjs';
import {normalizeGitHubRuleTimestamp,inspectLedgerRules,parseLedgerConfiguration,inspectLedgerWorkflowTriggers,inspectAdministrativeLedgerSnapshot,captureAdministrativeLedgerSnapshot,verifyProtectedLedgerRules,verifyPreparationRules,inspectSigningPilotContext,inspectSigningPilotPreparationEvidence,verifySigningPilotLedger} from './ulc-linz-release-ledger-config.mjs';
function finalFixture(){
  const f=signingFixture(),p=structuredClone(f.p);
  p.buildSigner=structuredClone(p.legacySigner);
  const provision=syntheticProvisionFixture(p,'build',f.now,f.inputs.legacyAnchorBytes);
  const approval={...syntheticApprovalFixture(provision,p,f.now),inputs:{legacyObservation:provision.legacyObservation,artifact:f.inputs.artifact,productionConfig:f.inputs.productionConfig}};
  const signing={legacyResult:structuredClone(f.legacyResult),buildResult:structuredClone(f.buildResult),records:structuredClone(f.records)};
  signing.buildResult[0].verificationResult.statement.predicate.runId=p.buildSigner.runId;
  signing.records.build=structuredClone(signing.records.legacy);
  for(const r of Object.values(signing.records))r.inventory.jobs[0].steps[1].completed_at=signAt(-1500);
  const records=new Map(),calls=[];
  const store={async createOnly(key,raw){if(records.has(key))return false;records.set(key,Buffer.from(raw));return true;},async read(key){return records.get(key);}};
  const liveVersion='01234567-1234-1234-1234-0123456789ac';
  const base={sourceSha:'f'.repeat(40),activeWorkerVersion:'01234567-1234-1234-1234-0123456789ab',targetSha256:p.candidate.targetSha256,legacyAnchorSha256:hash(f.inputs.legacyAnchorBytes)};
  return {args:{approval,signing,store,syntheticSecret:synth,now:f.now,
    async simulateSign(){calls.push('sign');},
    async simulateUpload(r){calls.push('upload');assert.ok(r.body.includes(Buffer.from(synth)));return {uploadedWorkerVersion:liveVersion};},
    async simulateActivate(v){calls.push('activate');assert.equal(v,liveVersion);},
    async simulateLive(phase){calls.push(phase);return phase!=='after'?base:{sourceSha:p.candidate.sourceSha,activeWorkerVersion:liveVersion,
      targetSha256:p.candidate.targetSha256,workerArtifactSha256:p.candidate.workerArtifactSha256};}},
    records,calls,p};
}
test('N4.4h coordinated approval reservation, retained readback, exact upload and typed first successor commit; no live authority',async()=>{
  const f=finalFixture(),v=await exerciseFinalSource(f.args);
  assert.deepEqual(f.calls,['sign','before','upload','after-upload','activate','after']);assert.equal(f.records.size,6);
  for(const k of ['allowsRelease','deploymentAuthorized','signatureVerified','consumptionVerified','providerUploadVerified','atomicProviderCutoverVerified'])assert.equal(v[k],false);
  const list=[...f.records.values()],cut=JSON.parse(list[5]);
  assert.equal(cut.receiptSha256,hash(Buffer.from(JSON.stringify(cut.receipt))));
  assert.equal(cut.predecessor.kind,'ulc-first-successor-legacy-link-v1');
  assert.equal(cut.receipt.previousReceiptSha256,hash(Buffer.from(JSON.stringify(cut.predecessor))));
  assert.notEqual(cut.receipt.previousReceiptSha256,cut.legacyAnchorSha256);
  assert.ok(list.every(b=>!b.includes(Buffer.from(synth))));
  await assert.rejects(()=>exerciseFinalSource(f.args),/CREATE_CONFLICT/);
  assert.equal(f.calls.length,6);
});
test('N4.4h concurrent reservation has one winner and every crash boundary blocks replay',async()=>{
  const f=finalFixture(),results=await Promise.allSettled([exerciseFinalSource(f.args),exerciseFinalSource(f.args)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.calls.filter(x=>x==='upload').length,1);
  for(const fault of ['reservation','sign-start','readback','upload-start','activation-start','cutover','sign','before','upload','after-upload','activate','after']){
    const g=finalFixture(),s=g.args.store,original=s.createOnly;
    s.createOnly=async(k,b)=>{const v=await original(k,b);if(v&&k.endsWith('-'+fault))throw Error('uncertain write');return v;};
    if(fault==='sign')g.args.simulateSign=async()=>{throw Error('sign crash');};
    if(fault==='upload')g.args.simulateUpload=async()=>{throw Error('upload unknown');};
    if(fault==='activate')g.args.simulateActivate=async()=>{throw Error('activation unknown');};
    if(fault==='before'||fault==='after-upload'||fault==='after'){const live=g.args.simulateLive;g.args.simulateLive=async phase=>phase===fault?{}:live(phase);}
    await assert.rejects(()=>exerciseFinalSource(g.args));
    await assert.rejects(()=>exerciseFinalSource(g.args),/CREATE_CONFLICT/);
  }
});
test('N4.4h changed retained receipt, job, artifact, live baseline or upload result fail closed',async()=>{
  for(const mutate of [
    f=>{const s=f.args.store,read=s.read;s.read=async k=>{const raw=await read(k);return Buffer.concat([raw,Buffer.from(' ')]);};},
    f=>{f.args.signing.records.build.inventory.jobs[0].id++;},
    f=>{f.args.signing.buildResult[0].verificationResult.statement.predicate.sourceSha='e'.repeat(40);},
    f=>{f.args.approval.inputs.artifact=Buffer.concat([f.args.approval.inputs.artifact,Buffer.from('x')]);},
    f=>{f.args.simulateLive=async()=>({});},
    f=>{f.args.simulateUpload=async()=>({uploadedWorkerVersion:'01234567-1234-1234-1234-0123456789ab'});},
  ]){const f=finalFixture();mutate(f);await assert.rejects(()=>exerciseFinalSource(f.args),/STOP/);assert.ok(![...f.records.keys()].some(k=>k.endsWith('-cutover')));}
  // Real verifier rejects a foreign pin before attempting GH verification.
  const f=finalFixture();await exerciseFinalSource(f.args);
  await assert.rejects(()=>verifyRetainedSigningReadback({reservationBytes:[...f.records.values()][0],
    expectedReservationSha256:'c'.repeat(64),inputs:{}}),/RECORD_PIN/);
});
function ledgerRulesFixture(now=Date.now()){
  const policy={format:'ulc-n45-ledger-config-v2',immutableRulesetId:22};
  const base={target:'tag',source_type:'Repository',source:'martinirrgeher-cloud/appbasis',enforcement:'active'};
  const conditions={ref_name:{exclude:[],include:['refs/tags/ulc-n4-*']}};
  const immutable={...base,id:22,conditions,rules:[{type:'update'},{type:'deletion'}],bypass_actors:[],
    node_id:'fixture-immutable',created_at:new Date(now-60000).toISOString(),updated_at:new Date(now-1000).toISOString()};
  const inventory=[{...base,id:22}];
  return {policy,immutable,inventory,repository:{id:1331284462,full_name:'martinirrgeher-cloud/appbasis',private:false}};
}
function administrativeFixture(now=Date.now()){
  const f=ledgerRulesFixture(now),sourceSha='9'.repeat(40);
  const r=f.immutable,immutable={id:r.id,node_id:r.node_id,created_at:r.created_at,updated_at:r.updated_at,target:r.target,source_type:r.source_type,source:r.source,
    enforcement:r.enforcement,conditions:r.conditions,rules:r.rules,bypass_actors:r.bypass_actors};
  const inventory=f.inventory.map(r=>({id:r.id,target:r.target,source_type:r.source_type,source:r.source,enforcement:r.enforcement}));
  const observation={format:'ulc-n45-admin-ledger-observation-v2',sourceSha,policy:f.policy,observedAt:new Date(now).toISOString(),
    repository:f.repository,inventory,immutable};
  const live=structuredClone(f);delete live.immutable.bypass_actors;
  const raw=JSON.stringify(observation),pin=hash(raw);
  return {f,observation,args:{raw,pin,sourceSha,now,live}};
}
test('N4.5 actual ruleset REST timestamp shape, strict calendar and lossless UTC normalization',()=>{
  const normalize=normalizeGitHubRuleTimestamp;
  for(const [input,expected] of [
    ['2027-01-02T20:08:13.637+01:00','2027-01-02T19:08:13.637Z'],
    ['2027-01-01T00:15:00.1+01:00','2026-12-31T23:15:00.100Z'],
    ['2026-12-31T23:15:00.12-05:30','2027-01-01T04:45:00.120Z'],
    ['2024-02-29T12:00:00+00:00','2024-02-29T12:00:00.000Z'],
    ['2027-01-02T20:08:13.637000+01:00','2027-01-02T19:08:13.637Z'],
    ['2027-01-02T20:08:13.637000001+01:00','2027-01-02T19:08:13.637000001Z'],
    ['2027-01-02T19:08:13.637100Z','2027-01-02T19:08:13.6371Z']
  ]){assert.equal(normalize(input),expected);assert.equal(normalize(expected),expected);}
  for(const invalid of [
    null,1,'2027-02-29T12:00:00Z','2027-02-30T12:00:00+01:00','2027-01-02T24:00:00Z',
    '2027-01-02T20:08:60Z','2027-01-02T20:08:13+24:00','2027-01-02T20:08:13+01:60',
    '2027-01-02T20:08:13-00:00','2027-01-02T20:08:13','2027-01-02T20:08:13.1234567890Z',
    '2027-01-02T20:08:13Z ', '2027-01-02T20:08:13Z\n','0000-01-01T00:00:00+01:00','9999-12-31T23:00:00-01:00'
  ])assert.throws(()=>normalize(invalid),/RULE_REVISION_TIME/);
});
test('N4.5 observation and live fence compare exact instants including sub-millisecond revisions',()=>{
  const x=administrativeFixture(Date.parse('2027-01-02T19:08:15.000Z'));
  const r=x.observation.immutable;
  r.created_at='2027-01-02T19:08:13.637Z';r.updated_at='2027-01-02T19:08:13.637000001Z';
  const repin=()=>{x.args.raw=JSON.stringify(x.observation);x.args.pin=hash(x.args.raw);};
  repin();
  x.args.live.immutable.created_at='2027-01-02T20:08:13.637000000+01:00';
  x.args.live.immutable.updated_at='2027-01-02T14:08:13.637000001-05:00';
  assert.equal(inspectAdministrativeLedgerSnapshot(x.args).protectedAdministrativeSnapshotMatches,true);
  x.args.live.immutable.updated_at='2027-01-02T19:08:13.637000002Z';
  assert.throws(()=>inspectAdministrativeLedgerSnapshot(x.args),/LIVE_RULE_DRIFT/);
  assert.throws(()=>inspectAdministrativeLedgerSnapshot({...x.args,preparation:false}),/LIVE_RULE_DRIFT/);
  r.updated_at='2027-01-02T19:08:15.000000001Z';repin();
  assert.throws(()=>inspectAdministrativeLedgerSnapshot(x.args),/ADMIN_SNAPSHOT_REVISION/);
  r.created_at='2027-01-02T19:08:13.637000002Z';r.updated_at='2027-01-02T19:08:13.637000001Z';repin();
  assert.throws(()=>inspectAdministrativeLedgerSnapshot(x.args),/RULE_REVISION/);
  r.created_at='2027-01-02T20:08:13.637+01:00';repin();
  assert.throws(()=>inspectAdministrativeLedgerSnapshot(x.args),/ADMIN_SNAPSHOT_FIELDS/);
});
test('N4.5 single immutable tag ruleset and no-bypass administrative baseline, no exclusive writer or release authority',()=>{
  const f=ledgerRulesFixture(),p=JSON.stringify(f.policy);
  assert.deepEqual(parseLedgerConfiguration(p,hash(p)),f.policy);
  const r=inspectLedgerRules(f);assert.equal(r.rulesetMatchesPolicy,true);assert.equal(r.exclusiveWriterVerified,false);assert.equal(r.allowsSigning,false);
  for(const change of [
    x=>x.inventory.pop(),x=>x.inventory.push({...x.inventory[0],id:99}),
    x=>x.immutable.bypass_actors.push({actor_id:23,actor_type:'Integration',bypass_mode:'always'}),
    x=>delete x.immutable.bypass_actors,x=>x.immutable.rules.push({type:'creation'}),
    x=>x.immutable.conditions.ref_name.include=['refs/tags/*'],x=>x.immutable.enforcement='disabled',
    x=>x.immutable.rules.pop(),x=>x.repository.id++,x=>x.immutable.conditions.ref_name.exclude=['refs/tags/ulc-n4-*']
  ]){const x=ledgerRulesFixture();change(x);assert.throws(()=>inspectLedgerRules(x),/STOP/);}
  assert.throws(()=>parseLedgerConfiguration(p,'0'.repeat(64)),/STOP/);
  const old=JSON.stringify({format:'ulc-n45-ledger-config-v1',creationRulesetId:21,immutableRulesetId:22,writerAppId:23});
  assert.throws(()=>parseLedgerConfiguration(old,hash(old)),/POLICY_FIELDS/);
  const event=events=>[{name:'test.yml',events}];
  assert.equal(inspectLedgerWorkflowTriggers(event({push:{branches:['main']},workflow_dispatch:null})).allowsSigning,false);
  for(const e of [{push:null},{push:{tags:['*']}},{push:{branches:['main'],tags:['*']}},{create:null},{}])assert.throws(()=>inspectLedgerWorkflowTriggers(event(e)),/STOP/);
});
test('N4.4h GitHub atomic create-only tag/ref with single-owner baseline; any conflict is terminal even with matching digest (synthetic REST)',async t=>{
  const {f,args}=administrativeFixture();
  const env={ULC_N4_LEDGER_ADMIN_OBSERVATION:args.raw,ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256:args.pin,GH_TOKEN:'fixture-token',GITHUB_WORKFLOW_SHA:args.sourceSha,GITHUB_SHA:args.sourceSha,
    GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_ACTOR:'martinirrgeher-cloud',GITHUB_TRIGGERING_ACTOR:'martinirrgeher-cloud',
    GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main',GITHUB_JOB:'production-only-worker',
    GITHUB_RUN_ATTEMPT:'1',ULC_N4_FINAL_LEDGER_CONFIRMATION:'PROTECTED-ULC-N4-LEDGER-ONLY',ULC_N4_LEDGER_ADMIN_TOKEN:undefined};
  const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));for(const [k,v] of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  const sha='1'.repeat(40),key='ulc-n4-'+'a'.repeat(64)+'-reservation',raw=Buffer.from('{"fixture":true}'),calls=[];
  let tag,ref;
  const mock=t.mock.method(globalThis,'fetch',async(url,o)=>{
    const path=url.replace('https://api.github.com/repos/martinirrgeher-cloud/appbasis','');
    assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer fixture-token');calls.push([o.method,path]);
    let result,status;
    if(path===''){status=200;result=f.repository;}
    else if(path==='/git/ref/heads/main'){status=200;result={ref:'refs/heads/main',object:{type:'commit',sha:args.sourceSha}};}
    else if(path.startsWith('/rulesets?')){status=200;result=f.inventory;}
    else if(path==='/rulesets/22'){status=200;result=args.live.immutable;}
    else if(path==='/git/tags'&&o.method==='POST'){const x=JSON.parse(o.body);tag={sha,tag:x.tag,message:x.message,object:{sha:x.object,type:x.type}};status=201;result=tag;}
    else if(path==='/git/refs'&&o.method==='POST'){const x=JSON.parse(o.body);if(ref){status=422;result={};}else{ref={ref:x.ref,object:{type:'tag',sha:x.sha}};status=201;result=ref;}}
    else if(path==='/git/ref/tags/'+key){assert.equal(o.method,'GET');status=200;result=ref;}
    else if(path==='/git/tags/'+sha){assert.equal(o.method,'GET');status=200;result=tag;}
    else assert.fail('foreign request');
    return new Response(JSON.stringify(result),{status});
  });
  try{const store=protectedFinalStore();assert.equal(await store.createOnly(key,raw),true);assert.equal(await store.readDigest(key),hash(raw));
    assert.equal(tag.message,hash(raw));assert.ok(!tag.message.includes('fixture'));
    assert.equal(await store.createOnly(key,raw),false);assert.equal(calls.length,21);
    await assert.rejects(()=>store.createOnly('foreign',raw),/INPUT/);assert.equal(calls.length,21);
    tag.object.sha='8'.repeat(40);await assert.rejects(()=>store.readDigest(key),/TAG_READBACK/);tag.object.sha=args.sourceSha;
    const revision=args.live.immutable.updated_at;
    args.live.immutable.updated_at=revision.replace(/Z$/,'001Z');
    await assert.rejects(()=>store.createOnly(key,raw),/LIVE_RULE_DRIFT/);
    args.live.immutable.updated_at=revision;
    args.live.immutable.bypass_actors=[{actor_id:23,actor_type:'Integration',bypass_mode:'always'}];
    await assert.rejects(()=>store.createOnly(key,raw),/LIVE_BYPASS_DRIFT/);
    assert.equal(calls.filter(([method])=>method==='POST').length,4);
    for(const [k,v] of [['GITHUB_RUN_ATTEMPT','2'],['GITHUB_ACTOR','other'],['GITHUB_JOB','n4-pilot-preparation']]){
      const old=process.env[k];process.env[k]=v;assert.throws(()=>protectedFinalStore(),/CONTEXT/);process.env[k]=old;
    }
  }finally{mock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('N4.5 existing manual workflow has mutually exclusive configuration-only job with read-only permissions',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/ulc-linz-production-only-release.yml',import.meta.url),'utf8');
  const [prod,rest]=workflow.split(/^  n4-pilot-preparation:\n/m);
  const [pilot]=rest.split(/^  n4-signing-pilot:\n/m);
  assert.ok(pilot);
  const oldGuard=prod.match(/^  production-only-worker:\n    if: (.*)$/m)[1];
  assert.ok(!oldGuard.includes('ULC-N4-PILOT-PREPARE'));
  assert.match(pilot,/ULC-N4-PILOT-PREPARE/);
  assert.match(pilot,/ULC-N4-RELEASE-PREPARE/);
  assert.match(pilot,/^    permissions:\n      contents: read\n      actions: read\n      deployments: read\n    steps:/m);
  assert.match(pilot,/^    environment: m4-dr$/m);
  assert.match(pilot,/persist-credentials: false/);
  const config=pilot.split('      - name: Validate N4 preparation')[0];
  assert.deepEqual([...config.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(m=>m[1]).sort(),['ULC_N4_LEDGER_ADMIN_OBSERVATION','ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256']);
  assert.doesNotMatch(pilot,/LEDGER_ADMIN_TOKEN|--admin-observe|contents: write|id-token: write|attestations: write|deployments: write/);
  assert.match(config,/!r.protectedAdministrativeSnapshotMatches/);
  assert.match(config,/r.exclusiveWriterVerified/);
  assert.match(config,/if: startsWith\(inputs.confirmation, 'ULC-N4-PILOT-PREPARE:'\)/);
  assert.match(pilot,/N4_PROTECTED_PILOT_CONFIGURATION_PASS/);
});
test('N4.5 protected snapshot matches current revision, reusable after initial preparation only; hidden bypass and writer identity never claimed',()=>{
  const x=administrativeFixture(),r=inspectAdministrativeLedgerSnapshot(x.args);
  assert.equal(r.publicRulesMatchPolicy,true);assert.equal(r.protectedAdministrativeSnapshotMatches,true);
  for(const key of ['liveBypassVerified','continuousAdministrativeStateVerified','exclusiveWriterVerified','writerCapabilityVerified','protectedRetentionVerified','allowsSigning','allowsRelease'])assert.equal(r[key],false);
  assert.equal(inspectAdministrativeLedgerSnapshot({...x.args,live:x.f}).liveBypassVerified,true);
  assert.throws(()=>inspectLedgerRules(x.args.live),/RULESET_CONTRACT/);
  const later={...x.args,sourceSha:'8'.repeat(40),now:x.args.now+86400000};
  assert.throws(()=>inspectAdministrativeLedgerSnapshot(later),/ADMIN_SNAPSHOT_CONTEXT/);
  assert.equal(inspectAdministrativeLedgerSnapshot({...later,preparation:false}).allowsRelease,false);
  for(const mutate of [
    x=>{x.args.pin='f'.repeat(64);},x=>{x.args.sourceSha='8'.repeat(40);},x=>{x.args.now+=15*60*1000+1;},x=>{x.args.now--;},
    x=>{x.args.live.immutable.updated_at=new Date(x.args.now).toISOString();},
    x=>{x.args.live.immutable.node_id='changed';},x=>{x.args.live.immutable.rules.pop();},
    x=>{x.args.live.inventory.pop();},x=>{x.args.live.repository.id++;},
    x=>{x.args.live.immutable.bypass_actors=[{actor_id:23,actor_type:'Integration',bypass_mode:'always'}];},
    x=>{delete x.observation.immutable.bypass_actors;x.args.raw=JSON.stringify(x.observation);x.args.pin=hash(x.args.raw);},
    x=>{x.observation.policy.immutableRulesetId++;x.args.raw=JSON.stringify(x.observation);x.args.pin=hash(x.args.raw);},
  ]){const x=administrativeFixture();mutate(x);assert.throws(()=>inspectAdministrativeLedgerSnapshot(x.args),/STOP/);}
  const changed=administrativeFixture();changed.args.live.immutable.updated_at=new Date(changed.args.now).toISOString();
  assert.throws(()=>inspectAdministrativeLedgerSnapshot({...changed.args,preparation:false}),/LIVE_RULE_DRIFT/);
});
test('N4.5 administrative observation local owner only, GET-only, bounded stable exact source, never available to Actions (synthetic transport)',async t=>{
  const {f,args}=administrativeFixture(),env={ULC_N4_LEDGER_RULESET_ID:'22',
    ULC_N4_LEDGER_ADMIN_TOKEN:'fixture-admin-not-real',GH_TOKEN:'fixture-read-not-real',GITHUB_ACTIONS:undefined,GITHUB_RUN_ID:undefined,CI:undefined};
  const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  for(const [k,v] of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  const calls=[];let foreign=false,noAdmin=false,drift=false,hidden=false;
  const mock=t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer fixture-admin-not-real');calls.push(url);
    const prefix='https://api.github.com/repos/martinirrgeher-cloud/appbasis';let r;
    if(url==='https://api.github.com/user')r={id:foreign?99:237611517,login:'martinirrgeher-cloud',type:'User'};
    else if(url===prefix)r={...f.repository,permissions:{admin:!noAdmin}};
    else if(url===prefix+'/git/ref/heads/main')r={ref:'refs/heads/main',object:{type:'commit',sha:drift&&calls.filter(x=>x===url).length%2===0?'8'.repeat(40):args.sourceSha}};
    else if(url.startsWith(prefix+'/rulesets?'))r=f.inventory;
    else if(url===prefix+'/rulesets/22'){r=structuredClone(f.immutable);if(hidden)delete r.bypass_actors;
      if(calls.filter(x=>x===url).length%2===1)for(const k of ['created_at','updated_at'])r[k]=new Date(Date.parse(r[k])+3600000).toISOString().replace(/Z$/,'+01:00');}
    else assert.fail('foreign request');
    return new Response(JSON.stringify(r),{status:200});
  });
  try{
    const raw=await captureAdministrativeLedgerSnapshot();
    assert.equal(calls.length,9);assert.ok(!raw.includes('fixture-admin-not-real'));
    const r=inspectAdministrativeLedgerSnapshot({...args,raw,pin:hash(raw),now:Date.now()});
    assert.equal(r.protectedAdministrativeSnapshotMatches,true);assert.equal(r.allowsSigning,false);
    const count=calls.length;await assert.rejects(()=>verifyProtectedLedgerRules(),/ADMIN_TOKEN_FORBIDDEN/);assert.equal(calls.length,count);
    process.env.GITHUB_ACTIONS='true';await assert.rejects(()=>captureAdministrativeLedgerSnapshot(),/ADMIN_LOCAL_ONLY/);assert.equal(calls.length,count);
    delete process.env.GITHUB_ACTIONS;
    foreign=true;await assert.rejects(()=>captureAdministrativeLedgerSnapshot(),/ADMIN_OWNER/);foreign=false;
    noAdmin=true;await assert.rejects(()=>captureAdministrativeLedgerSnapshot(),/ADMIN_PERMISSION/);noAdmin=false;
    hidden=true;await assert.rejects(()=>captureAdministrativeLedgerSnapshot(),/RULESET_CONTRACT/);hidden=false;
    calls.length=0;drift=true;await assert.rejects(()=>captureAdministrativeLedgerSnapshot(),/ADMIN_DRIFT/);
  }finally{mock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('N4.5 preparation and store read current Main and public rules with ordinary token; missing evidence or drift stops (synthetic transport)',async t=>{
  const {args}=administrativeFixture();
  const env={ULC_N4_LEDGER_ADMIN_OBSERVATION:args.raw,ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256:args.pin,GH_TOKEN:'fixture-read-only',GITHUB_SHA:args.sourceSha,ULC_N4_LEDGER_ADMIN_TOKEN:undefined};
  const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  for(const [k,v] of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  const calls=[];let drift=false;
  const mock=t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer fixture-read-only');
    const base='https://api.github.com/repos/martinirrgeher-cloud/appbasis';assert.ok(url.startsWith(base));calls.push(url);
    let r;if(url===base)r=args.live.repository;
    else if(url===base+'/git/ref/heads/main')r={ref:'refs/heads/main',object:{type:'commit',sha:drift&&calls.filter(x=>x===url).length%2===0?'8'.repeat(40):args.sourceSha}};
    else if(url.startsWith(base+'/rulesets?'))r=args.live.inventory;
    else if(url===base+'/rulesets/22')r=args.live.immutable;else assert.fail('foreign request');
    return new Response(JSON.stringify(r),{status:200});
  });
  try{
    const r=await verifyPreparationRules();assert.equal(calls.length,5);
    assert.equal(r.protectedAdministrativeSnapshotMatches,true);assert.equal(r.liveBypassVerified,false);assert.equal(r.allowsRelease,false);
    const live=await verifyProtectedLedgerRules();assert.equal(live.exclusiveWriterVerified,false);assert.equal(live.allowsRelease,false);
    const count=calls.length;process.env.ULC_N4_LEDGER_ADMIN_TOKEN='not-allowed';
    await assert.rejects(()=>verifyPreparationRules(),/ADMIN_TOKEN_FORBIDDEN/);assert.equal(calls.length,count);delete process.env.ULC_N4_LEDGER_ADMIN_TOKEN;
    delete process.env.ULC_N4_LEDGER_ADMIN_OBSERVATION;await assert.rejects(()=>verifyPreparationRules(),/ADMIN_SNAPSHOT_PIN/);assert.equal(calls.length,count);
    process.env.ULC_N4_LEDGER_ADMIN_OBSERVATION=args.raw;
    calls.length=0;drift=true;await assert.rejects(()=>verifyPreparationRules(),/MAIN_DRIFT/);
  }finally{mock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

import {signingPilotSubjects,inspectSigningPilotAttestation,verifySigningPilotAttestation,SIGNING_PILOT_PREDICATE,BUILD_PREDICATE,RECEIPT_PREDICATE} from './ulc-linz-release-attested-inputs.mjs';
function signingPilotFixture(now=Date.now()){
  const x=administrativeFixture(now),context={sourceSha:'8'.repeat(40),runId:1234,preparationRunId:123,
    preparationSourceSha:x.args.sourceSha,preparationJobId:234};
  const e={GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_ACTOR:'martinirrgeher-cloud',GITHUB_TRIGGERING_ACTOR:'martinirrgeher-cloud',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_SHA:context.sourceSha,GITHUB_WORKFLOW_SHA:context.sourceSha,GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main',
    GITHUB_JOB:'n4-signing-pilot',GITHUB_RUN_ID:String(context.runId),ULC_N4_SIGNING_PILOT_CONFIRMATION:'ULC-N4-SIGN-PILOT:'+context.sourceSha+':'+context.preparationRunId,
    ULC_N4_LEDGER_ADMIN_TOKEN:undefined,
    ULC_N4_LEDGER_ADMIN_OBSERVATION:x.args.raw,ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256:x.args.pin,GH_TOKEN:'fixture-token-not-real'};
  const actor={id:237611517,login:'martinirrgeher-cloud'},repo={id:1331284462,full_name:'martinirrgeher-cloud/appbasis'};
  const run={id:context.preparationRunId,workflow_id:451191301,event:'workflow_dispatch',head_sha:context.preparationSourceSha,head_branch:'main',
    path:'.github/workflows/ulc-linz-production-only-release.yml',repository:repo,head_repository:repo,actor,triggering_actor:actor,
    run_attempt:1,status:'completed',conclusion:'success',created_at:new Date(now-30000).toISOString(),updated_at:new Date(now-1000).toISOString()};
  const base={run_id:run.id,head_sha:run.head_sha,run_attempt:1,status:'completed'};
  const inventory={total_count:2,jobs:[
    {...base,id:context.preparationJobId,name:'n4-pilot-preparation',conclusion:'success',steps:[
      {name:'Require independent owner preparation GO before protected input access',number:2,status:'completed',conclusion:'success'},
      {name:'Verify protected ledger configuration and tag triggers (no signature)',number:5,status:'completed',conclusion:'success'}]},
    {...base,id:235,name:'production-only-worker',conclusion:'skipped',steps:[]}]};
  return {x,e,context,run,inventory,now};
}
test('N4.5 isolated signer mode accepts only owner first-attempt exact Main, and exact successful prior preparation',()=>{
  const f=signingPilotFixture(),inspect=f=>inspectSigningPilotPreparationEvidence({run:f.run,inventory:f.inventory,preparationRunId:f.context.preparationRunId,observationSourceSha:f.context.preparationSourceSha,now:f.now});
  assert.equal(inspectSigningPilotContext(f.e).runId,f.context.runId);
  assert.equal(inspect(f).preparationJobId,f.context.preparationJobId);
  assert.equal(inspect(f).preparationEvidenceVerified,false);
  for(const [k,v] of [['GITHUB_ACTOR','other'],['GITHUB_TRIGGERING_ACTOR','other'],['GITHUB_RUN_ATTEMPT','2'],['GITHUB_JOB','production-only-worker'],['GITHUB_WORKFLOW_SHA','a'.repeat(40)],
    ['GITHUB_REF','refs/heads/other'],['GITHUB_EVENT_NAME','push'],['ULC_N4_SIGNING_PILOT_CONFIRMATION','ULC-PRODUCTION-ONLY-APPROVED'],['ULC_N4_SIGNING_PILOT_CONFIRMATION','ULC-N4-SIGN-PILOT:'+f.context.sourceSha+':0123'],
    ['ULC_N4_SIGNING_PILOT_CONFIRMATION','ULC-N4-SIGN-PILOT:'+f.context.sourceSha+':1234'],['ULC_N4_LEDGER_ADMIN_TOKEN','never']]){
    assert.throws(()=>inspectSigningPilotContext({...f.e,[k]:v}),/SIGNING_PILOT_CONTEXT/);
  }
  for(const mutate of [
    f=>f.run.workflow_id++,f=>f.run.head_sha='7'.repeat(40),f=>f.run.triggering_actor={...f.run.triggering_actor,id:99},f=>f.run.run_attempt++,
    f=>f.run.conclusion='failure',f=>f.inventory.total_count++,f=>f.inventory.jobs[1].conclusion='success',
    f=>f.inventory.jobs[1].name='foreign',f=>f.inventory.jobs[0].steps[1].conclusion='skipped',
    f=>f.inventory.jobs[0].steps[1].number=1,f=>f.inventory.jobs[0].steps.push(f.inventory.jobs[0].steps[1]),
    f=>f.inventory.jobs[0].head_sha='7'.repeat(40),f=>f.inventory.jobs[0].run_attempt++,
  ]){const x=signingPilotFixture();mutate(x);assert.throws(()=>inspect(x),/STOP/);}
  const later=signingPilotFixture();later.inventory.jobs.push({...later.inventory.jobs[1],id:236,name:'n4-signing-pilot'});later.inventory.total_count++;
  assert.equal(inspect(later).preparationJobId,234);
});
test('N4.5 signing pilot uses current protected rules and exact old preparation via GET only; changed evidence stops',async t=>{
  const f=signingPilotFixture(),prior=Object.fromEntries(Object.keys(f.e).map(k=>[k,process.env[k]]));
  for(const [k,v] of Object.entries(f.e)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  const calls=[];
  const mock=t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer fixture-token-not-real');calls.push(url);
    const base='https://api.github.com/repos/martinirrgeher-cloud/appbasis';assert.ok(url.startsWith(base));const path=url.slice(base.length);
    let r;if(path==='')r=f.x.args.live.repository;
    else if(path==='/git/ref/heads/main')r={ref:'refs/heads/main',object:{type:'commit',sha:f.context.sourceSha}};
    else if(path.startsWith('/rulesets?'))r=f.x.args.live.inventory;
    else if(path==='/rulesets/22')r=f.x.args.live.immutable;
    else if(path==='/actions/runs/123')r=f.run;
    else if(path==='/actions/runs/123/jobs?per_page=100&page=1')r=f.inventory;
    else assert.fail('foreign request');
    return new Response(JSON.stringify(r),{status:200});
  });
  try{
    assert.deepEqual(await verifySigningPilotLedger(),f.context);assert.equal(calls.length,8);
    f.inventory.jobs[1].conclusion='success';await assert.rejects(()=>verifySigningPilotLedger(),/PILOT_PREPARATION_JOBS/);
    f.inventory.jobs[1].conclusion='skipped';f.x.args.live.immutable.updated_at=new Date(f.now).toISOString();
    await assert.rejects(()=>verifySigningPilotLedger(),/LIVE_RULE_DRIFT/);
  }finally{mock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('N4.5 pilot TEST subject and dedicated predicate cannot authenticate a production build or release',()=>{
  const {context}=signingPilotFixture(),make=()=>{
    const s=signingPilotSubjects(context),result=[{verificationResult:{statement:{_type:'https://in-toto.io/Statement/v1',predicateType:SIGNING_PILOT_PREDICATE,
      subject:[{name:'pilot-subject.json',digest:{sha256:s.subjectSha256}}],predicate:JSON.parse(s.predicateBytes)}}}];
    return {context,...s,result};
  };
  const x=make(),r=inspectSigningPilotAttestation(x);
  assert.equal(r.pilotSignatureVerified,false);assert.equal(r.productionSignatureVerified,false);assert.equal(r.allowsRelease,false);
  assert.equal(JSON.parse(x.subjectBytes).syntheticOnly,true);
  for(const mutate of [
    x=>x.result[0].verificationResult.statement.predicateType=BUILD_PREDICATE,
    x=>x.result[0].verificationResult.statement.predicateType=RECEIPT_PREDICATE,
    x=>x.result[0].verificationResult.statement.predicate.runId++,
    x=>x.result[0].verificationResult.statement.predicate.allowsRelease=true,
    x=>x.result[0].verificationResult.statement.subject[0].digest.sha256='f'.repeat(64),
    x=>x.result.push(x.result[0]),x=>x.subjectBytes=Buffer.concat([x.subjectBytes,Buffer.from(' ')]),
    x=>x.context={...x.context,preparationRunId:456},
  ]){const x=make();mutate(x);assert.throws(()=>inspectSigningPilotAttestation(x),/STOP/);}
});
test('N4.5 pilot verifier reuses exact GitHub keyless CLI restrictions (fake executable only, no signature)',t=>{
  const {context}=signingPilotFixture(),s=signingPilotSubjects(context),dir=mkdtempSync(join(tmpdir(),'ulc-pilot-cli-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const calls=join(dir,'calls.json'),gh=join(dir,'gh');
  writeFileSync(gh,'#!'+process.execPath+'\n'+
    'const fs=require("node:fs"),a=process.argv.slice(2);fs.writeFileSync(process.env.ULC_PILOT_TEST_CALLS,JSON.stringify(a));if(process.env.ULC_PILOT_TEST_FAIL==="1")process.exit(1);process.stdout.write(fs.readFileSync(a[a.indexOf("--bundle")+1],"utf8"));',{mode:0o700});
  const result=[{verificationResult:{statement:{_type:'https://in-toto.io/Statement/v1',predicateType:SIGNING_PILOT_PREDICATE,
    subject:[{name:'pilot-subject.json',digest:{sha256:s.subjectSha256}}],predicate:JSON.parse(s.predicateBytes)}}}];
  const env={PATH:dir+':'+process.env.PATH,ULC_PILOT_TEST_CALLS:calls,ULC_PILOT_TEST_FAIL:'0'},prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  try{
    const r=verifySigningPilotAttestation({context,subjectBytes:s.subjectBytes,bundleBytes:Buffer.from(JSON.stringify(result))});
    assert.equal(r.pilotSignatureVerified,true);assert.equal(r.productionSignatureVerified,false);assert.equal(r.allowsRelease,false);
    const a=JSON.parse(readFileSync(calls)),get=k=>a[a.indexOf(k)+1];
    assert.deepEqual(a.slice(0,2),['attestation','verify']);
    assert.equal(get('--repo'),'martinirrgeher-cloud/appbasis');assert.equal(get('--source-ref'),'refs/heads/main');
    assert.equal(get('--source-digest'),context.sourceSha);assert.equal(get('--signer-digest'),context.sourceSha);
    assert.equal(get('--predicate-type'),SIGNING_PILOT_PREDICATE);
    assert.equal(get('--cert-identity'),'https://github.com/martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main');
    assert.ok(a.includes('--deny-self-hosted-runners'));
    process.env.ULC_PILOT_TEST_FAIL='1';assert.throws(()=>verifySigningPilotAttestation({context,subjectBytes:s.subjectBytes,bundleBytes:Buffer.from(JSON.stringify(result))}),/verification failed/);
  }finally{for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('N4.5 existing dispatch workflow isolates real TEST signature from all production and configuration modes',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/ulc-linz-production-only-release.yml',import.meta.url),'utf8');
  const [old,rest]=workflow.split(/^  n4-signing-pilot:\n/m);
  const [pilot]=rest.split(/^  n4-release-signing:\n/m);
  assert.ok(pilot);
  for(const guard of old.matchAll(/^    if: (.*)$/gm))assert.doesNotMatch(guard[1],/ULC-N4-SIGN-PILOT/);
  assert.match(pilot,/^    if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main' && startsWith\(inputs.confirmation, format\('ULC-N4-SIGN-PILOT:\{0\}:', github.sha\)\)$/m);
  assert.match(pilot,/^    environment: m4-dr\n    permissions:\n      contents: read\n      actions: read\n      id-token: write\n      attestations: write\n    steps:/m);
  assert.deepEqual([...new Set([...pilot.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(m=>m[1]))].sort(),['ULC_N4_LEDGER_ADMIN_OBSERVATION','ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256']);
  assert.doesNotMatch(pilot,/contents: write|deployments: write|LEDGER_ADMIN_TOKEN|wrangler|migrate-v28|production-only-release\.mjs|protectedFinalStore/);
  assert.match(pilot,/uses: actions\/attest@1e69f48acb82d1966a394da916b4c1698aa569d6/);
  assert.match(pilot,/predicate-type: https:\/\/github\.com\/martinirrgeher-cloud\/appbasis\/attestations\/ulc-signing-pilot\/v1/);
  assert.match(pilot,/push-to-registry: false\n          create-storage-record: false/);
  assert.ok(pilot.indexOf('signing-pilot.mjs prepare')<pilot.indexOf('uses: actions/attest@'));
  assert.ok(pilot.indexOf('uses: actions/attest@')<pilot.indexOf('signing-pilot.mjs verify'));
});

function coordinatedReleaseFixture(){
  const f=signingFixture(),p=structuredClone(f.p);
  const job="n4-release-signing",approvalStep="Reserve protected release signing",
    legacyStep="Attest approved legacy anchor",buildStep="Attest approved public build";
  const skippedJobs=["n4-pilot-preparation","n4-production-apply","n4-signing-pilot","production-only-worker"];
  const rule={workflowId:451191301,event:"workflow_dispatch",actor:"martinirrgeher-cloud",
    jobs:[{name:job,steps:["Validate protected inputs",approvalStep,legacyStep,buildStep]}],skippedJobs};
  const signer=signingStep=>({identity:{workflowPath:".github/workflows/ulc-linz-production-only-release.yml",controllerSha:p.candidate.sourceSha},
    runId:21,rule:structuredClone(rule),signingJob:job,signingJobKey:job,signingStep,approvalStep});
  p.legacySigner=signer(legacyStep);p.buildSigner=signer(buildStep);
  const policyBytes=Buffer.from(JSON.stringify(p)),inputs={...f.inputs,policyBytes,expectedPolicySha256:hash(policyBytes)};
  const prep=prepareSigningInputs({...inputs,now:f.now});
  const claim=x=>[{verificationResult:{statement:{_type:"https://in-toto.io/Statement/v1",predicateType:x.predicateType,
    subject:[{digest:{sha256:x.subjectSha256}}],predicate:structuredClone(x.predicate)}}}];
  const provision=syntheticProvisionFixture(p,"build",f.now,f.inputs.legacyAnchorBytes);
  provision.environment.GITHUB_TRIGGERING_ACTOR=rule.actor;
  const approval={...syntheticApprovalFixture(provision,p,f.now),inputs:{legacyObservation:provision.legacyObservation,artifact:inputs.artifact,productionConfig:inputs.productionConfig}};
  const owner={id:237611517,login:rule.actor,type:"User"},repo={id:1331284462,full_name:"martinirrgeher-cloud/appbasis"};
  const base={run_id:21,head_sha:p.legacySigner.identity.controllerSha,run_attempt:1};
  const record=complete=>{
    const run={id:21,workflow_id:rule.workflowId,event:rule.event,head_sha:base.head_sha,head_branch:"main",path:p.legacySigner.identity.workflowPath,
      repository:repo,head_repository:repo,actor:owner,triggering_actor:owner,run_attempt:1,status:complete?"completed":"in_progress",
      conclusion:complete?"success":null,created_at:signAt(-10000),updated_at:signAt(complete?-100:-1000)};
    const jobRecord={...base,id:121,name:job,status:complete?"completed":"in_progress",conclusion:complete?"success":null,started_at:signAt(-9000),completed_at:complete?signAt(-100):null,
      steps:[{name:"Validate protected inputs",number:1,status:"completed",conclusion:"success",started_at:signAt(-8999),completed_at:signAt(-7000)},
        {name:approvalStep,number:2,status:complete?"completed":"in_progress",conclusion:complete?"success":null,started_at:signAt(-5000),completed_at:complete?signAt(-1500):null},
        {name:legacyStep,number:3,status:complete?"completed":"queued",conclusion:complete?"success":null,started_at:complete?signAt(-1400):null,completed_at:complete?signAt(-1000):null},
        {name:buildStep,number:4,status:complete?"completed":"queued",conclusion:complete?"success":null,started_at:complete?signAt(-900):null,completed_at:complete?signAt(-200):null}]};
    return {run,inventory:{total_count:5,jobs:[jobRecord,...skippedJobs.map((name,i)=>({...base,id:200+i,name,status:"completed",conclusion:"skipped",steps:[]}))]}};
  };
  approval.records={legacy:record(false),build:record(false)};
  const signing={legacyResult:claim(prep.legacy),buildResult:claim(prep.build),records:{legacy:record(true),build:record(true)}};
  return {p,inputs,approval,signing,now:f.now};
}
test("N4.6 protected coordinated signer accepts exactly skipped sibling modes and two later distinct signing steps",()=>{
  const f=coordinatedReleaseFixture(),delivery=inspectSigningApprovalDelivery(f.approval);
  const e=inspectPreparedSigningEvidence({...f.signing,inputs:f.inputs,now:f.now});
  assert.equal(delivery.receipt.legacyJobId,delivery.receipt.buildJobId);assert.equal(e.legacyRun.signingJobId,e.buildRun.signingJobId);
  assert.notEqual(e.legacyRun.signingStep,e.buildRun.signingStep);assert.equal(e.signatureVerified,false);assert.equal(delivery.allowsRelease,false);
  for(const mutate of [
    f=>f.approval.records.legacy.inventory.jobs[1].conclusion="success",
    f=>f.approval.records.legacy.inventory.jobs[1].steps.push({name:"Unexpected",number:1}),
    f=>f.approval.records.build.inventory.jobs[2].name="foreign",
    f=>f.approval.records.build.inventory.jobs[0].steps[2].status="in_progress",
    f=>f.approval.records.legacy.run.triggering_actor.id=99,
    f=>f.approval.environment.GITHUB_TRIGGERING_ACTOR="other",
  ]){const x=coordinatedReleaseFixture();mutate(x);assert.throws(()=>inspectSigningApprovalDelivery(x.approval),/STOP/);}
  for(const mutate of [
    f=>f.signing.records.legacy.inventory.jobs[1].conclusion="success",
    f=>f.signing.records.legacy.inventory.jobs[1].steps.push({name:"Unexpected",number:1}),
    f=>f.signing.records.build.inventory.jobs[2].name="foreign",
    f=>f.signing.records.legacy.inventory.jobs[0].steps[2].started_at=signAt(-1600),
    f=>f.signing.records.legacy.inventory.jobs[0].steps[3].started_at=signAt(-1100),
    f=>f.signing.records.build.inventory.jobs[0].steps[3].conclusion="skipped",
    f=>f.signing.records.build.run.triggering_actor.id=99,
    f=>f.signing.records.build.inventory.jobs[0].steps[1].completed_at=signAt(-3000),
  ]){const x=coordinatedReleaseFixture();mutate(x);assert.throws(()=>inspectPreparedSigningEvidence({...x.signing,inputs:x.inputs,now:x.now}),/STOP/);}
  for(const mutate of [
    p=>p.buildSigner.signingStep=p.legacySigner.signingStep,
    p=>p.buildSigner.runId++,
    p=>{p.legacySigner.identity.controllerSha=p.buildSigner.identity.controllerSha="7".repeat(40);},
    p=>p.legacySigner.rule.skippedJobs.push("foreign"),
    p=>p.legacySigner.rule.skippedJobs.pop(),
    p=>p.buildSigner.rule.jobs[0].steps.reverse(),
    p=>p.buildSigner.rule.actor="other",
    p=>p.buildSigner.identity.workflowPath=".github/workflows/other.yml",
  ]){const x=coordinatedReleaseFixture();mutate(x.p);repin(x);assert.throws(()=>prepareSigningInputs({...x.inputs,now:x.now}),/STOP/);}
});
test("N4.6 coordinated two-step signer composes existing reservation, signature readback, upload and activation fences (synthetic only)",async()=>{
  const f=coordinatedReleaseFixture(),final=finalFixture();
  final.args.approval=f.approval;final.args.signing=f.signing;
  const result=await exerciseFinalSource(final.args);
  assert.equal(final.records.size,6);assert.deepEqual(final.calls,["sign","before","upload","after-upload","activate","after"]);
  assert.equal(result.syntheticOnly,true);assert.equal(result.signatureVerified,false);assert.equal(result.allowsRelease,false);
  await assert.rejects(()=>exerciseFinalSource(final.args),/CREATE_CONFLICT/);
});

test("N4.6 protected future signing job cannot write or read upload, activation or cutover records",async t=>{
  const original=administrativeFixture(),env={ULC_N4_LEDGER_ADMIN_OBSERVATION:original.args.raw,ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256:original.args.pin,
    GH_TOKEN:"fixture-not-real",GITHUB_WORKFLOW_SHA:original.args.sourceSha,GITHUB_SHA:original.args.sourceSha,
    GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",GITHUB_REF:"refs/heads/main",GITHUB_EVENT_NAME:"workflow_dispatch",
    GITHUB_ACTOR:"martinirrgeher-cloud",GITHUB_TRIGGERING_ACTOR:"martinirrgeher-cloud",
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main",
    GITHUB_JOB:"n4-release-signing",GITHUB_RUN_ATTEMPT:"1",ULC_N4_FINAL_LEDGER_CONFIRMATION:"PROTECTED-ULC-N4-RESERVE-ONLY",ULC_N4_LEDGER_ADMIN_TOKEN:undefined};
  const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  for(const [k,v] of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  const calls=[],tags=new Map(),refs=new Map();
  const mock=t.mock.method(globalThis,"fetch",async(url,o)=>{
    const base="https://api.github.com/repos/martinirrgeher-cloud/appbasis",path=url.slice(base.length);
    assert.ok(url.startsWith(base));calls.push([o.method,path]);let r,status=200;
    if(path==="")r=original.f.repository;
    else if(path==="/git/ref/heads/main")r={ref:"refs/heads/main",object:{type:"commit",sha:original.args.sourceSha}};
    else if(path.startsWith("/rulesets?"))r=original.f.inventory;
    else if(path==="/rulesets/22")r=original.args.live.immutable;
    else if(path==="/git/tags"&&o.method==="POST"){const b=JSON.parse(o.body),sha=String(tags.size+1).repeat(40);r={tag:b.tag,sha,message:b.message,object:{sha:b.object,type:b.type}};tags.set(sha,r);status=201;}
    else if(path==="/git/refs"&&o.method==="POST"){const b=JSON.parse(o.body);r={ref:b.ref,object:{sha:b.sha,type:"tag"}};refs.set(b.ref,r);status=201;}
    else if(path.startsWith("/git/ref/tags/"))r=refs.get("refs/tags/"+path.slice("/git/ref/tags/".length));
    else if(path.startsWith("/git/tags/"))r=tags.get(path.slice("/git/tags/".length));
    else assert.fail("foreign network request");
    return new Response(JSON.stringify(r),{status});
  });
  const key=s=>"ulc-n4-"+"a".repeat(64)+"-"+s,raw=Buffer.from('{"synthetic":true}');
  try{
    const store=protectedFinalStore();
    for(const stage of ["readback","upload-start","activation-start","cutover"]){
      await assert.rejects(()=>store.createOnly(key(stage),raw),/INPUT/);await assert.rejects(()=>store.readDigest(key(stage)),/KEY/);
    }
    assert.equal(calls.length,0);
    for(const stage of ["reservation","sign-start"]){assert.equal(await store.createOnly(key(stage),raw),true);assert.equal(await store.readDigest(key(stage)),hash(raw));}
    assert.equal(calls.filter(([method])=>method==="POST").length,4);
    process.env.ULC_N4_FINAL_LEDGER_CONFIRMATION="PROTECTED-ULC-N4-LEDGER-ONLY";assert.throws(()=>protectedFinalStore(),/CONTEXT/);
    process.env.GITHUB_JOB="production-only-worker";process.env.ULC_N4_FINAL_LEDGER_CONFIRMATION="PROTECTED-ULC-N4-RESERVE-ONLY";assert.throws(()=>protectedFinalStore(),/CONTEXT/);
  }finally{mock.mock.restore();for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

test('N4.6 protected owner dispatch derives run-bound grant only from exact independently pinned intent',async()=>{
  const {inspectCoordinatedDispatchApproval}=await import('./ulc-linz-release-signing-approval.mjs');
  const f=coordinatedReleaseFixture(),e={...f.approval.environment},records=structuredClone(f.approval.records.legacy);
  for(const k of ['ULC_N4_SIGNING_APPROVAL_CHANNEL','ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256','ULC_N4_PRIVATE_SIGNING_GRANT','ULC_N4_PRIVATE_SIGNING_GRANT_SHA256'])delete e[k];
  e.ULC_N4_RELEASE_SIGNING_CONFIRMATION='ULC-N4-RELEASE-SIGN:'+e.GITHUB_SHA+':'+e.ULC_N4_SIGNING_INTENT_SHA256;
  records.run.display_title=e.ULC_N4_RELEASE_SIGNING_CONFIRMATION;
  const args={environment:e,records,inputs:f.approval.inputs,now:f.now};
  const r=inspectCoordinatedDispatchApproval(args),g=JSON.parse(r.grantJson);
  assert.equal(g.legacyRunId,21);assert.equal(g.buildRunId,21);assert.equal(r.receipt.legacyJobId,121);
  assert.equal(r.receipt.dispatchSha256,hash(e.ULC_N4_RELEASE_SIGNING_CONFIRMATION));assert.equal(r.approvalReadVerified,false);assert.equal(r.allowsRelease,false);
  for(const mutate of [
    x=>x.records.run.display_title+=':other',
    x=>x.environment.ULC_N4_RELEASE_SIGNING_CONFIRMATION+=':other',
    x=>x.environment.ULC_N4_SIGNING_INTENT+=' ',
    x=>x.environment.GITHUB_RUN_ID='22',
    x=>x.records.run.actor.id=1,
    x=>x.records.run.triggering_actor.id=1,
    x=>x.records.run.run_attempt=2,
    x=>x.environment.ULC_N4_PRIVATE_SIGNING_GRANT='foreign',
    x=>x.now+=300000,
  ]){const v=structuredClone(args);v.inputs.legacyObservation.subjectBytes=Buffer.from(v.inputs.legacyObservation.subjectBytes);v.inputs.artifact=Buffer.from(v.inputs.artifact);mutate(v);assert.throws(()=>inspectCoordinatedDispatchApproval(v),/STOP/);}
});

test('N4.6 encrypted retention uses randomized authenticated ciphertext and independent ledger/run/job binding',async()=>{
  const {sealPrivateReservation,openPrivateReservation}=await import('./ulc-linz-release-private-retention.mjs');
  const raw=Buffer.from(JSON.stringify({private:'private production configuration must never appear in artifact'}));
  const binding={repositoryId:1331284462,sourceSha:'a'.repeat(40),runId:21,jobId:121,anchorSha256:'b'.repeat(64),recordSha256:hash(raw)};
  const keyHex='c'.repeat(64),args={raw,keyHex,binding},sealed=sealPrivateReservation(args);
  assert.ok(!sealed.includes(raw)&&!sealed.includes(Buffer.from(keyHex)));
  assert.notDeepEqual(sealed,sealPrivateReservation(args));
  assert.deepEqual(openPrivateReservation({sealed,keyHex,binding}),raw);
  for(const field of ['sourceSha','runId','jobId','anchorSha256','recordSha256']){
    const b={...binding,[field]:typeof binding[field]==='number'?binding[field]+1:'d'.repeat(binding[field].length)};
    assert.throws(()=>openPrivateReservation({sealed,keyHex,binding:b}),/STOP/);
  }
  for(const i of [0,20,45,sealed.length-18,sealed.length-1]){
    const tampered=Buffer.from(sealed);tampered[i]^=1;
    assert.throws(()=>openPrivateReservation({sealed:tampered,keyHex,binding}),/STOP/);
  }
  assert.throws(()=>openPrivateReservation({sealed:sealed.subarray(0,-1),keyHex,binding}),/STOP/);
  assert.throws(()=>openPrivateReservation({sealed,keyHex:'e'.repeat(64),binding}),/STOP/);
  assert.throws(()=>sealPrivateReservation({...args,raw:Buffer.from('other')}),/STOP/);
  assert.throws(()=>sealPrivateReservation({...args,keyHex:'0'.repeat(64)}),/STOP/);
});

test('N4.6 protected remote artifact readback binds API identity, archive digest and sole ciphertext member; no real network',async t=>{
  const {sealPrivateReservation,downloadProtectedReservationArtifact,inspectPrivateReservationArtifactInventory}=await import('./ulc-linz-release-private-retention.mjs');
  const {spawnSync}=await import('node:child_process');
  const raw=Buffer.from('private synthetic record'),binding={repositoryId:1331284462,sourceSha:'a'.repeat(40),runId:21,jobId:121,anchorSha256:'b'.repeat(64),recordSha256:hash(raw)};
  const keyHex='c'.repeat(64),dir=mkdtempSync(join(tmpdir(),'n46-private-'));
  const opts={GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:binding.sourceSha,GITHUB_WORKFLOW_SHA:binding.sourceSha,
    GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main',
    GITHUB_ACTOR:'martinirrgeher-cloud',GITHUB_TRIGGERING_ACTOR:'martinirrgeher-cloud',GITHUB_JOB:'production-only-worker',
    GH_TOKEN:'synthetic-token-not-real',ULC_N4_RETENTION_KEY:keyHex,RUNNER_TEMP:dir};
  const prior=Object.fromEntries(Object.keys(opts).map(k=>[k,process.env[k]])),oldFetch=globalThis.fetch;
  for(const [k,v] of Object.entries(opts))process.env[k]=v;
  t.after(()=>{globalThis.fetch=oldFetch;for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});});
  const file='reservation.n46.sealed';writeFileSync(join(dir,file),sealPrivateReservation({raw,keyHex,binding}));
  const z=spawnSync('zip',['-q','-0','artifact.zip',file],{cwd:dir});assert.equal(z.status,0);
  const archive=readFileSync(join(dir,'artifact.zip')),now=Date.now(),api='https://api.github.com/repos/martinirrgeher-cloud/appbasis';
  const record={id:123,name:'ulc-n4-private-reservation-21',url:api+'/actions/artifacts/123',archive_download_url:api+'/actions/artifacts/123/zip',
    expired:false,size_in_bytes:archive.length,digest:'sha256:'+hash(archive),created_at:new Date(now-1000).toISOString(),
    updated_at:new Date(now-1000).toISOString(),expires_at:new Date(now+100000).toISOString(),
    workflow_run:{id:21,repository_id:1331284462,head_repository_id:1331284462,head_branch:'main',head_sha:binding.sourceSha}};
  const inventory={total_count:1,artifacts:[record]};let reads=0,mode='ok';
  globalThis.fetch=async (url,options)=>{
    const u=String(url);
    if(u===api+'/actions/runs/21/artifacts?per_page=100&page=1'){
      reads++;const v=structuredClone(inventory);if(mode==='drift'&&reads===2)v.artifacts[0].id=124;
      assert.equal(options.headers.Authorization,'Bearer synthetic-token-not-real');
      return new Response(JSON.stringify(v));
    }
    if(u===api+'/actions/artifacts/123/zip')return new Response(null,{status:302,headers:{location:mode==='redirect'?'https://evil.invalid/f':'https://productionresultsa.blob.core.windows.net/test'}});
    assert.equal(u,'https://productionresultsa.blob.core.windows.net/test');assert.equal(options.headers,undefined);
    const bytes=Buffer.from(archive);if(mode==='bytes')bytes[10]^=1;
    return new Response(bytes);
  };
  assert.deepEqual(await downloadProtectedReservationArtifact({binding}),raw);assert.equal(reads,2);
  for(const m of ['drift','redirect','bytes']){mode=m;reads=0;await assert.rejects(()=>downloadProtectedReservationArtifact({binding}),/STOP/);}
  for(const mutate of [
    v=>v.total_count++,
    v=>v.artifacts.push(structuredClone(v.artifacts[0])),
    v=>v.artifacts[0].expired=true,
    v=>v.artifacts[0].workflow_run.id++,
    v=>v.artifacts[0].workflow_run.head_repository_id++,
    v=>v.artifacts[0].updated_at=new Date(now).toISOString(),
    v=>v.artifacts[0].digest='sha256:'+'0'.repeat(64),
  ]){const v=structuredClone(inventory);mutate(v);assert.throws(()=>inspectPrivateReservationArtifactInventory(v,binding,now),/STOP/);}
});

test('N4.6 owner dispatch, sealed reservation, completed signer evidence and synthetic upload/cutover compose without release authority',async()=>{
  const {inspectCoordinatedDispatchApproval}=await import('./ulc-linz-release-signing-approval.mjs');
  const f=coordinatedReleaseFixture(),final=finalFixture(),e=f.approval.environment;
  for(const k of ['ULC_N4_SIGNING_APPROVAL_CHANNEL','ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256','ULC_N4_PRIVATE_SIGNING_GRANT','ULC_N4_PRIVATE_SIGNING_GRANT_SHA256'])delete e[k];
  e.ULC_N4_RELEASE_SIGNING_CONFIRMATION='ULC-N4-RELEASE-SIGN:'+e.GITHUB_SHA+':'+e.ULC_N4_SIGNING_INTENT_SHA256;
  for(const r of Object.values(f.approval.records))r.run.display_title=e.ULC_N4_RELEASE_SIGNING_CONFIRMATION;
  const delivery=inspectCoordinatedDispatchApproval({...f.approval,records:f.approval.records.legacy});
  const p=prepareSigningInputs({...f.inputs,policyBytes:Buffer.from(delivery.policyJson),expectedPolicySha256:delivery.receipt.policySha256,now:f.now});
  f.signing.legacyResult[0].verificationResult.statement.predicate=p.legacy.predicate;
  f.signing.buildResult[0].verificationResult.statement.predicate=p.build.predicate;
  for(const r of Object.values(f.signing.records)){
    r.run.display_title=e.ULC_N4_RELEASE_SIGNING_CONFIRMATION;r.run.updated_at=signAt(4000);
    const j=r.inventory.jobs[0];j.completed_at=signAt(3000);j.steps[1].completed_at=signAt(500);
    j.steps[2].started_at=signAt(500);j.steps[2].completed_at=signAt(1000);
    j.steps[3].started_at=signAt(1000);j.steps[3].completed_at=signAt(2000);
  }
  final.args.approval=f.approval;final.args.signing=f.signing;final.args.dispatchRetention={syntheticKeyHex:'c'.repeat(64),readbackNow:f.now+5000};
  const r=await exerciseFinalSource(final.args);
  assert.equal(final.records.size,6);assert.deepEqual(final.calls,['sign','before','upload','after-upload','activate','after']);
  assert.equal(r.signatureVerified,false);assert.equal(r.allowsRelease,false);
  await assert.rejects(()=>exerciseFinalSource(final.args),/CREATE_CONFLICT/);
});

import {parseN46Confirmation,protectedN46Mode,protectedN46ControllerMode,inspectN46Run,inspectN46Job,inspectN46DispatchHistory,N46_SIGNER_STEPS,N46_WORKFLOW,N46_WORKFLOW_ID} from './ulc-linz-release-n46-protocol.mjs';
import {inspectN46CandidatePackage,inspectN46SignedPackage,n46JsDigest,inspectN46ProviderModules} from './ulc-linz-release-n46-runtime.mjs';
import {canonicalN46Receipt} from './ulc-linz-release-final-controller.mjs';
test('N4.6 protected three-mode history, exact owner and job inventory, no replay',()=>{
  const sha='a'.repeat(40),pin='b'.repeat(64),repo={id:1331284462,full_name:'martinirrgeher-cloud/appbasis'},actor={id:237611517,login:'martinirrgeher-cloud',type:'User'};
  const titles=['ULC-N4-RELEASE-PREPARE:'+sha,'ULC-N4-RELEASE-SIGN:'+sha+':'+pin+':1:'+pin,'ULC-N4-RELEASE-APPLY:'+sha+':2:'+pin];
  const runs=titles.map((display_title,i)=>({display_title,id:i+1,workflow_id:N46_WORKFLOW_ID,path:N46_WORKFLOW,event:'workflow_dispatch',head_branch:'main',head_sha:sha,actor,triggering_actor:actor,repository:repo,head_repository:repo,run_attempt:1,status:i===2?'in_progress':'completed',conclusion:i===2?null:'success'}));
  const m=parseN46Confirmation(titles[2],sha);
  assert.equal(inspectN46DispatchHistory({workflow_runs:runs,total_count:3},m,3).sign.id,2);
  for(const mutate of [r=>r[0].run_attempt=2,r=>r[1].display_title=titles[1].replace(':1:',':9:'),r=>r[1].conclusion='failure',r=>r[2].triggering_actor={...actor,id:99},r=>r.push(r[0])]){
    const rows=structuredClone(runs);mutate(rows);assert.throws(()=>inspectN46DispatchHistory({workflow_runs:rows,total_count:rows.length},m,3),/STOP/);
  }
  const e={PRODUCTION_OPERATOR_GO:titles[2],GITHUB_SHA:sha,GITHUB_REPOSITORY:repo.full_name,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR:actor.login,GITHUB_TRIGGERING_ACTOR:actor.login,GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_SHA:sha,GITHUB_WORKFLOW_REF:repo.full_name+'/'+N46_WORKFLOW+'@refs/heads/main',GITHUB_JOB:m.job,GITHUB_RUN_ID:'3'};
  assert.equal(protectedN46Mode(e).mode,'apply');assert.throws(()=>protectedN46Mode({...e,GITHUB_JOB:'production-only-worker'}),/STOP/);
  const jobs=['n4-pilot-preparation','n4-signing-pilot','n4-release-signing','production-only-worker','n4-production-apply'].map((name,i)=>({name,id:i+10,run_id:2,head_sha:sha,run_attempt:1,status:'completed',conclusion:name==='n4-release-signing'?'success':'skipped',steps:name==='n4-release-signing'?N46_SIGNER_STEPS.map((name,i)=>({name,number:i+1,status:'completed',conclusion:'success'})):[]}));
  assert.equal(inspectN46Job({jobs,total_count:5},2,sha,'sign',N46_SIGNER_STEPS),12);
  for(const mutate of [j=>j[0].conclusion='success',j=>j[2].steps.pop(),j=>j[2].steps[1].number=1,j=>j[4].steps.push({name:'unexpected'})]){
    const rows=structuredClone(jobs);mutate(rows);assert.throws(()=>inspectN46Job({jobs:rows,total_count:5},2,sha,'sign',N46_SIGNER_STEPS),/STOP/);
  }
});
test('N4.6 controller closes legacy normal release before and after the first generic receipt',()=>{
  const sha='a'.repeat(40),pin='b'.repeat(64),e={GITHUB_SHA:sha,GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR:'martinirrgeher-cloud',
    GITHUB_TRIGGERING_ACTOR:'martinirrgeher-cloud',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_SHA:sha,
    GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/'+N46_WORKFLOW+'@refs/heads/main',GITHUB_JOB:'production-only-worker',GITHUB_RUN_ID:'3'};
  for(const confirmation of ['ULC-PRODUCTION-ONLY-APPROVED','ULC-PRODUCTION-ONLY-APPROVED:'+sha,'ULC-V28-MIGRATION-APPROVED:'+sha,'ULC-N4-RELEASE-APPLY:'+sha+':2:'+pin,'']){
    assert.throws(()=>protectedN46ControllerMode({...e,PRODUCTION_OPERATOR_GO:confirmation}),/STOP/);
  }
  const recovery={...e,PRODUCTION_OPERATOR_GO:'ULC-AP18-RECOVERY-APPROVED:'+sha};
  assert.equal(protectedN46ControllerMode(recovery),'ap18-recovery');
  for(const drift of [{GITHUB_TRIGGERING_ACTOR:'other'},{GITHUB_WORKFLOW_SHA:'c'.repeat(40)},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'n4-production-apply'},{GITHUB_RUN_ID:'0'},{PRODUCTION_OPERATOR_GO:'ULC-AP18-RECOVERY-APPROVED:'+'c'.repeat(40)}]){
    assert.throws(()=>protectedN46ControllerMode({...recovery,...drift}),/STOP/);
  }
  assert.equal(protectedN46ControllerMode({...e,GITHUB_JOB:'n4-pilot-preparation',PRODUCTION_OPERATOR_GO:'ULC-N4-RELEASE-PREPARE:'+sha}),'prepare');
  assert.equal(protectedN46ControllerMode({...e,GITHUB_JOB:'n4-production-apply',PRODUCTION_OPERATOR_GO:'ULC-N4-RELEASE-APPLY:'+sha+':2:'+pin}),'apply');
  assert.throws(()=>protectedN46ControllerMode({...e,GITHUB_JOB:'n4-release-signing',PRODUCTION_OPERATOR_GO:'ULC-N4-RELEASE-SIGN:'+sha+':'+pin+':1:'+pin}),/STOP/);
  const workflow=readFileSync(new URL('../.github/workflows/ulc-linz-production-only-release.yml',import.meta.url),'utf8');
  assert.doesNotMatch(workflow,/ULC-PRODUCTION-ONLY-APPROVED/);
  const runner=readFileSync(new URL('./ulc-linz-production-only-release.mjs',import.meta.url),'utf8');
  assert.match(runner,/const requireMutationMode=\(\)=>must\(\["apply","ap18-recovery"\].includes\(protectedN46ControllerMode/);
  assert.match(runner,/async function upload\(\)\{\s*guard\(\);requireMutationMode\(\);must\(!recoveryRequested\(\)/);
});
test('N4.6 candidate, signed input and provider module bytes are individually pinned (synthetic only)',()=>{
  const f=signingFixture(),a=JSON.parse(f.inputs.legacyAnchorBytes),sourceSha=f.p.candidate.sourceSha,rule={workflowId:N46_WORKFLOW_ID,event:'workflow_dispatch',actor:'martinirrgeher-cloud',jobs:[{name:'n4-release-signing',steps:N46_SIGNER_STEPS}],skippedJobs:['n4-pilot-preparation','n4-production-apply','n4-signing-pilot','production-only-worker']};
  const signer=signingStep=>({identity:{workflowPath:N46_WORKFLOW,controllerSha:sourceSha},rule,signingJob:'n4-release-signing',signingJobKey:'n4-release-signing',signingStep,approvalStep:'Reserve protected release signing'});
  const intent={format:'ulc-n44f-signing-intent-v1',legacyAnchorSha256:hash(f.inputs.legacyAnchorBytes),candidate:f.p.candidate,uploadPolicy:f.p.uploadPolicy,legacySigner:signer('Attest approved legacy anchor'),buildSigner:signer('Attest approved public build'),maxBuildAgeMs:3600000};
  const candidate={format:'ulc-n46-candidate-v1',intent,legacyTrust:{deploymentId:a.legacy.deploymentId,runId:a.legacy.runId,workflowId:a.legacy.workflowId,sourceSha:a.legacy.sourceSha,activeWorkerVersion:a.legacy.activeWorkerVersion},legacyAnchor:f.inputs.legacyAnchorBytes.toString('base64'),workerArtifact:f.inputs.artifact.toString('base64'),productionConfig:f.inputs.productionConfig,bundleDigest:n46JsDigest(f.inputs.artifact,f.p.uploadPolicy)};
  const raw=x=>Buffer.from(JSON.stringify(x));
  const c=inspectN46CandidatePackage(raw(candidate));assert.equal(c.intentSha256,hash(raw(intent)));
  const signed={format:'ulc-n46-signed-v1',candidate,pins:{reservationSha256:'c'.repeat(64),signStartSha256:'d'.repeat(64),legacyAnchorSha256:intent.legacyAnchorSha256,signerRunId:1,signerJobId:2},legacyBundle:'YQ==',buildBundle:'Yg=='};
  assert.equal(inspectN46SignedPackage(raw(signed)).pins.signerRunId,1);
  for(const mutate of [x=>x.candidate.bundleDigest='0'.repeat(64),x=>x.candidate.legacyTrust.runId++,x=>x.candidate.intent.buildSigner.rule.skippedJobs.pop(),x=>x.pins.legacyAnchorSha256='f'.repeat(64)]){
    const x=structuredClone(signed);mutate(x);assert.throws(()=>inspectN46SignedPackage(raw(x)),/STOP/);
  }
  const u=intent.uploadPolicy,version='01234567-1234-1234-1234-0123456789ab',parts=inspectPublicUpload(c.artifact,{sourceSha:u.sourceSha,treeSha:u.treeSha,targetSha256:u.targetSha256,metadataSha256:u.metadataSha256},u.workerArtifactSha256).parts;
  const response={success:true,result:{id:version,main_module:'canonical-protected.js',modules:parts.filter(p=>p.name!=='metadata').map(p=>({name:p.name,content_type:p.type,content_base64:p.bytes.toString('base64')}))}};
  assert.equal(inspectN46ProviderModules(response,version,c),true);
  response.result.modules[0].content_base64='YQ==';assert.throws(()=>inspectN46ProviderModules(response,version,c),/STOP/);
  const predecessor={kind:'ulc-first-successor-legacy-link-v1',legacyAnchorSha256:intent.legacyAnchorSha256,reservationSha256:'a'.repeat(64),approvalReceiptSha256:'b'.repeat(64),readbackSha256:'c'.repeat(64),uploadStartSha256:'d'.repeat(64),activationSha256:'e'.repeat(64)};
  const receipt=canonicalN46Receipt({candidate:intent.candidate,predecessor,activeWorkerVersion:version,runId:3,recordedAt:signAt(0)});
  assert.equal(receipt.receipt.previousReceiptSha256,hash(raw(predecessor)));assert.equal(receipt.receipt.runId,3);
  assert.notEqual(receipt.receiptSha256,canonicalN46Receipt({candidate:intent.candidate,predecessor,activeWorkerVersion:version,runId:4,recordedAt:signAt(0)}).receiptSha256);
});
test('N4.6 existing workflow isolates prepare, sign, apply and exact completion order',()=>{
  const w=readFileSync(new URL('../.github/workflows/ulc-linz-production-only-release.yml',import.meta.url),'utf8'),[before,tail]=w.split(/^  n4-release-signing:\n/m),[sign,apply]=tail.split(/^  n4-production-apply:\n/m);
  assert.doesNotMatch(before,/ULC_N4_FINAL_UPLOAD_CONFIRMATION/);
  assert.doesNotMatch(sign,/CLOUDFLARE_API_WRITE_TOKEN|deployments: write|production-only-release\.mjs (?:upload|deploy|record)/);
  assert.match(sign,/Retain encrypted reservation[\s\S]*Verify retained reservation[\s\S]*Attest approved legacy anchor[\s\S]*Attest approved public build[\s\S]*Retain encrypted signed release inputs/);
  assert.match(apply,/n46-apply-inputs[\s\S]*release\.mjs upload[\s\S]*release\.mjs deploy[\s\S]*release\.mjs record[\s\S]*Attest N4 release receipt[\s\S]*n46-seal-receipt[\s\S]*Retain encrypted final N4 receipt[\s\S]*n46-publish-receipt/);
  assert.doesNotMatch(apply,/release\.mjs (?:build|migrate-v28)|LEDGER_ADMIN_TOKEN/);
  assert.equal((w.match(/^on:/mg)||[]).length,1);
});

import {inspectN46ReceiptRow,inspectN46CompletionPackage,inspectGenericLivePredecessor} from './ulc-linz-release-n46-successor.mjs';
import {canonicalGenericPredecessor,parseReleasePredecessor,parseLegacyTransitionSubject,GENERIC_PREDECESSOR_KIND,GENERIC_PREDECESSOR_PREDICATE} from './ulc-linz-release-transition-contract.mjs';
test('N4.6 completed generic predecessor preserves exact prior receipt hash, public evidence and live ACL (synthetic only)',()=>{
  const f=signingFixture(),a=JSON.parse(f.inputs.legacyAnchorBytes),source=f.p.candidate.sourceSha,anchorSha=hash(f.inputs.legacyAnchorBytes),version='01234567-1234-1234-1234-0123456789ac';
  const raw=x=>Buffer.from(JSON.stringify(x));
  const link={kind:'ulc-first-successor-legacy-link-v1',legacyAnchorSha256:anchorSha,reservationSha256:'a'.repeat(64),approvalReceiptSha256:'b'.repeat(64),readbackSha256:'c'.repeat(64),uploadStartSha256:'d'.repeat(64),activationSha256:'e'.repeat(64)};
  const receipt=canonicalN46Receipt({candidate:f.p.candidate,predecessor:link,activeWorkerVersion:version,runId:30,recordedAt:signAt(0)});
  const pack={format:'ulc-n46-final-receipt-package-v2',receipt:receipt.receiptBytes.toString('base64'),receiptBundle:'YQ==',predecessor:link,workerArtifact:f.inputs.artifact.toString('base64'),buildBundle:'Yg==',uploadPolicy:f.p.uploadPolicy,productionConfig:f.inputs.productionConfig,sourceRuntime:{v27Phase:'post',v27WorkerSourceSha:'9'.repeat(40),v28Anchor:null},priorAnchor:f.inputs.legacyAnchorBytes.toString('base64'),priorAnchorBundle:'Yw=='};
  const cut={format:'ulc-n44h-first-successor-cutover-v1',legacyAnchorSha256:anchorSha,previousSha256:link.activationSha256,predecessor:link,predecessorSha256:hash(raw(link)),receipt:receipt.receipt,receiptSha256:receipt.receiptSha256};
  const payload={kind:'ulc-generic-release-live-v1',receiptSha256:receipt.receiptSha256,previousReceiptSha256:receipt.receipt.previousReceiptSha256,sourceSha:source,targetSha256:receipt.receipt.targetSha256,activeWorkerVersion:version,runId:30,receiptPackageSha256:hash(raw(pack)),cutoverSha256:hash(raw(cut)),anchorSha256:anchorSha,signerRunId:29,receiptArchiveSha256:"f".repeat(64)};
  const bot={login:'github-actions[bot]',type:'Bot'},environment='ulc-linz-production-only-evidence',row={id:31,creator:bot,environment,sha:source,payload,created_at:signAt(1000)};
  const statuses=[{id:32,creator:bot,environment,state:'success',description:'ULC generic release LIVE verified',log_url:'https://github.com/martinirrgeher-cloud/appbasis/actions/runs/30',environment_url:'https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev',created_at:signAt(2000)}];
  const proof=inspectN46ReceiptRow(row,statuses),checked=inspectN46CompletionPackage(raw(pack),proof);
  assert.equal(checked.receipt.runId,30);
  for(const mutate of [x=>x.receipt='YQ==',x=>x.workerArtifact='Yg==',x=>x.priorAnchor='Yw==',x=>x.predecessor.activationSha256='f'.repeat(64),x=>x.sourceRuntime.v27Phase='pre']){
    const x=structuredClone(pack);mutate(x);assert.throws(()=>inspectN46CompletionPackage(raw(x),{...proof,receiptPackageSha256:hash(raw(x))}));
  }
  assert.throws(()=>inspectN46ReceiptRow({...row,payload:{...payload,signerRunId:30}},statuses),/STOP/);
  const {receiptArchiveSha256:removedArchivePin,...withoutArchive}=payload;
  assert.throws(()=>inspectN46ReceiptRow({...row,payload:withoutArchive},statuses),/STOP/);
  assert.throws(()=>inspectN46ReceiptRow(row,[...statuses,{...statuses[0]}]),/STOP/);
  const old={...checked,proof,jobId:33,workflowId:N46_WORKFLOW_ID},live={format:"ulc-release-bootstrap-v1",referenceValuesApproved:false,allowsRelease:false,deploymentAuthorized:false,provider:{providerReadPerformed:true,productionBuildSha:source,productionVersion:version,targetSha256:a.targetSha256,runtimeConfigSha256:a.runtimeConfigSha256,productionDatabaseSha256:a.databaseTargetSha256},database:{databaseReadPerformed:true,schema:a.schema,databaseTargetSha256:a.databaseTargetSha256,effectiveAclFormat:a.effectiveAclFormat,effectiveAclSha256:a.effectiveAclSha256}};
  const observed=inspectGenericLivePredecessor({first:old,live,last:old}),g=parseReleasePredecessor(observed.subjectBytes);
  assert.equal(g.kind,GENERIC_PREDECESSOR_KIND);assert.equal(g.prior.receiptSha256,receipt.receiptSha256);assert.throws(()=>parseLegacyTransitionSubject(observed.subjectBytes),/STOP/);
  assert.ok(canonicalGenericPredecessor(g).equals(observed.subjectBytes));
  assert.throws(()=>inspectGenericLivePredecessor({first:old,live:{...live,database:{...live.database,effectiveAclSha256:'f'.repeat(64)}},last:old}),/STOP/);
  assert.throws(()=>inspectGenericLivePredecessor({first:old,live,last:{...old,proof:{...proof,statusId:99}}}),/STOP/);
  const nextLink={kind:'ulc-generic-successor-link-v1',previousReceiptSha256:receipt.receiptSha256,legacyAnchorSha256:observed.anchorSha256,reservationSha256:'a'.repeat(64),approvalReceiptSha256:'b'.repeat(64),readbackSha256:'c'.repeat(64),uploadStartSha256:'d'.repeat(64),activationSha256:'e'.repeat(64)};
  const next=canonicalN46Receipt({candidate:{...f.p.candidate,sourceSha:'8'.repeat(40)},predecessor:nextLink,activeWorkerVersion:'01234567-1234-1234-1234-0123456789ad',runId:40,recordedAt:signAt(4000)});
  assert.equal(next.receipt.previousReceiptSha256,receipt.receiptSha256);
  assert.notEqual(next.receipt.previousReceiptSha256,next.predecessorSha256);
  const p={...f.p,legacyAnchorSha256:observed.anchorSha256};
  const policyBytes=raw(p),prepared=prepareSigningInputs({...f.inputs,legacyAnchorBytes:observed.subjectBytes,policyBytes,expectedPolicySha256:hash(policyBytes),now:f.now});
  assert.equal(prepared.legacy.predicateType,GENERIC_PREDECESSOR_PREDICATE);assert.equal(prepared.legacy.predicate.kind,GENERIC_PREDECESSOR_KIND);
  assert.equal(observed.allowsRelease,false);
});

test('N4.6 durable ciphertext-only Git archive: create once, read back, reuse without Actions artifacts and stop on drift (synthetic REST)',async t=>{
  const {retainN46DurableReceipt,readN46DurableReceipt}=await import('./ulc-linz-release-n46-durable.mjs');
  const {args,f}=administrativeFixture(),source=args.sourceSha,raw=Buffer.from('synthetic private receipt package (never a public Git object)'),
    p={sourceSha:source,runId:30,jobId:33,anchorSha256:'a'.repeat(64),receiptSha256:'b'.repeat(64),receiptPackageSha256:hash(raw),cutoverSha256:'c'.repeat(64)};
  const opts={GITHUB_REPOSITORY:'martinirrgeher-cloud/appbasis',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:source,GITHUB_WORKFLOW_SHA:source,GITHUB_RUN_ID:'30',
    GITHUB_WORKFLOW_REF:'martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main',
    GITHUB_ACTOR:'martinirrgeher-cloud',GITHUB_TRIGGERING_ACTOR:'martinirrgeher-cloud',GITHUB_JOB:'n4-production-apply',
    PRODUCTION_OPERATOR_GO:'ULC-N4-RELEASE-APPLY:'+source+':29:'+'d'.repeat(64),
    GH_TOKEN:'synthetic-token-not-real',ULC_N4_RETENTION_KEY:'e'.repeat(64),
    ULC_N4_LEDGER_ADMIN_OBSERVATION:args.raw,ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256:args.pin,
    ULC_N4_FINAL_RETENTION_MODE:'N46-ENCRYPTED-ARTIFACT',ULC_N4_FINAL_LEDGER_CONFIRMATION:'PROTECTED-ULC-N4-LEDGER-ONLY'};
  const prior=Object.fromEntries(Object.keys(opts).map(k=>[k,process.env[k]])),oldFetch=globalThis.fetch;
  Object.assign(process.env,opts);t.after(()=>{globalThis.fetch=oldFetch;for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  const api='https://api.github.com/repos/martinirrgeher-cloud/appbasis',name='ulc-n4-'+p.anchorSha256+'-receipt-archive',
    file='receipt.n46.sealed',git=(kind,b)=>createHash('sha1').update(kind+' '+b.length+'\0').update(b).digest('hex');
  let blob,tree,commit,tag,ref,mode='ok',posts=[],refReads=0;
  const response=(v,status=200)=>new Response(JSON.stringify(v),{status});
  globalThis.fetch=async (url,o)=>{
    assert.ok(url.startsWith(api));assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer synthetic-token-not-real');
    const path=url.slice(api.length),method=o.method;
    assert.doesNotMatch(path,/actions\/|deployments|\/git\/refs\/heads/);
    if(method==='POST'){
      posts.push(path);const b=JSON.parse(o.body);assert.ok(!o.body.includes(raw.toString())&&!o.body.includes(opts.ULC_N4_RETENTION_KEY));
      if(path==='/git/blobs'){
        assert.equal(b.encoding,'base64');const bytes=Buffer.from(b.content,'base64');
        assert.equal(bytes.includes(raw),false);
        blob={sha:git('blob',bytes),size:bytes.length,encoding:'base64',content:b.content.match(/.{1,60}/g).join('\n')+'\n'};
        return response({sha:blob.sha},201);
      }
      if(path==='/git/trees'){
        assert.deepEqual(b,{tree:[{path:file,mode:'100644',type:'blob',sha:blob.sha}]});
        tree={sha:git('tree',Buffer.concat([Buffer.from('100644 '+file+'\0'),Buffer.from(blob.sha,'hex')])),truncated:false,tree:[{...b.tree[0],size:blob.size}]};
        return response(tree,201);
      }
      if(path==='/git/commits'){
        assert.deepEqual(b.parents,[source]);assert.equal(b.tree,tree.sha);
        commit={sha:'1'.repeat(40),message:b.message,tree:{sha:b.tree},parents:b.parents.map(sha=>({sha}))};return response(commit,201);
      }
      if(path==='/git/tags'){
        assert.deepEqual({tag:b.tag,object:b.object,type:b.type},{tag:name,object:commit.sha,type:'commit'});
        tag={sha:'2'.repeat(40),tag:b.tag,message:b.message,object:{type:b.type,sha:b.object}};return response(tag,201);
      }
      if(path==='/git/refs'){
        assert.deepEqual(b,{ref:'refs/tags/'+name,sha:tag.sha});
        if(mode==='conflict'||ref)return response({},422);
        ref={ref:b.ref,object:{type:'tag',sha:b.sha}};return response(ref,201);
      }
      assert.fail('Unexpected write '+path);
    }
    assert.equal(method,'GET');
    if(path==='/git/ref/heads/main')return response({ref:'refs/heads/main',object:{type:'commit',sha:process.env.GITHUB_SHA}});
    if(path==='')return response(f.repository);
    if(path==='/rulesets?per_page=100&page=1&includes_parents=true')return response(f.inventory);
    if(path==='/rulesets/22')return response(mode==='rules'?{...f.immutable,enforcement:'disabled'}:f.immutable);
    if(path==='/git/ref/tags/'+name){refReads++;return mode==='missing'?response({},404):response(mode==='drift'&&refReads===2?{...ref,object:{type:'tag',sha:'3'.repeat(40)}}:ref);}
    if(path==='/git/tags/'+tag.sha)return response(mode==='tag'?{...tag,message:'f'.repeat(64)}:tag);
    if(path==='/git/commits/'+commit.sha)return response(mode==='parent'?{...commit,parents:[{sha:'4'.repeat(40)}]}:commit);
    if(path==='/git/trees/'+tree.sha)return response(mode==='tree'?{...tree,tree:[...tree.tree,tree.tree[0]]}:tree);
    if(path==='/git/blobs/'+blob.sha)return mode==='missingBlob'?response({},404):response(mode==='cipher'?{...blob,content:(blob.content[0]==='A'?'B':'A')+blob.content.slice(1)}:blob);
    assert.fail('Unexpected read '+path);
  };
  mode='conflict';await assert.rejects(()=>retainN46DurableReceipt({raw,expected:p}),/STOP/);assert.equal(ref,undefined);
  mode='ok';posts=[];const a=await retainN46DurableReceipt({raw,expected:p});
  assert.equal(a.archiveVerified,true);assert.equal(a.allowsRelease,false);
  assert.deepEqual(posts,['/git/blobs','/git/trees','/git/commits','/git/tags','/git/refs']);
  // Another protected preparation reads historical evidence, even when no
  // Actions archive endpoint is present. It cannot issue archive writes.
  const next='8'.repeat(40);Object.assign(process.env,{GITHUB_SHA:next,GITHUB_WORKFLOW_SHA:next,GITHUB_RUN_ID:'40',GITHUB_JOB:'n4-pilot-preparation',PRODUCTION_OPERATOR_GO:'ULC-N4-RELEASE-PREPARE:'+next});
  const expected={...p,receiptArchiveSha256:a.receiptArchiveSha256};posts=[];
  assert.deepEqual(await readN46DurableReceipt(expected),raw);
  for(const m of ['missing','missingBlob','drift','tag','parent','tree','cipher','rules']){
    mode=m;refReads=0;await assert.rejects(()=>readN46DurableReceipt(expected),/STOP/);
  }
  mode='ok';
  for(const q of [{...expected,jobId:34},{...expected,runId:31},{...expected,sourceSha:'7'.repeat(40)},{...expected,receiptPackageSha256:'f'.repeat(64)},{...expected,receiptArchiveSha256:'f'.repeat(64)},{...expected,cutoverSha256:'f'.repeat(64)}])
    await assert.rejects(()=>readN46DurableReceipt(q),/STOP/);
  process.env.ULC_N4_RETENTION_KEY='f'.repeat(64);await assert.rejects(()=>readN46DurableReceipt(expected),/AUTHENTICATION/);
  process.env.ULC_N4_RETENTION_KEY=opts.ULC_N4_RETENTION_KEY;
  await assert.rejects(()=>retainN46DurableReceipt({raw,expected:p}),/MODE/);
  assert.deepEqual(posts,[]);
  Object.assign(process.env,opts);await assert.rejects(()=>retainN46DurableReceipt({raw,expected:p}),/STOP/);
  assert.equal(posts.at(-1),'/git/refs');
});
test('N4.6 durable archive is mandatory before success publication and historical reuse',()=>{
  const controller=readFileSync(new URL('./ulc-linz-production-only-release.mjs',import.meta.url),'utf8').split('async function publishN46Receipt(){')[1].split('async function cleanup(){')[0];
  assert.match(controller,/await commitProtectedFinalCutover[\s\S]*await retainN46DurableReceipt[\s\S]*must\(archive.archiveVerified===true[\s\S]*receiptArchiveSha256:archive.receiptArchiveSha256[\s\S]*github\("\/deployments"/);
  assert.match(controller,/must\(archive.archiveVerified===true[^;]*;\s*await firstAttemptOnly\(\);\s*await sourceAndMainFence\(true\);\s*await assertN46FinalLivePublication\(s,final.c,\{native:false\}\);[\s\S]*const row=await github\("\/deployments"[\s\S]*await assertN46FinalLivePublication\(s,final.c,\{native:true\}\);\s*await github\("\/deployments\/"\+row.id\+"\/statuses"/);
  const fence=readFileSync(new URL('./ulc-linz-production-only-release.mjs',import.meta.url),'utf8').split('async function assertN46FinalLivePublication(')[1].split('async function publishN46Receipt(){')[0];
  for(const proof of ['requireV28UploadedBytes','inspectN46ProviderModules','requireV28WriteBoundary','verifyN46PostActivation','version(K04_STAGE_WORKER)','version(K04_PRODUCTION_WORKER)','bindings(K04_STAGE_WORKER','bindings(K04_PRODUCTION_WORKER','canary(K04_PRODUCTION_URL)','assertPermanentAfterDeploy','assertOriginsStillBound','/branches/main']){
    assert.ok(fence.includes(proof),proof);
  }
  const successor=readFileSync(new URL('./ulc-linz-release-n46-successor.mjs',import.meta.url),'utf8');
  assert.match(successor,/await readN46DurableReceipt\(\{\.\.\.p,jobId\}\)/);
  assert.doesNotMatch(successor,/downloadProtectedReservationArtifact/);
});
