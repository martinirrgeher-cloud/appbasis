/** Bounded reviewed maintenance. Pure; no provider access or DDL. */
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {verifyAp20ReviewAdmission,isAp20ReviewablePath,isAp20DeployablePath} from "./ulc-linz-production-only-ap20.mjs";
import {assertMigrationFirstCompatibility} from "./ulc-linz-production-only-reconcile.mjs";
export const OPS_MODE="reviewed-ops-and-app-chain";
export const CRITICAL_GO_PREFIX="ULC-PRODUCTION-ONLY-APPROVED:";
const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const must=(ok,why)=>{if(!ok)throw Error("ULC RELEASE V2 STOP: "+why);};
export const exactCriticalGo=(confirmation,sha)=>SHA.test(sha||"")&&confirmation===CRITICAL_GO_PREFIX+sha;
const ciPaths=new Set([".github/workflows/ci.yml","tooling/ci-exact-head-contract.test.mjs",
  "tooling/ci-ulc-scope.mjs","docs/ULC-LINZ-PLUS-DELIVERY.md"]);
const ap9Paths=new Set([".github/workflows/ci.yml",".github/workflows/ulc-linz-canonical-origin-audit.yml",
  ".github/workflows/ulc-linz-k2-offline-restore.yml","docs/ULC-LINZ-CANONICAL-URL.md",
  "tooling/ULC-LINZ-RELEASE.md","tooling/ulc-linz-backup-freshness.mjs",
  "tooling/ulc-linz-backup-freshness.test.mjs","tooling/ulc-linz-canonical-origin-audit.mjs",
  "tooling/ulc-linz-canonical-origin-audit.test.mjs","tooling/ulc-linz-k2-offline-restore-workflow.test.mjs",
  "tooling/ulc-linz-legacy-bindings-audit.mjs","tooling/ulc-linz-legacy-bindings-audit.test.mjs"]);
const transitionPaths=new Set(["tooling/ULC-LINZ-RELEASE.md","apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts",".github/workflows/ci.yml",".github/workflows/ulc-linz-production-only-release.yml","docs/ULC-LINZ-PLUS-DELIVERY.md","tooling/ci-exact-head-contract.test.mjs","tooling/ci-ulc-scope.mjs","tooling/ulc-linz-production-only-migration-gate.mjs","tooling/ulc-linz-production-only-contract.mjs","tooling/ulc-linz-production-only-contract.test.mjs","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs","tooling/ulc-linz-production-only-release.mjs","tooling/ulc-linz-production-only-workflow.test.mjs","tooling/ulc-linz-release-v2-admission.mjs","tooling/ulc-linz-release-v2-admission.test.mjs"]);
// One source-only follow-up to the exact AP10 introduction; not a new
// reusable authorization for security-sensitive test or release code.
const ap105Paths=new Set(["apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs","tooling/ulc-linz-production-only-migration-gate.mjs"]);
const ap105Base="eace9b2ffdff474408278490a6cb7190643105e2";
const ap105Branch="audit/ulc-ap10-5-canonical-http-20261218";
const ap105Merged="d74d88bc5e2ca49b585aa7390097969ec180d0ae";
const ap105Head="252096882eef4eb63c090fe7f94a0294b1edc2f2";
const ap105AuthPaths=new Set([...ap105Paths,"tooling/ULC-LINZ-RELEASE.md"]);
const ap105AuthBranch="audit/ulc-ap10-5-authenticated-http-20261218";
const transitionAdds=new Set(["tooling/ulc-linz-production-only-migration-gate.mjs","tooling/ci-ulc-scope.mjs","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs"]);
const ap9Adds=new Set(["tooling/ulc-linz-backup-freshness.mjs","tooling/ulc-linz-backup-freshness.test.mjs"]);
const valid=changes=>Array.isArray(changes)&&changes.length>0&&changes.length<=150&&
  new Set(changes.map(x=>x?.path)).size===changes.length&&
  changes.every(x=>typeof x.path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(x.path)&&
    !x.path.startsWith("/")&&!x.path.includes("//")&&!x.path.split("/").includes("..")&&["A","M"].includes(x.status));
const exact=(changes,paths,adds)=>valid(changes)&&changes.length===paths.size&&
  changes.every(x=>paths.has(x.path)&&x.status===(adds.has(x.path)?"A":"M"));
export const isCiMaintenance=changes=>valid(changes)&&changes.length<=ciPaths.size&&
  changes.every(x=>x.status==="M"&&ciPaths.has(x.path))&&
  changes.some(x=>x.path!=="docs/ULC-LINZ-PLUS-DELIVERY.md");
