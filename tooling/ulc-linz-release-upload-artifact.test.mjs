import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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
