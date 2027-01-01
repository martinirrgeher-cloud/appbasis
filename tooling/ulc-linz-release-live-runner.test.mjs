import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:https";
import { promisify } from "node:util";
import { parseN4ProtectedInputs, parseN4BootstrapInputs, bootstrapSummary, downloadN4EvidenceArchive, readN4EvidenceArchive, clientWrapper } from "./ulc-linz-release-live-runner.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex"),sha="a".repeat(40),digest="b".repeat(64),repo="martinirrgeher-cloud/appbasis";
const rule=event=>({workflowId:12,event,actor:"operator",jobs:[{name:"a",steps:["b"]}]});
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),"n4-runner-fixture-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",join(dir,"key.pem"),"-out",join(dir,"ca.pem"),"-days","1","-subj","/CN=fixture-only","-addext","basicConstraints=critical,CA:TRUE"],{stdio:"ignore"});
  const ca=readFileSync(join(dir,"ca.pem"),"utf8"),host="ep-test.neon.example.invalid",database="neondb",receipt=Buffer.from("fixture receipt bytes");
  const signer={controllerSha:sha,workflowPath:".github/workflows/ci.yml"};
  const policy={format:"ulc-n4-live-runner-policy-v2",controllerSha:sha,evidenceArchiveId:123,evidenceArchiveSha256:digest,caSha256:hash(ca),pgClientVersion:"18.7",signerTrust:{targetSha256:digest,receiptSigner:signer,buildSigner:signer,maxBuildAgeMs:1000},trust:{anchor:{deploymentId:12,receiptSha256:digest},receiptRun:rule("workflow_dispatch"),buildRun:rule("push")},ciTrust:rule("push"),aclTrust:{securityRoleTrust:{cleanupRoleSha256:"c".repeat(64),readRoleSha256:"d".repeat(64)},effectiveAclFormat:"ulc-release-effective-acl-v4",effectiveAclSha256:digest,receiptSha256:hash(receipt),databaseTargetSha256:hash(JSON.stringify({format:"ulc-release-database-target-v1",host,port:5432,database}))}};
  const env={GITHUB_REPOSITORY:repo,GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",GITHUB_RUN_ID:"123",GITHUB_SHA:sha,ULC_N4_EXPECTED_HEAD:sha,ULC_N4_CONFIRMATION:"CHECK-ULC-N4-LIVE-ONLY",ULC_N4_LIVE_PREFLIGHT_POLICY:JSON.stringify(policy),ULC_N4_POSTGRES_CA_PEM:ca,CLOUDFLARE_ACCOUNT_ID:"c".repeat(32),CLOUDFLARE_API_TOKEN:"secret-fixture-not-a-token",ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:`postgresql://neondb_owner:fixture%40password@${host}/neondb?sslmode=require&channel_binding=require`,GH_TOKEN:"fixture-gh"};
  return {dir,policy,env,receipt};
}
const withPolicy=(f,mutate)=>{const p=structuredClone(f.policy);mutate(p);return {...f.env,ULC_N4_LIVE_PREFLIGHT_POLICY:JSON.stringify(p)};};
test("manual exact main first attempt and protected inputs only",t=>{
  const f=fixture(t),r=parseN4ProtectedInputs(f.env);assert.equal(r.connection.password,"fixture@password");assert.equal(r.connection.user,"neondb_owner");
  for(const [k,v] of Object.entries({GITHUB_EVENT_NAME:"schedule",GITHUB_REF:"refs/heads/other",GITHUB_RUN_ATTEMPT:"2",GITHUB_REPOSITORY:"other/repo",ULC_N4_EXPECTED_HEAD:"e".repeat(40),ULC_N4_CONFIRMATION:"CHECK-ULC-ORIGIN-ONLY",GITHUB_RUN_ID:"../bad"}))assert.throws(()=>parseN4ProtectedInputs({...f.env,[k]:v}),/DISPATCH/);
  for(const k of ["ULC_N4_LIVE_PREFLIGHT_POLICY","ULC_N4_POSTGRES_CA_PEM","CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL","GH_TOKEN"])assert.throws(()=>parseN4ProtectedInputs({...f.env,[k]:""}),/PROTECTED_INPUTS/);
});
test("protected policy rejects wrong runner, archive, CI, format and ACL pin",t=>{
  const f=fixture(t);for(const mutate of [p=>p.controllerSha="e".repeat(40),p=>p.evidenceArchiveId="123",p=>p.evidenceArchiveSha256="bad",p=>p.pgClientVersion="16.1",p=>p.url="https://foreign.invalid",p=>p.trust.anchor.deploymentId=0,p=>p.ciTrust.event="pull_request",p=>p.aclTrust.effectiveAclFormat="ulc-release-effective-acl-v1",p=>delete p.aclTrust.effectiveAclSha256])assert.throws(()=>parseN4ProtectedInputs(withPolicy(f,mutate)));
});
test("TLS CA bound to policy, CA PEM only; no accidental private key",t=>{
  const f=fixture(t);assert.throws(()=>parseN4ProtectedInputs({...f.env,ULC_N4_POSTGRES_CA_PEM:f.env.ULC_N4_POSTGRES_CA_PEM+"\n"}),/TLS_CA/);
  const invalid="-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----";assert.throws(()=>parseN4ProtectedInputs({...withPolicy(f,p=>p.caSha256=hash(invalid)),ULC_N4_POSTGRES_CA_PEM:invalid}),/TLS_CA/);
});
test("only exact direct production owner URL; no insecure or arbitrary connection options",t=>{
  const f=fixture(t),u=f.env.ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL;
  for(const v of [u.replace("ep-test","ep-test-pooler"),u.replace("neondb_owner","ulc_linz_application"),u.replace("/neondb?","/other?"),u.replace(".invalid/",".invalid:5433/"),u.replace("sslmode=require","sslmode=disable"),u+"&options=-c%20x",u+"&sslmode=require",u+"#fragment",u.replace("ep-test","foreign")])assert.throws(()=>parseN4ProtectedInputs({...f.env,ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:v}),/DB_/);
});
function archive(f,extra=false){
  const files={"receipt.json":f.receipt,"receipt.bundle.json":"fixture-rb","worker-artifact.bin":"fixture-build","build.bundle.json":"fixture-bb"};if(extra)files["extra.txt"]="not allowed";
  for(const [k,v] of Object.entries(files))writeFileSync(join(f.dir,k),v);
  execFileSync("zip",["-q",join(f.dir,"source.zip"),...Object.keys(files)],{cwd:f.dir});return readFileSync(join(f.dir,"source.zip"));
}
test("pinned archive permits four exact bounded byte members and binds receipt pin",t=>{
  const f=fixture(t),bytes=archive(f),p={...f.policy,evidenceArchiveSha256:hash(bytes)},v=readN4EvidenceArchive(join(f.dir,"read.zip"),bytes,p);assert.deepEqual(v.receiptBytes,f.receipt);assert.equal(v.artifactBytes.toString(),"fixture-build");
  assert.throws(()=>readN4EvidenceArchive(join(f.dir,"bad-digest.zip"),bytes,f.policy),/ARCHIVE_DIGEST/);
  assert.throws(()=>readN4EvidenceArchive(join(f.dir,"bad-pin.zip"),bytes,{...p,aclTrust:{...p.aclTrust,receiptSha256:digest}}),/RECEIPT_PIN/);
});
test("archive rejects unexpected members even with matching digest",t=>{
  const f=fixture(t),bytes=archive(f,true);assert.throws(()=>readN4EvidenceArchive(join(f.dir,"read.zip"),bytes,{...f.policy,evidenceArchiveSha256:hash(bytes)}),/ARCHIVE_MEMBERS/);
});
test("client container starts exactly native executables, forwards only fixed libpq values and no password argument",()=>{
  for(const cmd of ["pg_dump","psql"]){const w=clientWrapper(cmd,"123",1001,1001);assert.match(w,/--pull=never --read-only --cap-drop=ALL --security-opt=no-new-privileges/);assert.match(w,/--env PGPASSWORD --env PGSSLMODE --env PGSSLROOTCERT=\/ulc-ca.pem --env PGCHANNELBINDING=require/);assert.match(w,/readonly/);assert.match(w,new RegExp("--entrypoint /usr/local/bin/"+cmd));assert.match(w,/postgres:18-alpine@sha256:[a-f0-9]{64} "\$@"/);assert.doesNotMatch(w,/--env (GH_TOKEN|CLOUDFLARE_API_TOKEN)|--privileged|PGPASSWORD=|docker.sock/);}
  assert.throws(()=>clientWrapper("postgres","123",1001,1001));assert.throws(()=>clientWrapper("psql","0;bad",1001,1001));assert.throws(()=>clientWrapper("psql","123",0,0));
});
test("CLI missing protected or valid policy is hard STOP without raw values",t=>{
  const f=fixture(t),path=fileURLToPath(new URL("./ulc-linz-release-live-runner.mjs",import.meta.url));const r=spawnSync(process.execPath,[path],{env:{...f.env,ULC_N4_LIVE_PREFLIGHT_POLICY:"fixture-sensitive-invalid"},encoding:"utf8"});assert.equal(r.status,1);assert.equal(r.stdout,"");assert.equal(r.stderr.trim(),"ULC_N4_LIVE_PREFLIGHT_STOP:INPUT:POLICY_JSON");
});
test("existing workflow isolates manual N4 job and keeps scheduled/ordinary audit with no N4 protected input",()=>{
  const w=readFileSync(new URL("../.github/workflows/ulc-linz-canonical-origin-audit.yml",import.meta.url),"utf8"),[old,tail]=w.split("\n  n4-live-read-only:\n"),[mode,boot]=tail.split("\n  n4-bootstrap-read-only:\n");assert.ok(mode);assert.match(old,/cron: "19 5 \* \* \*"/);assert.match(old,/default: origin-only/);assert.match(old,/gh attestation verify --help/);for(const flag of ["--bundle","--repo","--predicate-type","--source-ref","--source-digest","--signer-digest","--cert-identity","--deny-self-hosted-runners","--format"])assert.ok(old.includes(flag));assert.equal((old.match(/github.event_name != 'workflow_dispatch' \|\| inputs.mode == 'origin-only'/g)||[]).length,2);assert.doesNotMatch(old,/ULC_N4_POSTGRES_CA_PEM|ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL/);assert.match(mode,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main' && inputs.mode == 'n4-live-preflight'/);assert.match(mode,/environment: m4-dr/);assert.match(mode,/fetch-depth: 0/);assert.match(mode,/test "\$GITHUB_RUN_ATTEMPT" = 1/);assert.match(mode,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);assert.match(mode,/if: always\(\)/);assert.doesNotMatch(mode,/write\s*$|WRITE_TOKEN|MIGRATION_DATABASE_URL|actions\/attest@|wrangler|pg_restore|upload-artifact/m);assert.deepEqual([...mode.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(x=>x[1]).sort(),["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL","ULC_N4_LIVE_PREFLIGHT_POLICY","ULC_N4_POSTGRES_CA_PEM"].sort());
});


// Exercise the real gh binary with the production download function, not a
// mock CLI or a live API. TLS and both redirect origins are loopback-only.
test("real gh ZIP GET is byte-exact over TLS redirect; no token forwarded and failures stop",async t=>{
  const f=fixture(t),cert=join(f.dir,"https-cert.pem"),key=join(f.dir,"https-key.pem");
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",key,"-out",cert,"-days","1","-subj","/CN=fixture-only","-addext","subjectAltName=IP:127.0.0.1,IP:127.0.0.2","-addext","basicConstraints=critical,CA:TRUE"],{stdio:"ignore"});
  const binary=Buffer.from([0,255,1,27,91,51,49,109,0,13,10,128,254]);
  const members={"receipt.json":f.receipt,"receipt.bundle.json":"fixture-rb","worker-artifact.bin":binary,"build.bundle.json":"fixture-bb"};
  for(const [name,value] of Object.entries(members))writeFileSync(join(f.dir,name),value);
  execFileSync("zip",["-0","-q",join(f.dir,"binary.zip"),...Object.keys(members)],{cwd:f.dir});
  const zip=readFileSync(join(f.dir,"binary.zip")),p={...f.policy,evidenceArchiveSha256:hash(zip)};
  const tls={key:readFileSync(key),cert:readFileSync(cert)},requests=[];
  let response=zip,apiStatus=302,downloadStatus=200;
  const listen=async(server,host)=>{await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,host,resolve);});t.after(()=>new Promise(resolve=>server.close(resolve)));return server.address().port;};
  const download=createServer(tls,(req,res)=>{requests.push({origin:"download",method:req.method,path:req.url,auth:req.headers.authorization});res.writeHead(downloadStatus,{"Content-Type":"application/zip"});res.end(response);});
  const downloadPort=await listen(download,"127.0.0.2");
  const api=createServer(tls,(req,res)=>{requests.push({origin:"api",method:req.method,path:req.url,auth:req.headers.authorization});if(apiStatus===302){res.writeHead(302,{Location:`https://127.0.0.2:${downloadPort}/signed-zip?fixture=1`});res.end();}else{res.writeHead(apiStatus,{"Content-Type":"application/json"});res.end('{"message":"fixture failure"}');}});
  const port=await listen(api,"127.0.0.1");
  const env={PATH:process.env.PATH,HOME:f.dir,GH_CONFIG_DIR:f.dir,GH_HOST:`127.0.0.1:${port}`,GH_ENTERPRISE_TOKEN:"fixture-only-token",GH_PROMPT_DISABLED:"1",GH_NO_UPDATE_NOTIFIER:"1",GH_NO_EXTENSION_UPDATE_NOTIFIER:"1",SSL_CERT_FILE:cert,NO_PROXY:"127.0.0.1,127.0.0.2",LC_ALL:"C"};
  const moduleUrl=new URL("./ulc-linz-release-live-runner.mjs",import.meta.url).href;
  const run=()=>promisify(execFile)(process.execPath,["--input-type=module","-e",`import { downloadN4EvidenceArchive } from ${JSON.stringify(moduleUrl)}; try { process.stdout.write(downloadN4EvidenceArchive(123,process.env)); } catch { process.exitCode=1; }`],{env,encoding:"buffer",timeout:15000,maxBuffer:45*1024*1024});
  const {stdout}=await run();assert.deepEqual(stdout,zip);
  assert.deepEqual(requests,[{origin:"api",method:"GET",path:`/api/v3/repos/${repo}/actions/artifacts/123/zip`,auth:requests[0]?.auth},{origin:"download",method:"GET",path:"/signed-zip?fixture=1",auth:undefined}]);
  assert.match(requests[0].auth,/^(?:token|Bearer) fixture-only-token$/i);
  assert.deepEqual(readN4EvidenceArchive(join(f.dir,"downloaded.zip"),stdout,p).artifactBytes,binary);
  response=Buffer.from(zip);response[response.length-1]^=1;
  const tampered=(await run()).stdout;assert.throws(()=>readN4EvidenceArchive(join(f.dir,"tampered.zip"),tampered,p),/ARCHIVE_DIGEST/);
  response=Buffer.from("not a ZIP");const wrong=(await run()).stdout;assert.throws(()=>readN4EvidenceArchive(join(f.dir,"wrong-body.zip"),wrong,p),/ARCHIVE_DIGEST/);
  downloadStatus=403;await assert.rejects(run());
  apiStatus=404;await assert.rejects(run());
  for(const value of [0,-1,"123",Number.MAX_SAFE_INTEGER+1,"123/../../other"])assert.throws(()=>downloadN4EvidenceArchive(value,env),/ARCHIVE_ID/);
});