// Post-V27: reviewed source maintenance belongs to stable operational file
// roles, not to one-off PR numbers. These paths are CRITICAL, never review-free.
// New executable tooling, production workflows (except specifically named
// CI/source-policy/offline-restore), runtime, provider config, SQL, and deletes
// still require a separately admitted release contract.
export const REVIEWED_CHAIN_LIMIT=32; // bounded complete API inventory, not seven packages
const sourceMaintenancePaths=new Set([
  ...ciPaths,"AGENTS.md",".github/PULL_REQUEST_TEMPLATE.md",
  ".github/workflows/ulc-linz-k2-offline-restore.yml",
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  "tooling/ulc-linz-k2-backup-plan.mjs",
  "tooling/ulc-linz-k2-offline-restore-workflow.test.mjs",
  "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
  // CI-only pinned PostgreSQL helper image; modifications require independent review.
  "tooling/postgres-test-image.mjs",
  "tooling/ulc-linz-production-only-ap12.mjs",
  "tooling/ulc-linz-production-only-ap12.test.mjs",
  "tooling/ulc-linz-production-only-ap13.mjs",
  "tooling/ulc-linz-production-only-contract.test.mjs",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-production-only-workflow.test.mjs",
  "tooling/ulc-linz-production-only-maintenance.mjs",
  "tooling/ulc-linz-production-only-maintenance.test.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
  "tooling/ulc-linz-retired-oneoff-production-releases.test.mjs",
  "tooling/ulc-linz-v27-release-readiness.test.mjs",
  "tooling/ulc-linz-production-only-schema-catalog.mjs",
  ".github/workflows/ulc-linz-production-only-ap20-decision.yml",
  "tooling/ulc-linz-production-only-ap20-decision.mjs",
  "tooling/ulc-linz-production-only-ap20.mjs",
  "tooling/ulc-linz-production-only-ap20.test.mjs",
  "tooling/ulc-linz-production-only-ap202-risk.mjs",
  "docs/ulc-linz/AP20-2-RISK-BASED-REVIEW.md",
  "docs/ulc-linz/AP20-REVIEW-POLICY-CANDIDATE.md",
  "tooling/ULC-LINZ-RELEASE.md","CURRENT-GATE.md",
]);
const approvedSourceAdds=new Set(["tooling/ulc-linz-production-only-schema-catalog.mjs",
  ".github/workflows/ulc-linz-production-only-ap20-decision.yml","tooling/ulc-linz-production-only-ap20-decision.mjs",
  "tooling/ulc-linz-production-only-ap20.mjs","tooling/ulc-linz-production-only-ap20.test.mjs",
  "tooling/ulc-linz-production-only-ap202-risk.mjs",
  "docs/ulc-linz/AP20-2-RISK-BASED-REVIEW.md",
  "docs/ulc-linz/AP20-REVIEW-POLICY-CANDIDATE.md"]);
export const isReviewedSourceMaintenance=changes=>valid(changes)&&changes.every(x=>
  sourceMaintenancePaths.has(x.path)&&(x.status==="M"||
    (x.status==="A"&&approvedSourceAdds.has(x.path))));
export const maybeOpsMaintenance=changes=>isCiMaintenance(changes)||
  exact(changes,ap9Paths,ap9Adds)||exact(changes,transitionPaths,transitionAdds)||
  exact(changes,ap105Paths,new Set())||exact(changes,ap105AuthPaths,new Set());
const isAp9=s=>s.previousSha==="6b778225fac98965d0186da29846462e1bf488b2"&&
  s.pr.number===1005&&s.pr.merge_commit_sha==="e3337f0d4f66d018f062224532d91df04d998934"&&
  s.pr.head.sha==="26e5c61ecd435761bae3e8f123f1a77ae9202f1d"&&exact(s.changes,ap9Paths,ap9Adds);
const isTransition=s=>s.pr.number===1013&&s.previousSha==="e3337f0d4f66d018f062224532d91df04d998934"&&
  s.pr.head.ref==="audit/ulc-ap10-b-reviewed-release-20261217"&&exact(s.changes,transitionPaths,transitionAdds);
const isAp105=s=>s.previousSha===ap105Base&&s.pr.number===1014&&s.pr.merge_commit_sha===ap105Merged&&
  s.pr.head.sha===ap105Head&&s.pr.head.ref===ap105Branch&&exact(s.changes,ap105Paths,new Set());
const isAp105Auth=s=>s.previousSha===ap105Merged&&s.pr.head.ref===ap105AuthBranch&&
  exact(s.changes,ap105AuthPaths,new Set());
