/**
 * T38-PROD: a deliberately narrow cosmetic production candidate.
 * Reconstruct the exact signed T23 PRODUCTION Worker on its existing 69-table
 * database contract. NEVER reuse/deploy the T29/T38 full-feature Prod test
 * candidate; that expects the unpromoted 70-table options schema.
 *
 * No credentials, SQL, provider API, action or traffic changes here.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,writeFile,rm,realpath} from "node:fs/promises";
import {join,resolve,sep} from "node:path";
import {tmpdir} from "node:os";
import {assembleUlcT23Source} from "./ulc-linz-t23-production-release.mjs";

const TARGET="appbasis-ulc-linz-production";
const FILE="apps/ulc-linz/worker/environment-indicator-ui.ts";
const TEST="apps/ulc-linz/test/environment-indicator-ui.test.ts";
const BEFORE_FILE="e475a15c40b5072a1db7eda6667d28ac2818b144";
const BEFORE_TEST="f213fca639a277471d93752944e5e8ce329c949f";
const sha=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
function must(ok,msg){if(!ok)throw Error("ULC T38 narrow Prod banner STOP: "+msg);}
function replaceOnce(s,from,to){
  must(s.split(from).length===2,"source patch anchor missing or ambiguous");
  return s.replace(from,to);
}
function changeBanner(s){
  const before=[
    '  if (host === "appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {',
    '    banner.dataset.mode = "production";',
    '    label.textContent = "PRODUKTIV";',
    '    message.textContent = "ULC Linz Echtbetrieb";',
    '    link.hidden = true;',
    '  } else if (host === "appbasis-ulc-linz.martin-irrgeher.workers.dev") {',
  ].join("\n");
  const after=[
    '  if (host === "appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {',
    '    banner.hidden = true;',
    '    link.hidden = true;',
    '    return;',
    '  } else if (host === "appbasis-ulc-linz.martin-irrgeher.workers.dev") {',
  ].join("\n");
  return replaceOnce(s,before,after);
}
function changeTest(s){
  s=replaceOnce(s,
    ' it("shows a clear production marker only for the exact canonical host",()=>{',
    ' it("shows NO banner on the exact production host",()=>{');
  s=replaceOnce(s,
    '  expect(x.banner.hidden).toBe(false);\n  expect(x.banner.dataset.mode).toBe("production");\n  expect(x.label.textContent).toBe("PRODUKTIV");',
    '  expect(x.banner.hidden).toBe(true);\n  expect(x.banner.dataset.mode).toBeUndefined();\n  expect(x.label.textContent).toBe("");');
  return s;
}
export async function assembleUlcT38ProdBannerOnly({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  const root=await realpath(await mkdtemp(join(tmpdir(),"ulc-t38-prod-banner-only-")));
  let keep=false;
  try{
    const p=await assembleUlcT23Source(root);
    must(p.targetWorker===TARGET&&p.databaseMigrations===0&&
      p.stageOnlySafetyPatchesApplied===0&&p.filesCopied===46&&
      p.reviewedUiOverlays===3&&p.reviewedUiReplacements===14&&
      p.preservedUnreviewedRuntimeFiles===0,
      "exact existing T23 Production Worker source not confirmed");
    for(const [path,before,fn] of [
      [FILE,BEFORE_FILE,changeBanner],
      [TEST,BEFORE_TEST,changeTest],
    ]){
      const target=join(root,path);
      const old=await readFile(target);
      must(sha(old)===before,"historical T23 blob drift: "+path);
      const changed=fn(old.toString("utf8"));
      must(changed!==old.toString("utf8"),"no-op patch not permitted");
      await writeFile(target,changed,{mode:0o644});
      assert.equal((await readFile(target,"utf8")),changed);
    }
    const indicator=await readFile(join(root,FILE),"utf8");
    must(!indicator.includes('label.textContent = "PRODUKTIV"')&&
      indicator.includes('label.textContent = "TESTVERSION"')&&
      indicator.includes('label.textContent = "NICHT PRODUKTIV"'),
      "incorrect production-only marker result");
    const result=Object.freeze({
      featureId:"ulc-t38-prod-cosmetic-banner-only",
      targetWorker:TARGET,
      sourceBase:"T23 live signed 69-table Worker",
      approvedSourceChanges:1,
      testsPatchedOnlyInsideTempRoot:1,
      appSourceUntouched:true,
      t29T38FullFeatureAdded:false,
      requires70TableSchema:false,
      stageOnlyPatchesApplied:0,
      databaseMigrations:0,
      providerWrites:0,
      deploymentApproved:false,
      requiresSeparateProductionGo:true,
    });
    keep=keepBuild;
    return keep?{...result,root}:result;
  }finally{if(!keep)await cleanupUlcT38ProdBannerOnly({root});}
}
export async function cleanupUlcT38ProdBannerOnly({root}){
  const prefix=join(await realpath(tmpdir()),"ulc-t38-prod-banner-only-");
  must(typeof root==="string"&&root.startsWith(prefix)&&
    root.length>prefix.length&&resolve(root)===root,
    "cleanup target must be exactly owned T38 prod candidate");
  await rm(root,{recursive:true,force:true});
}
