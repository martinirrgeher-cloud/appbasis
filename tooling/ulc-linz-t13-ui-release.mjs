/**
 * One scoped ULC Linz follow-up Worker release: T11 live source + exactly
 * the reviewed PR #767 UI/permission-label changes. Not a generic main deploy.
 * Provider mutation is performed only by its separately guarded workflow.
 */
import { spawnSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleT11LiveSource, loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T11_RELEASE_HEAD = "7bd70d10c117d969efb12d31ff5a32237e1b121b";
export const T11_UPLOADED_SOURCE = "79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const FEATURE_HEAD = "c6280a9f5354fe11edacc73b35cba76c061a082d";
export const RELEASE_ID = "t13-ui-permissions-20261205";
const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export const EXTRA_FILES = Object.freeze([
  Object.freeze({ path:"apps/ulc-linz/worker/user-admin-ui.ts", hash:"3974874187a01f077483094bbb00032ed0c13a35", kind:"source" }),
  Object.freeze({ path:"apps/ulc-linz/worker/user-admin-permission-profiles.ts", hash:"0f600184619e15d46ba2c87f48960ce1742a8be8", kind:"source" }),
  Object.freeze({ path:"apps/ulc-linz/test/user-admin-invitations-ui.test.ts", hash:"c186c8c319bfdff38f52b06062168bf3b6314d57", kind:"test" }),
  Object.freeze({ path:"apps/ulc-linz/test/user-admin-access-roles.test.ts", hash:"b900c8bb5384cdac7b3833852e82f9562e7de226", kind:"test" }),
]);
function must(ok, message) { if (!ok) throw new Error("ULC UI release denied: " + message); }
function git(args,{binary=false}={}) {
  const r=spawnSync("git",args,{encoding:binary?null:"utf8",maxBuffer:32*1024*1024});
  must(!r.error && r.status===0,"git command or immutable source unavailable: "+args[0]);
  return binary?r.stdout:String(r.stdout).trim();
}
function message(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function exactAnnotations(version, sha, auth, origin) {
  return version?.annotations?.["workers/tag"]===TAG &&
    version?.annotations?.["workers/message"]===message(sha,auth,origin);
}
export function verifyUlcT13SourceHead(head=git(["rev-parse","HEAD"])) {
  must(SHA.test(head),"head malformed");
  for (const sha of [T11_RELEASE_HEAD,FEATURE_HEAD]) {
    git(["cat-file","-e",sha+"^{commit}"]);
    git(["merge-base","--is-ancestor",sha,head]);
  }
  for(const entry of EXTRA_FILES) {
    must(git(["rev-parse",FEATURE_HEAD+":"+entry.path])===entry.hash,
      "reviewed blob changed: "+entry.path);
    must(git(["rev-parse",head+":"+entry.path])===entry.hash,
      "unreviewed follow-up modification: "+entry.path);
  }
  return Object.freeze({ featureHead:FEATURE_HEAD, sourceCount:2,
    testCount:2, originalT11Head:T11_RELEASE_HEAD });
}
export async function assembleUlcT13Source(root,head=git(["rev-parse","HEAD"])) {
  must(typeof root==="string" && root.startsWith("/") && resolve(root)!==process.cwd(),
    "build destination must be isolated absolute path");
  verifyUlcT13SourceHead(head);
  const {plan,live}=await loadT11LivePlan();
  validateT11LivePlan(plan,live);
  // T11's original strict verifier gets its actual historical release SHA.
  // Never weaken or reinterpret it to accept the current unrelated main tree.
  const source=await assembleT11LiveSource(plan,live,root,T11_RELEASE_HEAD);
  const base=resolve(root);
  for(const item of EXTRA_FILES) {
    const target=resolve(base,item.path);
    must(target.startsWith(base+sep),"path escapes build root");
    const bytes=git(["show",FEATURE_HEAD+":"+item.path],{binary:true});
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,bytes,{mode:0o644});
    must(git(["hash-object",target])===item.hash,"copied file SHA changed: "+item.path);
  }
  const touched=new Set([
    "apps/ulc-linz/worker/ui.ts",
    ...plan.reviewedSource.map(x=>x.path),
    ...plan.reviewedTests.map(x=>x.path),
    ...EXTRA_FILES.map(x=>x.path),
  ]);
  const changed=git(["-C",base,"diff","--name-only"]).split("\n").filter(Boolean);
  const added=git(["-C",base,"ls-files","--others","--exclude-standard"]).split("\n").filter(Boolean);
  must([...changed,...added].every(path=>touched.has(path)),"isolated source changed outside exact reviewed overlay");
  // Copied files which were already identical to the pinned base need not appear in git diff;
  // the exact SHA of every copied file was checked by T11 and above.
  return Object.freeze({root:base,filesCopied:source.filesCopied+EXTRA_FILES.length,
    originalT11Preserved:true,followUpRuntimeFiles:2,followUpTests:2});
}
export function verifyUlcT13ProviderState({
  workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
  authHmac,originHmac,releaseSha,phase,live,plan,expectedBaseVersion=null
}) {
  validateT11LivePlan(plan,live);
  must(HEX64.test(authHmac)&&HEX64.test(originHmac)&&SHA.test(releaseSha),
    "malformed release identity or auth/origin fingerprint");
  must(["preflight","uploaded","resume","deployed"].includes(phase),"invalid release phase");
  const w=workerResponse?.result;
  must(workerResponse?.success===true&&w?.name===WORKER&&
    w?.subdomain?.enabled===true&&w?.subdomain?.previews_enabled===false&&
    Array.isArray(w?.references?.domains)&&w.references.domains.length===0,
    "worker, pilot ingress or domain drift");
  must(scriptsResponse?.success===true&&Array.isArray(scriptsResponse.result),"scripts inventory invalid");
  const scripts=scriptsResponse.result.filter(v=>v?.id===WORKER);
  must(scripts.length===1 && (scripts[0].routes===undefined||scripts[0].routes===null||
    (Array.isArray(scripts[0].routes)&&scripts[0].routes.length===0)),
    "Worker route drift");
  must(versionsResponse?.success===true&&Array.isArray(versionsResponse.result),"version inventory invalid");
  must(deploymentsResponse?.success===true,"deployment inventory invalid");
  const versions=versionsResponse.result;
  const old=versions.filter(v=>v?.id===live.versionId);
  must(old.length===1&&exactAnnotations(old[0],live.annotationSha,authHmac,originHmac),
    "original live source provenance invalid");
  const base=versions.filter(v=>exactAnnotations(v,T11_UPLOADED_SOURCE,authHmac,originHmac));
  must(base.length===1&&UUID.test(base[0].id)&&base[0].id!==live.versionId,
    "unique actually deployed T11 version missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&base[0].id===expectedBaseVersion,
      "T11 live version changed since first provider readback");
  const next=versions.filter(v=>exactAnnotations(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate follow-up release version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC UI follow-up deployment"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"follow-up version already uploaded, use guarded resume after audit");
    must(active===base[0].id,"live pilot is not the verified T11 version at 100 percent");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&
      next[0].annotations?.["workers/tag"]===TAG,
      "exactly one annotated follow-up version required");
    const wanted=phase==="deployed"?next[0].id:base[0].id;
    must(active===wanted,"active version or traffic changed unexpectedly");
  }
  return Object.freeze({phase,previousVersion:base[0].id,
    targetVersion:next[0]?.id??null,readOnly:true,pilotUnchanged:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    const proof=verifyUlcT13SourceHead();
    console.log(JSON.stringify({releaseId:RELEASE_ID,...proof}));return;
  }
  if(mode==="source"&&args.length===1) {
    console.log(JSON.stringify(await assembleUlcT13Source(args[0])));return;
  }
  if(mode==="state"&&args.length===5) {
    const [phase,...paths]=args;
    const {plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT13ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      phase,authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,live,plan,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T13-UI <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T13 verification invalid");process.exitCode=1;});