const identity=(pr,sha)=>pr?.merged===true&&typeof pr.merged_at==="string"&&
  Number.isSafeInteger(pr.number)&&pr.number>0&&pr.merge_commit_sha===sha&&
  pr.base?.ref==="main"&&pr.user?.login==="martinirrgeher-cloud"&&
  pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  pr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&SHA.test(pr.head?.sha||"");
// Reviewed composition is not an AP20 waiver. Only mechanical changes to
// component wiring in the central shell can use this proof. All other shell
// bytes must remain identical (including auth, routing and inline scripts).
export const REVIEWED_UI_PATH="apps/ulc-linz/worker/ui.ts";
const uiSymbol=/^ULC_[A-Z0-9_]+_(HTML|CSS|SCRIPT)$/;
export function isReviewedUiComposition(before,after,safePath){
  if(typeof before!=="string"||typeof after!=="string"||before===after||
    before.length>1024*1024||after.length>1024*1024||typeof safePath!=="function")return false;
  function parse(source){
    const fixed=[],atoms=[],imports=new Map(),used=new Set();
    let region="imports",footer=false,regions=0;
    const add=(kind,key,line)=>atoms.push({kind,key,line,anchor:fixed.length});
    for(const line of source.split("\n")){
      const start=line.match(/^export const ULC_LINZ_APP_(HTML|CORE_CSS|SCRIPT) = `/);
      if(start){region=start[1]==="CORE_CSS"?"CSS":start[1];regions++;footer=false;}
      if(region==="imports"){
        const m=line.match(/^import \{ ([A-Z0-9_, ]+) \} from "\.\/([a-z0-9-]+-ui)";$/);
        if(m&&safePath("apps/ulc-linz/worker/"+m[2]+".ts")){
          const names=m[1].split(", ");
          if(names.every(n=>uiSymbol.test(n)&&!/(?:^|_)(?:AUTH|ADMIN|ROLES?|PERMISSIONS?|SECURITY|LOGIN|SESSION|ACCESS|SECRET|TOKEN|PASSWORD|IDENTITY|OWNER|PROTECTED|PRIVACY|RETENTION|ACL|RLS)(?:_|$)/.test(n))){
            for(const name of names){
              if(imports.has(name))return null;
              imports.set(name,m[2]);add("import",name,m[2]);
            }
            continue;
          }
        }
      }
      if(["HTML","CSS","SCRIPT"].includes(region)){
        const m=line.match(/^\$\{(ULC_[A-Z0-9_]+_(HTML|CSS|SCRIPT))\}$/);
        if(m&&m[2]===region&&imports.has(m[1])){
          if(used.has(m[1]))return null;
          used.add(m[1]);add("slot",m[1],line);continue;
        }
        // Only additive static dialog buttons in the existing overflow
        // footer; no handlers, URLs, visibility or permission attributes.
        // Reject literal backslashes and controls: template cooking must not
        // turn a source label into markup or other active content.
        if(region==="HTML"&&footer){
          const button=line.match(/^ +<button class="app-nav__link" type="button" id="(ulc-[a-z0-9-]+)" aria-haspopup="dialog" aria-controls="ulc-[a-z0-9-]+">[^<>&`$\\\x00-\x1f\x7f]{1,60}<\/button>$/);
          if(button){add("button",button[1],line);continue;}
        }
        if(region==="HTML"&&line.trim()==='<div class="app-nav__overflow-footer">')footer=true;
        else if(footer&&line.trim()==="</div>")footer=false;
        if(line==="`;"){region="fixed";footer=false;}
      }
      fixed.push(line);
    }
    if(regions!==3)return null;
    return {fixed,atoms,imports,used};
  }
  const a=parse(before),b=parse(after);
  if(!a||!b||JSON.stringify(a.fixed)!==JSON.stringify(b.fixed))return false;
  const key=x=>JSON.stringify([x.kind,x.key,x.line,x.anchor]);
  const aa=new Set(a.atoms.map(key)),bb=new Set(b.atoms.map(key));
  const removed=a.atoms.filter(x=>!bb.has(key(x))),added=b.atoms.filter(x=>!aa.has(key(x)));
  if(!removed.length&&!added.length||removed.length+added.length>80)return false;
  // No relocation, substitution or removal of existing menu buttons.
  if(removed.some(x=>x.kind==="button"||added.some(y=>x.kind===y.kind&&x.key===y.key)))return false;
  // Every changed import must have a matching changed template slot, and
  // vice versa. A new menu control must have a unique ID in the full shell.
  for(const delta of [removed,added]){
    for(const x of delta){
      if(x.kind==="button"){
        if(after.split('id="'+x.key+'"').length!==2||before.includes('id="'+x.key+'"'))return false;
      }else if(!delta.some(y=>y.key===x.key&&y.kind===(x.kind==="import"?"slot":"import")))return false;
    }
  }
  // Existing components must keep their relative order even at shared anchors.
  return JSON.stringify(a.atoms.filter(x=>bb.has(key(x))).map(key))===
    JSON.stringify(b.atoms.filter(x=>aa.has(key(x))).map(key));
}
export function verifiedUiComposition({proof,previous,head,main,changes,safePath}){
  return proof?.base===previous&&proof.head===head&&proof.main===main&&
    proof.verifiedTree===true&&proof.verifiedPRGates===true&&
    Array.isArray(changes)&&changes.some(x=>x.path===REVIEWED_UI_PATH&&x.status==="M")&&
    isReviewedUiComposition(proof.before,proof.after,safePath);
}
const safeApp=(changes,safePath,base,head,ap20=false,ui=false)=>valid(changes)&&changes.length<=60&&
  changes.every(x=>safePath(x.path)||(ap20&&isAp20ReviewablePath(x.path))||(ui&&x.path===REVIEWED_UI_PATH))&&
  changes.some(x=>x.path.startsWith("apps/ulc-linz/worker/")||(ap20&&isAp20DeployablePath(x.path)))&&
  ["FAST","STANDARD"].includes(classifyReleaseChanges(changes,{baseSha:base,headSha:head}).risk);
