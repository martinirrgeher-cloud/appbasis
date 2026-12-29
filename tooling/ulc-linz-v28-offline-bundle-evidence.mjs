/** AP24 isolated bundle reproduction. Never dispatches a Worker, connects to
 * a provider or a DB, or authorizes rollback/release. Historical receipt and
 * hash are fixed from the completed production Actions job 160636601608.
 * A matching JS digest is not a fresh provider receipt or runtime proof. */
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const V28_HISTORICAL_BUNDLE=Object.freeze({sourceSha:'fe4ba6c9dba0934ad387f336cdde403464a014b6',
  bundleSha256:'dc58aa99d6800976d270129722c7deb93f724d720441465f354b414fe614d0cb',receiptId:8862942824,runId:51955441114,jobId:160636601608});
const ROOT=resolve(fileURLToPath(new URL('../',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const stop=reason=>{throw Error('AP24 V28 BUNDLE STOP: '+reason);};

// Same JS-manifest hashing algorithm used by the historical production runner.
// A second manifest describes *all* retained files; the old receipt only
// attested the JS digest, so non-JS historical equality is not claimed.
export async function inspectV28BundleDirectory(directory){
  const files=[];
  async function visit(root){
    for(const entry of await readdir(root,{withFileTypes:true})){
      const pathname=join(root,entry.name);
      if(entry.isSymbolicLink())stop('symbolic link in bundle');
      if(entry.isDirectory())await visit(pathname);
      else if(entry.isFile()){
        const bytes=await readFile(pathname);
        files.push({path:relative(directory,pathname),hash:hash(bytes),bytes:bytes.length});
      }else stop('unsupported artifact entry');
    }
  }
  await visit(directory);files.sort((a,b)=>a.path.localeCompare(b.path,'en'));
  const js=files.filter(x=>/\.(?:m?js)$/.test(x.path)).map(({path,hash})=>({path,hash}));
  if(!js.length||new Set(files.map(x=>x.path)).size!==files.length||js.some(x=>!hex(x.hash)))stop('compiled JS incomplete');
  return Object.freeze({jsSha256:hash(JSON.stringify(js)),allFilesSha256:hash(JSON.stringify(files)),files:Object.freeze(files.map(Object.freeze))});
}
export function describeV28BundleEvidence({old,candidate,candidateSha}={}){
  if(!sha(candidateSha)||candidateSha===V28_HISTORICAL_BUNDLE.sourceSha||!hex(old?.jsSha256)||!hex(candidate?.jsSha256)||!hex(old?.allFilesSha256)||!hex(candidate?.allFilesSha256))stop('invalid compiled bundle evidence');
  const matched=old.jsSha256===V28_HISTORICAL_BUNDLE.bundleSha256;
  return Object.freeze({schemaVersion:28,scope:'offline-js-reproduction-only',historicalSourceSha:V28_HISTORICAL_BUNDLE.sourceSha,
    historicalReceiptId:V28_HISTORICAL_BUNDLE.receiptId,historicalExpectedJsSha256:V28_HISTORICAL_BUNDLE.bundleSha256,
    historicalRebuiltJsSha256:old.jsSha256,historicalRebuiltAllFilesSha256:old.allFilesSha256,historicalReceiptJsDigestMatched:matched,
    candidateSourceSha:candidateSha,candidateJsSha256:candidate.jsSha256,candidateAllFilesSha256:candidate.allFilesSha256,
    outcome:matched?'historical-js-digest-reproduced':'blocked-historical-js-digest-mismatch',
    historicalNonJsParityVerified:false,currentProviderReceiptVerified:false,candidateSigned:false,compiledHttpCompatibilityVerified:false,
    allowsLegacyRollback:false,allowsRelease:false,allowsMigration:false,providerWrites:0,databaseWrites:0});
}

// Explicit process allow-list, not a copied production runner environment.
// Package installation is offline using the pre-populated CI pnpm store.
function isolatedEnv(){
  const vars=['PATH','HOME','USER','LOGNAME','SHELL','TMPDIR','TMP','TEMP','LANG','LC_ALL','PNPM_HOME','COREPACK_HOME','SYSTEMROOT'];
  return {...Object.fromEntries(vars.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]])),CI:'true',WRANGLER_SEND_METRICS:'false',DO_NOT_TRACK:'1'};
}
function run(cmd,args,cwd,timeout=180000){
  const child=spawnSync(cmd,args,{cwd,env:isolatedEnv(),encoding:'utf8',timeout,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']});
  if(child.error||child.status!==0)stop(cmd+' offline step failed (exit '+String(child.status??'unknown')+'): '+String(child.stderr||child.stdout||child.error?.message||'').slice(-4000));
  return {stdout:child.stdout||'',stderr:child.stderr||''};
}
function git(root,...args){return run('git',args,root).stdout.trim();}
function assertClean(root){if(git(root,'status','--porcelain'))stop('tracked or untracked source drift');}
function assertSameLock(root,old,head){
  for(const name of ['pnpm-lock.yaml','pnpm-workspace.yaml','package.json','tooling/ulc-linz-k04-canonical-release-adapter.mjs']){
    const a=git(root,'rev-parse',old+':'+name),b=git(root,'rev-parse',head+':'+name);
    if(!sha(a)||a!==b)stop('historical toolchain/renderer differs: '+name);
  }
}
function fakeBindings(kind){
  const stage=kind==='stage',id=n=>`00000000-0000-4000-8000-00000000000${n}`;
  const origin=stage?'https://appbasis-ulc-linz.martin-irrgeher.workers.dev':'https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev';
  const text=(name,value)=>({name,type:'plain_text',text:value});
  return [{name:'HYPERDRIVE',type:'hyperdrive',id:id(stage?1:3)},{name:'SECURITY_LOG_HYPERDRIVE',type:'hyperdrive',id:id(stage?2:4)},
    {name:'BETTER_AUTH_SECRET',type:'secret_text'},text('APPBASIS_BASE_URL',origin),text('APPBASIS_GENERATED_APP_ID','ulc-linz'),
    ...(stage?[text('APPBASIS_RUNTIME_ENVIRONMENT','generated-preview-ulc-linz'),text('APPBASIS_REGISTRATION_CALENDAR_V17','t19-stage-protected'),text('APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD','disabled')]:[])];
}
async function build(root,head,out){
  if(git(root,'rev-parse','HEAD')!==head)stop('checkout mismatch');assertClean(root);
  const renderer=await import(pathToFileURL(join(root,'tooling/ulc-linz-k04-canonical-release-adapter.mjs')).href);
  const cfg=renderer.renderK04CanonicalWorkerConfigs({buildSha:head,stageBindings:fakeBindings('stage'),productionBindings:fakeBindings('production')}).production;
  // Same name, canonical entrypoint and production config rendering as the
  // historical release, but synthetic Hyperdrive IDs and no auth secret.
  if(cfg.main!=='./worker/canonical-protected.ts'||cfg.vars?.APPBASIS_BUILD_SHA!==head||cfg.hyperdrive?.length!==2||
    cfg.hyperdrive[0]?.id!==fakeBindings('production')[0].id||cfg.hyperdrive[1]?.id!==fakeBindings('production')[1].id||
    cfg.secrets!==undefined||cfg.routes!==undefined||cfg.r2_buckets!==undefined||cfg.unsafe!==undefined)stop('non-synthetic canonical configuration');
  const app=join(root,'apps/ulc-linz'),file='wrangler.production-only-production.generated.json';
  const path=join(app,file);await mkdir(out,{recursive:true});
  await writeFile(path,JSON.stringify(cfg,null,2)+'\n',{flag:'wx',mode:0o600});
  try{
    const log=run('pnpm',['exec','wrangler','deploy','--cwd','../ulc-linz','--config',file,'--dry-run','--outdir',out,'--experimental-provision=false','--experimental-auto-create=false'],join(root,'apps/reference'));
    if(!/dry.run/i.test(log.stdout+'\n'+log.stderr))stop('Wrangler did not confirm dry-run');
    return await inspectV28BundleDirectory(out);
  }finally{await rm(path,{force:true});assertClean(root);}
}
async function main(){
  const mode=process.argv[2];
  if(!((mode==='verify'&&process.argv.length===3)||(mode==='verify-candidate'&&process.argv.length===4))||process.env.CI!=='true'||process.env.GITHUB_EVENT_NAME!=='pull_request'||
    process.env.GITHUB_REPOSITORY!=='martinirrgeher-cloud/appbasis'||!(process.env.AP24_PR_NUMBER==='1063'||(/^[1-9][0-9]*$/.test(process.env.AP24_PR_NUMBER??'')&&['ap24-v28-final-release','ap24-v28-release-controller'].includes(process.env.AP24_PR_BRANCH))))stop('exact AP24 PR CI only');
  const head=process.env.AP24_EXPECTED_HEAD,runnerTemp=process.env.RUNNER_TEMP;
  if(!sha(head)||git(ROOT,'rev-parse','HEAD')!==head||!runnerTemp||!resolve(runnerTemp).startsWith('/home/runner/'))stop('exact CI checkout/runner binding');
  for(const name of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_API_WRITE_TOKEN','CLOUDFLARE_ACCOUNT_ID','DATABASE_URL','APPBASIS_DATABASE_URL','NEON_API_KEY','ULC_LINZ_PRODUCTION_DATABASE_URL','ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET','GH_TOKEN','GITHUB_TOKEN'])if(process.env[name])stop('unexpected credential '+name);
  const historical=V28_HISTORICAL_BUNDLE.sourceSha;
  git(ROOT,'merge-base','--is-ancestor',historical,head);assertSameLock(ROOT,historical,head);assertClean(ROOT);
  if(mode==='verify-candidate'){
    // The existing workflow authenticates the immutable ZIP before extraction.
    // Re-measure the historical JavaScript and rebuild ONLY the exact current
    // checkout; a stale prior candidate is never used for HTTP execution.
    const artifact=resolve(process.argv[3]);
    if(artifact!==join(resolve(runnerTemp),'ap24-verified-compiled'))stop('unexpected isolated artifact directory');
    const old=await inspectV28BundleDirectory(join(artifact,'historical'));
    if(old.jsSha256!==V28_HISTORICAL_BUNDLE.bundleSha256)stop('historical JS digest mismatch');
    const candidateOut=join(artifact,'current-candidate');
    const candidate=await build(ROOT,head,candidateOut);
    const result=describeV28BundleEvidence({old,candidate,candidateSha:head});
    await writeFile(join(artifact,'current-evidence.json'),JSON.stringify({result,oldFiles:old.files,candidateFiles:candidate.files},null,2)+'\n',{flag:'wx',mode:0o600});
    console.log('AP24 V28 CURRENT OFFLINE BUNDLE EVIDENCE '+JSON.stringify(result));
    return;
  }
  const scratch=await mkdtemp(join(runnerTemp,'ap24-v28-bundle-')),worktree=join(scratch,'old'),artifact=join(runnerTemp,'ap24-v28-bundle-evidence');
  let added=false,complete=false,artifactCreated=false;
  try{
    await mkdir(artifact,{mode:0o700});artifactCreated=true;
    git(ROOT,'worktree','add','--detach',worktree,historical);added=true;
    // Do not symlink current node_modules: internal workspace packages must
    // resolve from the historical tree, even when the lockfile is identical.
    run('pnpm',['install','--offline','--frozen-lockfile'],worktree);
    assertClean(worktree);
    const oldOut=join(scratch,'built-old'),candidateOut=join(scratch,'built-candidate');
    const old=await build(worktree,historical,oldOut),candidate=await build(ROOT,head,candidateOut);
    const result=describeV28BundleEvidence({old,candidate,candidateSha:head});
    await cp(oldOut,join(artifact,'historical'),{recursive:true,errorOnExist:true,force:false});
    await cp(candidateOut,join(artifact,'candidate'),{recursive:true,errorOnExist:true,force:false});
    const copiedOld=await inspectV28BundleDirectory(join(artifact,'historical')),copiedCandidate=await inspectV28BundleDirectory(join(artifact,'candidate'));
    if(copiedOld.allFilesSha256!==old.allFilesSha256||copiedCandidate.allFilesSha256!==candidate.allFilesSha256)stop('artifact byte drift');
    await writeFile(join(artifact,'evidence.json'),JSON.stringify({result,oldFiles:old.files,candidateFiles:candidate.files},null,2)+'\n',{flag:'wx',mode:0o600});
    // A mismatch is an explicit BLOCKED diagnostic result, not a release PASS.
    // Keep both exact artifacts for diagnosis without repeating the builds.
    console.log('AP24 V28 OFFLINE BUNDLE EVIDENCE '+JSON.stringify(result));complete=true;
  }finally{
    if(added)git(ROOT,'worktree','remove','--force',worktree);
    await rm(scratch,{recursive:true,force:true});
    if(artifactCreated&&!complete)await rm(artifact,{recursive:true,force:true});
    assertClean(ROOT);
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