function bootstrapFixture(f){
 const policy={format:"ulc-n4-bootstrap-policy-v2",controllerSha:sha,caSha256:f.policy.caSha256,pgClientVersion:"18.7",anchor:{securityRoleTrust:{cleanupRoleSha256:"c".repeat(64),readRoleSha256:"d".repeat(64)},sourceSha:sha,activeWorkerVersion:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",databaseTargetSha256:f.policy.aclTrust.databaseTargetSha256}};
 const env={...f.env,ULC_N4_CONFIRMATION:"CHECK-ULC-N4-BOOTSTRAP-ONLY",ULC_N4_BOOTSTRAP_POLICY:JSON.stringify(policy)};delete env.ULC_N4_LIVE_PREFLIGHT_POLICY;
 return {env,policy};
}
test("bootstrap permits only LF/CRLF and single final newline variations of the independently pinned CA",t=>{
 const f=fixture(t),b=bootstrapFixture(f),lf=f.env.ULC_N4_POSTGRES_CA_PEM.trimEnd(),crlf=lf.replace(/\n/g,"\r\n");
 const variants=[lf,lf+"\n",crlf,crlf+"\r\n"];
 for(const pinned of variants)for(const supplied of variants){
   const env={...b.env,ULC_N4_BOOTSTRAP_POLICY:JSON.stringify({...b.policy,caSha256:hash(pinned)}),ULC_N4_POSTGRES_CA_PEM:supplied};
   assert.equal(parseN4BootstrapInputs(env).ca,lf+"\n");
 }
 for(const supplied of [lf+"\n\n"," "+lf,lf+" ",lf.replace(/\n/,"\r"),lf.replace(/\n([A-Za-z0-9])/,"\nZ$1"),lf+"\n"+lf]){
   assert.throws(()=>parseN4BootstrapInputs({...b.env,ULC_N4_POSTGRES_CA_PEM:supplied}),/TLS_CA_(FORMAT|HASH)/);
 }
 const privateKey=readFileSync(join(f.dir,"key.pem"),"utf8"),mixed=lf+"\n"+privateKey,notCert="-----BEGIN CERTIFICATE-----\nNOT-A-CERTIFICATE\n-----END CERTIFICATE-----";
 for(const supplied of [privateKey,mixed,notCert]){
   assert.throws(()=>parseN4BootstrapInputs({...b.env,ULC_N4_BOOTSTRAP_POLICY:JSON.stringify({...b.policy,caSha256:hash(supplied)}),ULC_N4_POSTGRES_CA_PEM:supplied}),/TLS_CA_FORMAT/);
 }
 // The stronger authenticated preflight byte pin is not normalized.
 assert.throws(()=>parseN4ProtectedInputs({...f.env,ULC_N4_POSTGRES_CA_PEM:crlf}),/TLS_CA_HASH/);
 assert.equal(parseN4ProtectedInputs(f.env).ca,f.env.ULC_N4_POSTGRES_CA_PEM);
});
test("bootstrap input diagnostics are deterministic and never expose supplied values",t=>{
 const f=fixture(t),b=bootstrapFixture(f),u=b.env.ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL,path=fileURLToPath(new URL("./ulc-linz-release-live-runner.mjs",import.meta.url));
 const policy=edit=>{const p=structuredClone(b.policy);edit(p);return JSON.stringify(p);};
 const cases=[
   ["PROTECTED_INPUTS_POLICY",{ULC_N4_BOOTSTRAP_POLICY:""}],
   ["PROTECTED_INPUTS_CA",{ULC_N4_POSTGRES_CA_PEM:""}],
   ["PROTECTED_INPUTS_DB",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:""}],
   ["PROTECTED_INPUTS_ACCOUNT",{CLOUDFLARE_ACCOUNT_ID:""}],
   ["PROTECTED_INPUTS_PROVIDER_TOKEN",{CLOUDFLARE_API_TOKEN:""}],
   ["PROTECTED_INPUTS_GITHUB_TOKEN",{GH_TOKEN:""}],
   ["DISPATCH",{GITHUB_RUN_ATTEMPT:"2"}],
   ["POLICY_JSON",{ULC_N4_BOOTSTRAP_POLICY:"fixture-sensitive-invalid"}],
   ["POLICY_SIZE",{ULC_N4_BOOTSTRAP_POLICY:"a".repeat(48001)}],
   ["POLICY_FORMAT",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.extra="fixture-sensitive")}],
   ["POLICY_HEAD",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.controllerSha="c".repeat(40))}],
   ["POLICY_CA_PIN",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.caSha256="fixture-sensitive")}],
   ["POLICY_CLIENT_VERSION",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.pgClientVersion="17.1")}],
   ["BOOTSTRAP_ANCHOR",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.anchor.activeWorkerVersion="fixture-sensitive")}],
   ["TLS_CA_FORMAT",{ULC_N4_POSTGRES_CA_PEM:"fixture-sensitive-invalid"}],
   ["TLS_CA_HASH",{ULC_N4_BOOTSTRAP_POLICY:policy(p=>p.caSha256=digest)}],
   ["DB_TARGET_URL",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:"fixture-sensitive-invalid"}],
   ["DB_TARGET_HOST",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("ep-test","ep-test-pooler")}],
   ["DB_TARGET_PORT",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace(".invalid/",".invalid:5433/")}],
   ["DB_TARGET_NAME",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("/neondb?","/foreign?")}],
   ["DB_TARGET_ROLE",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("neondb_owner","foreign")}],
   ["DB_TARGET_PASSWORD",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("fixture%40password","%0A")}],
   ["DB_TARGET_FRAGMENT",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u+"#fixture-sensitive"}],
   ["DB_OPTIONS",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u+"&sslmode=require"}],
   ["DB_OPTIONS",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("sslmode=require","sslmode=disable")}],
   ["DB_PIN",{ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL:u.replace("ep-test","foreign")}],
   ["PROVIDER_ACCOUNT",{CLOUDFLARE_ACCOUNT_ID:"fixture-sensitive-invalid"}],
   ["PROVIDER_TOKEN",{CLOUDFLARE_API_TOKEN:"fixture-sensitive\ninvalid"}]
 ];
 for(const [code,edit] of cases){
   // No working directory or credentials for external commands: all must stop at INPUT.
   const r=spawnSync(process.execPath,[path],{env:{...b.env,...edit},encoding:"utf8",timeout:10000});
   assert.equal(r.status,1,code);assert.equal(r.stdout,"",code);
   assert.equal(r.stderr.trim(),"ULC_N4_LIVE_PREFLIGHT_STOP:INPUT:"+code,code);
 }
});
test("bootstrap policy is distinct, main-only, and requires independently pinned DB identity and CA",t=>{
 const f=fixture(t),p={format:"ulc-n4-bootstrap-policy-v2",controllerSha:sha,caSha256:f.policy.caSha256,pgClientVersion:"18.7",anchor:{securityRoleTrust:{cleanupRoleSha256:"c".repeat(64),readRoleSha256:"d".repeat(64)},sourceSha:sha,activeWorkerVersion:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",databaseTargetSha256:f.policy.aclTrust.databaseTargetSha256}};
 const e={...f.env,ULC_N4_CONFIRMATION:"CHECK-ULC-N4-BOOTSTRAP-ONLY",ULC_N4_BOOTSTRAP_POLICY:JSON.stringify(p)};delete e.ULC_N4_LIVE_PREFLIGHT_POLICY;
 assert.equal(parseN4BootstrapInputs(e).connection.user,"neondb_owner");assert.throws(()=>parseN4ProtectedInputs(e),/DISPATCH/);
 for(const [k,v] of Object.entries({GITHUB_RUN_ATTEMPT:"2",GITHUB_REF:"refs/heads/other",GITHUB_EVENT_NAME:"push",ULC_N4_CONFIRMATION:"CHECK-ULC-N4-LIVE-ONLY",ULC_N4_EXPECTED_HEAD:"c".repeat(40)}))assert.throws(()=>parseN4BootstrapInputs({...e,[k]:v}),/DISPATCH/);
 for(const edit of [x=>x.anchor.databaseTargetSha256=digest,x=>x.caSha256=digest,x=>x.anchor.activeWorkerVersion="wrong",x=>x.controllerSha="c".repeat(40),x=>x.referenceValuesApproved=true]){const x=structuredClone(p);edit(x);assert.throws(()=>parseN4BootstrapInputs({...e,ULC_N4_BOOTSTRAP_POLICY:JSON.stringify(x)}));}
});
test("bootstrap summary emits only candidate hashes and never release authority",()=>{
 const r={format:"ulc-release-bootstrap-v1",referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false,provider:{providerReadPerformed:true,productionBuildSha:sha,productionVersion:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",targetSha256:digest,runtimeConfigSha256:digest,productionDatabaseSha256:digest,secret:"fixture-secret"},database:{databaseReadPerformed:true,referenceValuesApproved:false,allowsRelease:false,deploymentAuthorized:false,databaseTargetSha256:digest,effectiveAclSha256:digest,effectiveAclFormat:"ulc-release-effective-acl-v4",schema:{format:"pg-dump-schema-ddl-v1",shapeSha256:digest,ownerAclDdlSha256:digest},raw:"fixture-catalog"}};
 const s=bootstrapSummary(r,sha);assert.doesNotMatch(s,/fixture-secret|fixture-catalog/);assert.equal(JSON.parse(s).status,"BLOCKED");assert.equal(JSON.parse(s).referenceValuesApproved,false);
 assert.throws(()=>bootstrapSummary({...r,referenceValuesApproved:true},sha),/BOOTSTRAP_REPORT/);assert.throws(()=>bootstrapSummary({...r,allowsRelease:true},sha),/BOOTSTRAP_REPORT/);
});
test("bootstrap job is separately guarded with only contents read and own protected policy",()=>{
 const w=readFileSync(new URL("../.github/workflows/ulc-linz-canonical-origin-audit.yml",import.meta.url),"utf8"),boot=w.split("\n  n4-bootstrap-read-only:\n")[1];
 assert.ok(boot);assert.match(boot,/github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main' && inputs.mode == 'n4-bootstrap'/);assert.match(boot,/environment: m4-dr/);assert.match(boot,/permissions:\n      contents: read\n    steps:/);assert.match(boot,/CHECK-ULC-N4-BOOTSTRAP-ONLY/);assert.match(boot,/test "\$GITHUB_RUN_ATTEMPT" = 1/);assert.match(boot,/if: always\(\)/);assert.doesNotMatch(boot,/ULC_N4_LIVE_PREFLIGHT_POLICY|write\s*$|actions\/attest@|upload-artifact|wrangler|pg_restore/m);
});

test("protected policies require distinct independent cleanup/read pins",t=>{
 const f=fixture(t);
 for(const edit of [p=>delete p.aclTrust.securityRoleTrust,p=>p.aclTrust.securityRoleTrust.readRoleSha256=p.aclTrust.securityRoleTrust.cleanupRoleSha256,p=>p.aclTrust.securityRoleTrust.cleanupRoleSha256="fixture-private"]){
  const p=structuredClone(f.policy);edit(p);assert.throws(()=>parseN4ProtectedInputs({...f.env,ULC_N4_LIVE_PREFLIGHT_POLICY:JSON.stringify(p)}),/ACL_PIN/);
 }
});
