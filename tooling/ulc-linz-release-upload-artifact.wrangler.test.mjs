import {exerciseFinalSource} from './ulc-linz-release-final-controller.mjs';
/** Pinned real Wrangler fixture in existing CI; never opens a provider connection. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {capturePublicUpload,inspectPublicUpload,replayPublicUpload,admitProductionPublicUpload,buildSyntheticProductionUpload,verifySyntheticProductionUpload} from './ulc-linz-release-upload-artifact.mjs';
import {prepareSigningInputs} from './ulc-linz-release-signing-inputs.mjs';
import {readProvisionedSigningPolicy,inspectProvisionedSigningInputs} from './ulc-linz-release-signing-provision.mjs';
import {syntheticProvisionFixture} from './ulc-linz-release-signing-provision.fixture.mjs';
import {inspectSigningApprovalDelivery} from './ulc-linz-release-signing-approval.mjs';
import {syntheticApprovalFixture} from './ulc-linz-release-signing-approval.fixture.mjs';
import {canonicalLegacyTransitionSubject,LEGACY_TRANSITION_KIND} from './ulc-linz-release-transition-contract.mjs';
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
    assert.ok(capturePublicUpload(replay.body,approved).equals(artifact),'replayed artifact differs');assert.equal(replay.providerUploadVerified,false);assert.equal(replay.allowsRelease,false);
    console.log('N4_PUBLIC_UPLOAD_ARTIFACT_FIXTURE_PASS: pinned Wrangler dry-run, all public part bytes replayed, no provider upload or authorization');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

/** N4.4c real app case: same source/renderer as the existing Production-only
 * runner. No actual provider IDs, tokens, auth secret or production upload. */