export function verifyReviewedOpsChain({baseline,mainSha,compare,segments,finalPr,finalChanges,
  verifiedFinalSourceTree,verifiedFinalPRGates,changes,safePath,isInertDocs=()=>false,confirmation,postV27=false,
  finalAp20Review=false,finalUiComposition,finalIndependentReview=false}={}){
  must(SHA.test(baseline?.sourceSha||"")&&SHA.test(mainSha||"")&&
    exactCriticalGo(confirmation,mainSha)&&typeof safePath==="function"&&
    typeof postV27==="boolean"&&typeof finalAp20Review==="boolean"&&
    (!finalAp20Review||postV27)&&(!postV27||verifiedFinalPRGates===true)&&
    compare?.status==="ahead"&&Number.isSafeInteger(compare.total_commits)&&
    compare.total_commits>=2&&compare.total_commits<=(postV27?REVIEWED_CHAIN_LIMIT:7)&&Array.isArray(compare.commits)&&
    compare.commits.length===compare.total_commits&&compare.commits.at(-1)?.sha===mainSha&&
    Array.isArray(segments)&&segments.length===compare.total_commits-1&&
    identity(finalPr,mainSha)&&verifiedFinalSourceTree===true,
    "ops maintenance requires bounded exact reviewed chain and explicit SHA-bound critical Production GO");
  let previous=baseline.sourceSha,ops=false,transition=false,hasApp=false,hasUi=false;
  const seen=new Set([previous]),cumulative=new Map(),ap20Paths=new Set();
  const accumulate=list=>{for(const x of list){
    const old=cumulative.get(x.path);
    must(!(old&&x.status==="A"),"unexpected repeated addition in reviewed ops chain");
    cumulative.set(x.path,old==="A"?"A":x.status);
  }};
  for(let i=0;i<segments.length;i++){
    const s=segments[i],sha=compare.commits[i]?.sha;
    const docs=isInertDocs(s?.changes)&&s?.verifiedDocumentationTree===true&&s?.verifiedDocumentationReview===true;
    const ap20=postV27&&s?.ap20Review&&s.verifiedSourceTree===true&&
      verifyAp20ReviewAdmission({...s.ap20Review,pr:s.pr,previousSha:previous,
        mergedSha:sha,changes:s.changes});
    must(SHA.test(sha||"")&&!seen.has(sha)&&s?.previousSha===previous&&identity(s.pr,sha)&&
      s.verifiedPRGates===true&&(s.verifiedReview===true||docs||ap20)&&s.verifiedMainCI===true&&s.verifiedSourceTree===true,
      "ops predecessor identity, exact tree, review or CI missing");
    const initial=isTransition(s),followup=isAp105(s),auth=isAp105Auth(s),
      maintenance=isCiMaintenance(s.changes)||isAp9(s)||initial||followup||auth||
      (postV27&&s.verifiedReview===true&&isReviewedSourceMaintenance(s.changes));
    must(!initial||(!transition&&i===1&&isAp9(segments[0])&&baseline.sourceSha===segments[0].previousSha),
      "AP10 policy introduction requires exact previously reviewed AP9 predecessor");
    must(!followup||(transition&&i===2&&segments[1].pr.merge_commit_sha===ap105Base),
      "AP10.5 requires the exact reviewed AP9/AP10 introduction chain");
    must(!auth||(transition&&i===3&&isAp105(segments[2])),
      "AP10.5 authenticated follow-up requires exact reviewed AP9/AP10/AP10.5 predecessor chain");
    const testOnly=valid(s.changes)&&(s.changes.every(x=>safePath(x.path)&&
      /^apps\/ulc-linz\/test\/[a-zA-Z0-9_./-]+\.test\.(?:ts|tsx)$/.test(x.path))||
      ap20&&s.changes.every(x=>isAp20ReviewablePath(x.path)&&!isAp20DeployablePath(x.path)));
    const ui=postV27&&s.verifiedReview===true&&!ap20&&verifiedUiComposition({proof:s.uiComposition,previous,head:s.pr.head.sha,main:sha,changes:s.changes,safePath});
    const app=safeApp(s.changes,safePath,previous,sha,Boolean(ap20),ui);
    hasUi||=ui&&app;
    if(ap20&&(app||testOnly))for(const x of s.changes)ap20Paths.add(x.path);
    must(maintenance||docs||testOnly||app,"unlisted or protected ops predecessor");
    hasApp||=app;transition||=initial;ops||=maintenance;accumulate(s.changes);seen.add(sha);previous=sha;
  }
  const finalUi=postV27&&finalIndependentReview===true&&!finalAp20Review&&verifiedUiComposition({proof:finalUiComposition,previous,head:finalPr.head.sha,main:mainSha,changes:finalChanges,safePath});
  const finalApp=safeApp(finalChanges,safePath,previous,mainSha,finalAp20Review,finalUi);
  hasUi||=finalUi&&finalApp;
  if(finalAp20Review&&finalApp)for(const x of finalChanges)ap20Paths.add(x.path);
  const finalMaintenance=postV27&&isReviewedSourceMaintenance(finalChanges);
  must((ops||finalMaintenance||hasUi)&&!seen.has(mainSha)&&
    (finalApp||(finalMaintenance&&hasApp))&&
    (!postV27||changes?.some(x=>(x.path.startsWith("apps/ulc-linz/worker/")&&safePath(x.path))||
      (ap20Paths.has(x.path)&&isAp20DeployablePath(x.path))||(hasUi&&x.path===REVIEWED_UI_PATH))),
    "ops-only or protected cumulative update cannot trigger a Worker release");
  accumulate(finalChanges);
  must(valid(changes)&&changes.length===cumulative.size&&changes.every(x=>cumulative.get(x.path)===x.status),
    "ops cumulative path/status inventory differs from reviewed segments");
  return Object.freeze({sourceMode:OPS_MODE,...(!ops&&!finalMaintenance&&hasUi?{reviewedUiOnlyChain:true}:{})});
}

