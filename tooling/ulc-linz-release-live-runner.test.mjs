import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseN4ProtectedInputs, readN4EvidenceArchive, clientWrapper } from "./ulc-linz-release-live-runner.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex"),sha="a".repeat(40),digest="b".repeat(64),repo="martinirrgeher-cloud/appbasis";
const rule=event=>({workflowId:12,event,actor:"operator",jobs:[{name:"a",steps:["b"]}]});
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),"n4-runner-fixture-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",join(dir,"key.pem"),"-out",join(dir,"ca.pem"),"-days","1","-subj","/CN=fixture-only","-addext","basicConstraints=critical,CA:TRUE"],{stdio:"ignore"});
  const ca=readFileSync(join(dir,"ca.pem"),"utf8"),host="ep-test.neon.example.invalid",database="neondb",receipt=Buffer.from("fixture receipt bytes");
  const signer={controllerSha:sha,workflowPath:".github/workflows/ci.yml"};
  const policy={format:"ulc-n4-live-runner-policy-v1",controllerSha:sha,evidenceArchiveId:123,evidenceArchiveSha256:digest,caSha256:hash(ca),pgClientVersion:"18.7",signerTrust:{targetSha256:digest,receiptSigner:signer,buildSigner:signer,maxBuildAgeMs:1000},trust:{anchor:{deploymentId:12,receiptSha256:digest},receiptRun:rule("workflow_dispatch"),buildRun:rule("push")},ciTrust:rule("push"),aclTrust:{effectiveAclFormat:"ulc-release-effective-acl-v2",effectiveAclSha256:digest,receiptSha256:hash(receipt),databaseTargetSha256:hash(JSON.stringify({format:"ulc-release-database-target-v1",host,port:5432,database}))}};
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
  const f=fixture(t),path=fileURLToPath(new URL("./ulc-linz-release-live-runner.mjs",import.meta.url));const r=spawnSync(process.execPath,[path],{env:{...f.env,ULC_N4_LIVE_PREFLIGHT_POLICY:"fixture-sensitive-invalid"},encoding:"utf8"});assert.equal(r.status,1);assert.equal(r.stdout,"");assert.equal(r.stderr.trim(),"ULC_N4_LIVE_PREFLIGHT_STOP:INPUT");
});
test("existing workflow isolates manual N4 job and keeps scheduled/ordinary audit with no N4 protected input",()=>{
  const w=readFileSync(new URL("../.github/workflows/ulc-linz-canonical-origin-audit.yml",import.meta.url),"utf8"),[old,mode]=w.split("\n  n4-live-read-only:\n");assert.ok(mode);assert.match(old,/cron: "19 5 \* \* \*"/);assert.match(old,/default: origin-only/);assert.equal((old.match(/github.event_name != 'workflow_dispatch' \|\| inputs.mode == 'origin-only'/g)||[]).length,2);assert.doesNotMatch(old,/ULC_N4_POSTGRES_CA_PEM|ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL/);assert.match(mode,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main' && inputs.mode == 'n4-live-preflight'/);assert.match(mode,/environment: m4-dr/);assert.match(mode,/fetch-depth: 0/);assert.match(mode,/test "\$GITHUB_RUN_ATTEMPT" = 1/);assert.match(mode,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);assert.match(mode,/if: always\(\)/);assert.doesNotMatch(mode,/write\s*$|WRITE_TOKEN|MIGRATION_DATABASE_URL|actions\/attest@|wrangler|pg_restore|upload-artifact/m);assert.deepEqual([...mode.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(x=>x[1]).sort(),["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL","ULC_N4_LIVE_PREFLIGHT_POLICY","ULC_N4_POSTGRES_CA_PEM"].sort());
});