test('N4.4c actual canonical ULC app builds once and binds every emitted public upload part',async()=>{
  const {offlineCanonicalInputs,assertOfflineCanonicalConfig,assertOfflineCanonicalMetadata,expectedOfflineDependencyInventory,readOfflineWranglerDependency}=await import('./ulc-linz-release-upload-app-contract.mjs');
  const {renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,K04_STAGE_CALENDAR_RESTORE_GO}=await import('./ulc-linz-k04-canonical-release-adapter.mjs');
  const {randomUUID,randomBytes}=await import('node:crypto');
  const {existsSync,readdirSync,statSync}=await import('node:fs');
  const root=fileURLToPath(new URL('../',import.meta.url));
  const app=fileURLToPath(new URL('../apps/ulc-linz/',import.meta.url));
  const dir=mkdtempSync(join(tmpdir(),'ulc-n44c-'));
  const configName='wrangler.n44c.'+randomUUID()+'.generated.json';
  const configPath=join(app,configName);
  let ownsConfig=false;
  try{
    const home=join(dir,'home');mkdirSync(home,{mode:0o700});
    const env={PATH:process.env.PATH,HOME:home,XDG_CONFIG_HOME:home,TMPDIR:dir,CI:'true',
      WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',
      CLOUDFLARE_INCLUDE_PROCESS_ENV:'false',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
    const git=(...args)=>{
      const r=spawnSync('git',args,{cwd:root,env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
      assert.equal(r.status,0,'local source identity/cleanliness check failed');
      return r.stdout.trim();
    };
    const sourceSha=git('rev-parse','HEAD'),treeSha=git('rev-parse','HEAD^{tree}');
    assert.match(sourceSha,/^[a-f0-9]{40}$/);assert.match(treeSha,/^[a-f0-9]{40}$/);
    // CI deliberately checks out PR HEAD, not GitHub's synthetic merge SHA.
    if(process.env.GITHUB_ACTIONS==='true'){
      const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
      const expected=process.env.GITHUB_EVENT_NAME==='pull_request'?event.pull_request.head.sha:process.env.GITHUB_SHA;
      assert.equal(sourceSha,expected,'wrong CI checkout');
    }
    const clean=()=>{
      assert.equal(git('status','--porcelain','--untracked-files=no'),'','tracked source drift');
      assert.equal(git('ls-files','--others','--exclude-standard','--','apps/ulc-linz','packages').split('\n').filter(x=>x&&x!=='apps/ulc-linz/'+configName).length,0,'unexpected untracked app/workspace sources');
    };
    clean();
    for(const where of [root,app,reference]){
      for(const name of readdirSync(where))assert.ok(!/^(?:\.env|\.dev\.vars)(?:\.(?!example$|sample$|template$).*)?$/.test(name),'local environment overlay forbidden');
    }
    assert.ok(existsSync(join(app,'worker/canonical-protected.ts')));
    const configs=renderK04CanonicalWorkerConfigs(offlineCanonicalInputs(sourceSha));
    const {production}=renderK04StageCalendarRestoreConfig({configs,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
    const targetSha256=assertOfflineCanonicalConfig(production,sourceSha);
    const dependencyInventory=()=>expectedOfflineDependencyInventory(
      JSON.parse(readFileSync(join(app,'package.json'),'utf8')),
      (name,version)=>readOfflineWranglerDependency(app,name,version));
    const expectedInventory=dependencyInventory();
    const expectedDependencies=expectedInventory.rows;
    console.log('N4_ACTUAL_APP_PACKAGE_RESOLUTION '+JSON.stringify({
      included:expectedDependencies.map(d=>d.name),omitted:expectedInventory.omitted}));
    const configBytes=JSON.stringify(production);
    writeFileSync(configPath,configBytes,{flag:'wx',mode:0o600});ownsConfig=true;
    const outfile=join(dir,'public-upload.bin');
    const version=spawnSync('pnpm',['exec','wrangler','--version'],{cwd:reference,env,encoding:'utf8',timeout:30000});
    assert.equal(version.status,0,'pinned Wrangler unavailable');assert.match(version.stdout,/\b4\.121\.0\b/);
    const build=spawnSync('pnpm',['exec','wrangler','versions','upload','--cwd',app,'--config',configPath,'--dry-run','--outfile',outfile,'--tag','ulc-linz-permanent-production-only','--message','Permanent Production-only reviewed '+sourceSha,'--experimental-provision=false','--experimental-auto-create=false'],{cwd:reference,env,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024});
    assert.equal(build.status,0,'actual canonical app offline Wrangler dry-run failed');
    assert.match(String(build.stdout)+'\n'+String(build.stderr),/dry.run/i);
    assert.equal(readFileSync(configPath,'utf8'),configBytes,'config changed during compiler execution');
    clean();assert.equal(git('rev-parse','HEAD'),sourceSha);assert.equal(git('rev-parse','HEAD^{tree}'),treeSha);
    const size=statSync(outfile).size;
    assert.ok(size>0&&size<=33*1024*1024,'actual upload exceeds public artifact limits');
    const raw=readFileSync(outfile);assert.equal(raw.length,size,'actual upload size changed');
    const first=raw.indexOf('\r\n');assert.ok(first>2&&first<=80);
    const boundary=raw.subarray(2,first).toString('ascii');
    const parse=(body,contentType)=>new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':contentType},body}).formData();
    const f=await parse(raw,'multipart/form-data; boundary='+boundary);
    const field=f.get('metadata');assert.ok(field);
    const bytes=async v=>typeof v==='string'?Buffer.from(v):Buffer.from(await v.arrayBuffer());
    const metaBytes=await bytes(field),m=JSON.parse(metaBytes);
    assert.deepEqual(dependencyInventory(),expectedInventory,'installed dependency inventory changed during build');
    assertOfflineCanonicalMetadata(m,sourceSha,expectedDependencies,{'workers/message':'Permanent Production-only reviewed '+sourceSha,'workers/tag':'ulc-linz-permanent-production-only'});
    const approved={sourceSha,treeSha,targetSha256,metadataSha256:hash(metaBytes)};
    const artifact=capturePublicUpload(raw,approved),digest=hash(artifact);
    // Exercise the new production capture adapter against the same real build,
    // with synthetic bindings and without a second compiler invocation.
    const {captureN46CandidateArtifact}=await import('./ulc-linz-release-n46-runtime.mjs');
    const captured=await captureN46CandidateArtifact(raw,production,sourceSha,treeSha);
    assert.ok(captured.artifact.equals(artifact));
    assert.equal(captured.policy.workerArtifactSha256,digest);
    assert.deepEqual(captured.policy.packageDependencies,expectedDependencies);
    assert.match(captured.bundleDigest,/^[a-f0-9]{64}$/);
    const check=inspectPublicUpload(artifact,approved,digest);
    assert.equal(check.allowsRelease,false);assert.equal(check.signatureVerified,false);
    assert.deepEqual([...f.keys()],check.parts.map(p=>p.name));
    for(const p of check.parts){
      const value=f.get(p.name);
      assert.ok((await bytes(value)).equals(p.bytes),'independent parser public bytes differ');
      if(p.filename!==null)assert.equal(value.type,p.type,'independent parser MIME differs');
      else assert.equal(typeof value,'string');
    }
    const main=check.parts.find(p=>p.name===m.main_module);
    assert.ok(main&&main.bytes.includes(Buffer.from('/api/health/canonical-build'))&&main.bytes.includes(Buffer.from('ulc-linz-k04-canonical')),'actual canonical app canary missing from compiled entrypoint');
    // No source/config path is passed to the replay function. Remove build
    // output and generated config before replay; never invoke Wrangler again.
    rmSync(configPath);ownsConfig=false;rmSync(outfile);
    const replay=await replayPublicUpload({artifact,approved,expectedSha256:digest});
    assert.ok(capturePublicUpload(replay.body,approved).equals(artifact),'replayed artifact differs');
    assert.equal(replay.publicPartParity,true);assert.equal(replay.providerUploadVerified,false);
    assert.equal(replay.allowsRelease,false);assert.equal(replay.deploymentAuthorized,false);
    const roundtrip=await parse(replay.body,replay.contentType);
    assert.deepEqual([...roundtrip.keys()],[...f.keys()]);
    for(const p of check.parts){
      const value=roundtrip.get(p.name),original=f.get(p.name);
      assert.ok((await bytes(value)).equals(p.bytes),'independent parser public bytes differ');
      if(p.filename!==null){
        assert.equal(value.type,p.type,'replay MIME differs');
        assert.equal(value.name,original.name,'replay filename differs in independent parser');
      }else assert.equal(typeof value,'string');
    }
    const changed=Buffer.from(artifact);changed[changed.length-1]^=1;
    assert.throws(()=>inspectPublicUpload(changed,approved,digest),/STOP/);
    for(const field of Object.keys(approved))assert.throws(()=>inspectPublicUpload(artifact,{...approved,[field]:'f'.repeat(approved[field].length)},digest),/STOP/);
    // Independent synthetic production policy: expected IDs and dependencies
    // are not copied from the emitted metadata. Byte pins are fixture-candidate
    // pins only; no protected approval or operational signer is simulated.
    const policy={...approved,workerArtifactSha256:digest,
      applicationHyperdriveId:'1'.repeat(32),securityLogHyperdriveId:'2'.repeat(32),packageDependencies:expectedDependencies};
    const admission=admitProductionPublicUpload({artifact,policy,productionConfig:production});
    assert.equal(admission.publicMetadataMatchesPolicy,true);assert.equal(admission.policyAuthenticated,false);
    const syntheticSecret='ulc-n44d-synthetic-'+randomBytes(32).toString('hex');
    const inputs={artifact,policy,productionConfig:production,syntheticSecret};
    const request=buildSyntheticProductionUpload(inputs);
    try{
      const verified=verifySyntheticProductionUpload({...inputs,body:request.body,contentType:request.contentType});
      assert.equal(verified.publicPartParity,true);assert.equal(verified.syntheticSecretProjectionVerified,true);
      assert.equal(verified.providerUploadVerified,false);assert.equal(verified.allowsRelease,false);
      const projected=await parse(request.body,request.contentType);
      assert.deepEqual([...projected.keys()],[...f.keys()]);
      const projectedMeta=JSON.parse(await bytes(projected.get('metadata')));
      const row=projectedMeta.bindings.pop();
      assert.ok(row.name==='BETTER_AUTH_SECRET'&&row.type==='secret_text'&&row.text===syntheticSecret&&Object.keys(row).length===3,
        'independent parser did not observe exact synthetic binding');
      assert.ok(Buffer.from(JSON.stringify(projectedMeta)).equals(metaBytes),'independent parser public metadata differs');
      for(const p of check.parts.filter(p=>p.name!=='metadata')){
        const value=projected.get(p.name),original=f.get(p.name);
        assert.ok((await bytes(value)).equals(p.bytes),'independent request module differs');
        assert.equal(value.type,p.type);assert.equal(value.name,original.name);
      }
      console.log('N4_SYNTHETIC_PRODUCTION_UPLOAD_PROJECTION_PASS '+JSON.stringify({
        sourceSha,treeSha,targetSha256,metadataSha256:approved.metadataSha256,workerArtifactSha256:digest,
        publicParts:check.parts.length,builds:1,policyAuthenticated:false,signatureVerified:false,
        providerUploadVerified:false,allowsRelease:false,syntheticSecretProjectionVerified:true}));
    }finally{request.body.fill(0);}
    // Actual app bytes from the same one build, synthetic protected policy
    // and anchor only. Neither CI candidate-derived byte pins nor fixture
    // signer metadata are authentic operational approval.
    const now=Date.now(),at=delta=>new Date(now+delta).toISOString();
    const schema={format:'pg-dump-schema-ddl-v1',shapeSha256:'a'.repeat(64),ownerAclDdlSha256:'b'.repeat(64)};
    const legacyAnchorBytes=canonicalLegacyTransitionSubject({kind:LEGACY_TRANSITION_KIND,
      legacy:{deploymentId:11,statusId:12,runId:13,workflowId:14,jobId:15,sourceSha:'f'.repeat(40),
        activeWorkerVersion:'01234567-1234-1234-1234-0123456789ab',legacyPayloadSha256:'c'.repeat(64),legacyBundleDigest:'d'.repeat(64)},
      targetSha256:'e'.repeat(64),runtimeConfigSha256:'f'.repeat(64),databaseTargetSha256:'a'.repeat(64),schema,
      effectiveAclFormat:'ulc-release-effective-acl-v4',effectiveAclSha256:'b'.repeat(64)});
    const signer=(kind,runId)=>({identity:{workflowPath:'.github/workflows/'+kind+'.yml',controllerSha:'9'.repeat(40)},runId,
      rule:{workflowId:22,event:'workflow_dispatch',actor:'fixture-operator',jobs:[{name:'signer',steps:['Validate','Sign']}]},signingJob:'signer',signingJobKey:'signer_job',signingStep:'Sign'});
    const signingPolicy={format:'ulc-n44e-signing-policy-v1',legacyAnchorSha256:hash(legacyAnchorBytes),legacyObservedAt:at(-2000),
      candidate:{sourceSha,treeSha,workerArtifactSha256:digest,runtimeConfigSha256:'f'.repeat(64),targetSha256:'e'.repeat(64),
        schema:{replayManifestSha256:'d'.repeat(64),contract:schema}},uploadPolicy:policy,
      legacySigner:signer('legacy',21),buildSigner:signer('build',22),buildIssuedAt:at(-1000),buildExpiresAt:at(30000),maxBuildAgeMs:60000};
    const policyBytes=Buffer.from(JSON.stringify(signingPolicy));
    const signingInputs={policyBytes,expectedPolicySha256:hash(policyBytes),legacyAnchorBytes,artifact,productionConfig:production,now};
    const prepared=prepareSigningInputs(signingInputs);
    assert.equal(prepared.build.subjectSha256,digest);assert.equal(prepared.legacy.subjectSha256,hash(legacyAnchorBytes));
    assert.equal(prepared.metadataSha256,approved.metadataSha256);assert.equal(prepared.publicUploadTargetSha256,targetSha256);
    assert.equal(prepared.policyAuthenticated,false);assert.equal(prepared.signatureVerified,false);assert.equal(prepared.runEvidenceVerified,false);
    assert.throws(()=>prepareSigningInputs({...signingInputs,artifact:changed}),/STOP/);
    console.log('N4_SYNTHETIC_PROTECTED_SIGNING_INPUTS_PASS '+JSON.stringify({
      sourceSha,treeSha,workerArtifactSha256:digest,artifactBytes:artifact.length,metadataSha256:prepared.metadataSha256,
      publicUploadTargetSha256:prepared.publicUploadTargetSha256,policySha256:prepared.policySha256,legacyAnchorSha256:prepared.legacy.subjectSha256,
      builds:1,policyAuthenticated:false,signatureVerified:false,runEvidenceVerified:false,allowsRelease:false}));
    // N4.4f: synthetic, independently modeled intent and grant reconstruct
    // the exact verifier policy and prepare each unsigned subject from this
    // SAME captured artifact. No protected credentials, real observation
    // or signing, second build, or authenticated readback.
    const buildProvision=syntheticProvisionFixture(signingPolicy,'build',now,legacyAnchorBytes);
    const legacyProvision=syntheticProvisionFixture(signingPolicy,'legacy',now,legacyAnchorBytes);
    const bp=readProvisionedSigningPolicy(buildProvision.environment);
    assert.ok(bp.policyBytes.equals(buildProvision.finalBytes));
    const buildInput=inspectProvisionedSigningInputs({...buildProvision,artifact,productionConfig:production,now});
    const legacyInput=inspectProvisionedSigningInputs({...legacyProvision,artifact,productionConfig:production,now});
    assert.equal(buildInput.policySha256,legacyInput.policySha256);assert.equal(buildInput.policySha256,prepared.policySha256);
    assert.equal(buildInput.subjectSha256,digest);assert.equal(legacyInput.subjectSha256,hash(legacyAnchorBytes));
    assert.deepEqual(buildInput.predicate,prepared.build.predicate);assert.deepEqual(legacyInput.predicate,prepared.legacy.predicate);
    assert.equal(buildInput.policyAuthenticated,false);assert.equal(buildInput.legacyObservationAuthenticated,false);
    assert.equal(buildInput.signatureVerified,false);assert.equal(buildInput.runEvidenceVerified,false);
    assert.throws(()=>inspectProvisionedSigningInputs({...buildProvision,artifact:changed,productionConfig:production,now}),/STOP/);
    console.log('N4_SYNTHETIC_PROTECTED_POLICY_PROVISION_PASS '+JSON.stringify({
      sourceSha,treeSha,workerArtifactSha256:digest,artifactBytes:artifact.length,metadataSha256:prepared.metadataSha256,
      publicUploadTargetSha256:prepared.publicUploadTargetSha256,legacyAnchorSha256:legacyInput.subjectSha256,
      intentSha256:buildInput.intentSha256,grantSha256:buildInput.grantSha256,policySha256:buildInput.policySha256,
      unsignedSubjects:2,builds:1,policyAuthenticated:false,legacyObservationAuthenticated:false,signatureVerified:false,
      runEvidenceVerified:false,allowsRelease:false}));
    // N4.4g: same actual app artifact, synthetic owner approval records
    // and both active signer runs. No real approval or authenticated readback.
    const buildApproval=syntheticApprovalFixture(buildProvision,signingPolicy,now);
    const legacyApproval=syntheticApprovalFixture(legacyProvision,signingPolicy,now);
    const delivered=inspectSigningApprovalDelivery({...buildApproval,inputs:{legacyObservation:buildProvision.legacyObservation,artifact,productionConfig:production}});
    const legacyDelivered=inspectSigningApprovalDelivery({...legacyApproval,inputs:{legacyObservation:legacyProvision.legacyObservation,artifact,productionConfig:production}});
    assert.deepEqual(delivered.unsigned,buildInput);assert.deepEqual(legacyDelivered.unsigned,legacyInput);
    assert.equal(delivered.receiptSha256,legacyDelivered.receiptSha256);
    assert.equal(delivered.approvalReadVerified,false);assert.equal(delivered.activeRunReadVerified,false);
    assert.equal(delivered.consumptionVerified,false);assert.equal(delivered.signatureVerified,false);
    assert.throws(()=>inspectSigningApprovalDelivery({...buildApproval,directComment:{...buildApproval.directComment,body:buildApproval.directComment.body+' '},
      inputs:{legacyObservation:buildProvision.legacyObservation,artifact,productionConfig:production}}),/STOP/);
    console.log('N4_SYNTHETIC_PROTECTED_APPROVAL_DELIVERY_PASS '+JSON.stringify({
      sourceSha,treeSha,workerArtifactSha256:digest,artifactBytes:artifact.length,metadataSha256:prepared.metadataSha256,
      publicUploadTargetSha256:prepared.publicUploadTargetSha256,legacyAnchorSha256:legacyInput.subjectSha256,
      intentSha256:buildInput.intentSha256,grantSha256:buildInput.grantSha256,policySha256:buildInput.policySha256,
      approvalReceiptSha256:delivered.receiptSha256,unsignedSubjects:2,builds:1,
      approvalReadVerified:false,activeRunReadVerified:false,consumptionVerified:false,policyAuthenticated:false,
      signatureVerified:false,runEvidenceVerified:false,allowsRelease:false}));
    // N4.4h: exercise the exact real app artifact through the common source
    // request builder and the complete synthetic create-only predecessor chain.
    const finalPolicy=structuredClone(signingPolicy);
    finalPolicy.buildSigner=structuredClone(finalPolicy.legacySigner);
    const finalProvision=syntheticProvisionFixture(finalPolicy,'build',now,legacyAnchorBytes);
    const finalApproval={...syntheticApprovalFixture(finalProvision,finalPolicy,now),
      inputs:{legacyObservation:finalProvision.legacyObservation,artifact,productionConfig:production}};
    const finalPrepared=prepareSigningInputs({...signingInputs,policyBytes:finalProvision.finalBytes,
      expectedPolicySha256:hash(finalProvision.finalBytes)});
    const statement=x=>[{verificationResult:{statement:{_type:'https://in-toto.io/Statement/v1',predicateType:x.predicateType,
      subject:[{name:'fixture',digest:{sha256:x.subjectSha256}}],predicate:structuredClone(x.predicate)}}}];
    const completed=structuredClone(finalApproval.records.legacy);
    completed.run.status='completed';completed.run.conclusion='success';completed.run.updated_at=at(0);
    const job=completed.inventory.jobs[0];job.status='completed';job.conclusion='success';job.completed_at=at(0);
    const step=job.steps[1];step.status='completed';step.conclusion='success';step.completed_at=at(0);
    const ledger=new Map(),calls=[];
    const store={async createOnly(k,b){if(ledger.has(k))return false;ledger.set(k,Buffer.from(b));return true;},async read(k){return ledger.get(k);}};
    const nextVersion='01234567-1234-1234-1234-0123456789ac';
    const finalArgs={approval:finalApproval,signing:{legacyResult:statement(finalPrepared.legacy),buildResult:statement(finalPrepared.build),
      records:{legacy:completed,build:structuredClone(completed)}},store,syntheticSecret,now,
      async simulateSign(){calls.push('sign');},
      async simulateUpload(r){
        calls.push('upload');const proof=verifySyntheticProductionUpload({...inputs,body:r.body,contentType:r.contentType});
        assert.equal(proof.workerArtifactSha256,digest);return {uploadedWorkerVersion:nextVersion};
      },
      async simulateActivate(v){assert.equal(v,nextVersion);},
      async simulateLive(phase){return phase!=='after'?{sourceSha:'f'.repeat(40),activeWorkerVersion:'01234567-1234-1234-1234-0123456789ab',
        targetSha256:finalPolicy.candidate.targetSha256,legacyAnchorSha256:hash(legacyAnchorBytes)}:
        {sourceSha,activeWorkerVersion:nextVersion,targetSha256:finalPolicy.candidate.targetSha256,workerArtifactSha256:digest};}};
    const final=await exerciseFinalSource(finalArgs);
    assert.deepEqual(calls,['sign','upload']);assert.equal(ledger.size,6);
    await assert.rejects(()=>exerciseFinalSource(finalArgs),/CREATE_CONFLICT/);
    assert.deepEqual(calls,['sign','upload']);assert.ok([...ledger.values()].every(b=>!b.includes(Buffer.from(syntheticSecret))));
    console.log('N4_SYNTHETIC_FINAL_SOURCE_CHAIN_PASS '+JSON.stringify({sourceSha,treeSha,workerArtifactSha256:digest,artifactBytes:artifact.length,
      builds:1,...final}));
    // Only public digests and the exact part inventory survive in CI logs.
    console.log('N4_ACTUAL_APP_PUBLIC_UPLOAD_ARTIFACT_PASS '+JSON.stringify({
      ...approved,workerArtifactSha256:digest,artifactBytes:artifact.length,
      parts:check.parts.map(p=>({name:p.name,filename:p.filename,type:p.type,length:p.bytes.length,sha256:hash(p.bytes)})),
      wrangler:'4.121.0',builds:1,providerUploadVerified:false,allowsRelease:false}));
  }finally{if(ownsConfig)rmSync(configPath,{force:true});rmSync(dir,{recursive:true,force:true});}
});