// Validates evidence fields only; independently verify the actual isolated CI
// run and artifact bytes first. No rehearsal, DDL, or authorization here.
export function assertBoundMigrationEvidence({expected,proof,verifiedRun,artifactSha256}={}){
  must(expected&&proof&&verifiedRun&&SHA.test(expected.previousSource||"")&&
    SHA.test(expected.candidateSource||"")&&expected.previousSource!==expected.candidateSource&&
    HEX.test(expected.migrationSha256||"")&&HEX.test(expected.oldSchemaSha256||"")&&
    HEX.test(expected.targetSchemaSha256||"")&&expected.oldSchemaSha256!==expected.targetSchemaSha256&&
    Number.isSafeInteger(expected.fromVersion)&&expected.fromVersion>0&&expected.toVersion===expected.fromVersion+1&&
    HEX.test(artifactSha256||"")&&verifiedRun.artifactSha256===artifactSha256&&
    ["previousSource","candidateSource","migrationSha256","oldSchemaSha256","targetSchemaSha256","fromVersion","toVersion"].every(k=>proof[k]===expected[k])&&
    Number.isSafeInteger(verifiedRun.id)&&verifiedRun.id>0&&proof.runId===verifiedRun.id&&
    verifiedRun.headSha===expected.candidateSource&&verifiedRun.conclusion==="success"&&
    verifiedRun.attempt===1&&verifiedRun.isolated===true&&verifiedRun.artifactVerified===true&&
    proof.oldWorkerProtectedRoutes===true&&proof.newWorkerProtectedRoutes===true&&proof.rollbackCompatible===true,
    "migration evidence missing, stale, wrong source/schema/SQL, unverified artifact or incompatible rollback");
  return assertMigrationFirstCompatibility(proof);
}
