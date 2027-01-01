/** Pinned real Wrangler fixture in existing CI; never opens a provider connection. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {capturePublicUpload,inspectPublicUpload,replayPublicUpload} from './ulc-linz-release-upload-artifact.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const reference=fileURLToPath(new URL('../apps/reference/',import.meta.url));
test('N4.4b pinned Wrangler builds once: actual dry-run outfile is captured and replayed without rebuilding',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'ulc-n44b-'));try{
    const home=join(dir,'home');mkdirSync(home);const outfile=join(dir,'bundle.bin');
    const src='export default {fetch(){return new Response("synthetic N4.4b")}};\n';
    writeFileSync(join(dir,'main.js'),src,{flag:'wx',mode:0o600});
    writeFileSync(join(dir,'wrangler.json'),JSON.stringify({name:'ulc-offline-n44b-fixture',main:'main.js',compatibility_date:'2026-08-21',vars:{APPBASIS_BUILD_SHA:'a'.repeat(40)},workers_dev:false,preview_urls:false}),{flag:'wx',mode:0o600});
    // Do not inherit credentials, .env, HOME or provider account configuration.
    const env={PATH:process.env.PATH,HOME:home,XDG_CONFIG_HOME:home,TMPDIR:dir,CI:'true',WRANGLER_SEND_METRICS:'false'};
    const version=spawnSync('pnpm',['exec','wrangler','--version'],{cwd:reference,env,encoding:'utf8',timeout:30000});
    assert.equal(version.status,0,'pinned Wrangler unavailable');assert.match(version.stdout,/\b4\.121\.0\b/);
    const build=spawnSync('pnpm',['exec','wrangler','versions','upload','--cwd',dir,'--config','wrangler.json','--dry-run','--outfile',outfile,'--experimental-provision=false','--experimental-auto-create=false'],{cwd:reference,env,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
    assert.equal(build.status,0,'isolated Wrangler dry-run failed');
    const raw=readFileSync(outfile),boundary=raw.subarray(0,raw.indexOf('\r\n')).toString('ascii').slice(2);
    const f=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':`multipart/form-data; boundary=${boundary}`},body:raw}).formData();
    const field=f.get('metadata');assert.ok(field);const metaBytes=typeof field==='string'?Buffer.from(field):Buffer.from(await field.arrayBuffer());
    const m=JSON.parse(metaBytes);assert.equal(m.compatibility_date,'2026-08-21');assert.equal(m.bindings.length,1);assert.deepEqual(m.bindings[0],{type:'plain_text',name:'APPBASIS_BUILD_SHA',text:'a'.repeat(40)});
    assert.ok(f.has(m.main_module));
    // Synthetic fixture candidate pin only, NOT independent operational approval.
    const approved={sourceSha:'a'.repeat(40),treeSha:'b'.repeat(40),targetSha256:'c'.repeat(64),metadataSha256:hash(metaBytes)};
    const artifact=capturePublicUpload(raw,approved),digest=hash(artifact);
    const check=inspectPublicUpload(artifact,approved,digest);assert.ok(check.parts.some(p=>p.name===m.main_module&&p.bytes.toString().includes('synthetic N4.4b')));
    // Remove source/config/output before replay so a hidden rebuild cannot pass.
    rmSync(join(dir,'main.js'));rmSync(join(dir,'wrangler.json'));rmSync(outfile);
    const replay=await replayPublicUpload({artifact,approved,expectedSha256:digest});
    assert.deepEqual(capturePublicUpload(replay.body,approved),artifact);assert.equal(replay.providerUploadVerified,false);assert.equal(replay.allowsRelease,false);
    console.log('N4_PUBLIC_UPLOAD_ARTIFACT_FIXTURE_PASS: pinned Wrangler dry-run, all public part bytes replayed, no provider upload or authorization');
  }finally{rmSync(dir,{recursive:true,force:true});}
});
