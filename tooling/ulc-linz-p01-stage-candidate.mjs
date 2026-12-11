/**
 * P01: assemble the reviewed browser-only performance instrumentation ON TOP
 * of the already deployed T52/T54 Stage candidate, not on the stale main UI.
 *
 * Strict source-only helper. No Cloudflare, Neon, GitHub API calls, SQL,
 * deployment, environment mutation or credentials. Fail closed on any drift.
 */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT54VocabularyCandidate} from "./ulc-linz-t54-option-overlay.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";
import {T46_BROWSER_SCRIPT} from "./ulc-linz-t46-alphabetic-dropdowns.mjs";

export const P01_BASE_MAIN="04d7feb85f733d4ce1c486d145d11afe0ba7d9db";
export const P01_REVIEWED_SHA="b3a6479c812f1a435be76800439399b2f2821a9c";
export const P01_FEATURE="ulc-p01-local-performance-metrics";
export const P01_REVISION="ulc-p01-t54-stage-baseline-20261210";
export const P01_STAGE_MARKER="ULC_LINZ_P01_STAGE_CANDIDATE:"+P01_REVISION;
const UI="apps/ulc-linz/worker/ui.ts";
const METRICS="apps/ulc-linz/worker/performance-metrics.ts";
const TEST="apps/ulc-linz/test/p01-performance-measurement.test.ts";
const SETTINGS='const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";';
const START="export const ULC_LINZ_APP_SCRIPT = "+String.fromCharCode(96)+SETTINGS;
const T52_MARKER="/* ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208 */";
const T46_MARKER="T46_ALPHABETISCHE_DROPDOWNS_V1";
const stop=reason=>{throw Error("ULC P01 STAGE SOURCE STOP: "+reason);};
const must=(okay,reason)=>{if(!okay)stop(reason);};
function uniqueReplace(source,from,to,description){
  must(typeof from==="string"&&from.length>0&&
    source.split(from).length===2,"source drift: "+description);
  return source.replace(from,to);
}

/** Extract ONLY the changed UI hunks from reviewed P01 vs pinned pre-P01 main.
 * New lines cannot silently overwrite the T46/T52/T54 extensions.
 */
export function readP01UiPatch(){
  // Never diff pinned P01 against mutable HEAD: that would silently mix
  // newer canonical UI with the signed historical reconstruction.
  const result=spawnSync("git",[
    "diff","--no-ext-diff","--unified=3",P01_BASE_MAIN,P01_REVIEWED_SHA,"--",UI,
  ],{encoding:"utf8",maxBuffer:2_000_000});
  must(!result.error&&result.status===0&&
    result.stdout.startsWith("diff --git a/"+UI+" b/"+UI+"\n"),
    "P01 UI diff unavailable or altered");
  return result.stdout;
}
export function replayExactUiHunks(source,patch){
  must(typeof source==="string"&&typeof patch==="string"&&
    patch.startsWith("diff --git a/"+UI+" b/"+UI+"\n"),
    "untrusted P01 UI patch");
  const lines=patch.split("\n");
  const groups=[];
  let old=null,newer=null;
  for(const line of lines){
    if(line.startsWith("@@ ")){
      if(old!==null)groups.push([old.join("\n"),newer.join("\n")]);
      old=[];newer=[];
    }else if(old!==null){
      if(line.startsWith(" ")){old.push(line.slice(1));newer.push(line.slice(1));}
      else if(line.startsWith("-"))old.push(line.slice(1));
      else if(line.startsWith("+"))newer.push(line.slice(1));
      else if(line===""||line.startsWith("\\ No newline at end of file")){
        // Trailer, not part of a hunk.
      }else stop("unexpected patch line");
    }
  }
  if(old!==null)groups.push([old.join("\n"),newer.join("\n")]);
  must(groups.length>=10&&groups.length<=25,"unexpected P01 patch hunk count");
  let updated=source;
  for(const [index,[before,after]] of groups.entries()){
    updated=uniqueReplace(updated,before,after,"P01 UI hunk "+(index+1));
  }
  return updated;
}

/** Preserve T46 alphabetical dropdowns and T52 marker verbatim while applying
 * every P01 UI change. Any unrelated T54 UI change remains intact.
 */
export function graftP01Ui(t54Ui,patch){
  must(t54Ui.includes(T52_MARKER)&&t54Ui.includes(T46_MARKER),
    "T52/T46 live Stage baseline missing");
  const prelude="\n"+T52_MARKER+"\n"+T46_BROWSER_SCRIPT+"\n";
  const normalized=uniqueReplace(t54Ui,START+prelude,START,
    "signed T46/T52 prelude");
  let result=replayExactUiHunks(normalized,patch);
  result=uniqueReplace(result,SETTINGS,SETTINGS+prelude,
    "restore alphabetical sorting and T52 marker after P01 bootstrap");
  must(result.includes("ULC_PERFORMANCE_SCRIPT")&&
    result.includes(T52_MARKER)&&result.includes(T46_MARKER),
    "P01 or preserved T46/T52 code missing");
  return result;
}

export async function assembleP01StageCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  let base,retain=false;
  try{
    base=await assembleT54VocabularyCandidate({keepBuild:true});
    must(base.featureId==="ulc-t54-option-lifecycle-and-units"&&
      base.requiresTrainingPlanSchemaVersion===3&&
      base.databaseMigrations===0&&base.providerWrites===0&&
      base.deployApproved===false&&
      base.requiresSeparateStagePermissionGo===true&&
      base.requiresSeparateProductionPermissionGo===true,
      "expected approved T54 Stage source missing");
    const patch=readP01UiPatch();
    const gitSource=spawnSync("git",["show",P01_BASE_MAIN+":"+UI],
      {encoding:"utf8",maxBuffer:2_000_000});
    must(!gitSource.error&&gitSource.status===0,"pinned base UI unavailable");
    // K03b: isolate the historical signed P01→P05 build from mutable
    // canonical ui.ts. The old UI must be read from its reviewed commit,
    // just like the historical metrics and P01 test. Never copy a newer
    // checkout UI into the signed historical Stage candidate.
    const reviewedUi=spawnSync("git",["show",P01_REVIEWED_SHA+":"+UI],
      {encoding:"utf8",maxBuffer:2_000_000});
    must(!reviewedUi.error&&reviewedUi.status===0&&
      typeof reviewedUi.stdout==="string"&&reviewedUi.stdout.length>0,
      "pinned reviewed P01 UI unavailable");
    // A corrupted/replaced pinned commit must not become a new 'baseline'.
    // The pinned P01 feature diff must reconstruct the reviewed UI exactly.
    assert.equal(replayExactUiHunks(gitSource.stdout,patch),reviewedUi.stdout,
      "P01 diff does not reproduce immutable reviewed feature source");
    // K03b: the canonical metrics and test source may evolve; this signed
    // historical P01→P05 builder must continue to use exactly the immutable,
    // reviewed P01 content, never the latest checkout or an unreviewed patch.
    const reviewedMetrics=spawnSync("git",["show",P01_REVIEWED_SHA+":"+METRICS],
      {encoding:null,maxBuffer:2_000_000});
    must(!reviewedMetrics.error&&reviewedMetrics.status===0&&
      Buffer.isBuffer(reviewedMetrics.stdout),
      "pinned reviewed P01 metrics unavailable");
    const metricsSource=reviewedMetrics.stdout;
    const reviewedTest=spawnSync("git",["show",P01_REVIEWED_SHA+":"+TEST],
      {encoding:null,maxBuffer:2_000_000});
    must(!reviewedTest.error&&reviewedTest.status===0&&
      Buffer.isBuffer(reviewedTest.stdout),
      "pinned reviewed P01 test unavailable");
    must(metricsSource.includes("ulcPerformanceReport")&&
      metricsSource.includes("SAMPLE_LIMIT = 96")&&
      !metricsSource.includes("localStorage.setItem")&&
      !metricsSource.includes("navigator.sendBeacon"),
      "P01 privacy-safe in-memory metric implementation drifted");

    const digest=createHash("sha256").update("ulc-p01-t54-stage-only-v1\0")
      .update(base.candidateDigest).update("\0");
    for(const root of [base.stageRoot,base.productionRoot]){
      const target=join(root,UI);
      const old=await readFile(target,"utf8");
      const next=graftP01Ui(old,patch);
      const marker="/* "+P01_STAGE_MARKER+" */";
      must(!next.includes(marker),"P01 marker duplicated");
      await writeFile(target,uniqueReplace(next,SETTINGS,SETTINGS+"\n"+marker,
        "P01 Stage-only runtime marker"),"utf8");
      await writeFile(join(root,METRICS),metricsSource);
      await writeFile(join(root,TEST),reviewedTest.stdout);
      // The signed T29 exercise-catalog HTTP contract added a consistent
      // item+vocabulary read. The older canonical worker.test mock omits
      // the required member, causing a TypeScript error in the disposable
      // T54 reconstruction. Adapt ONLY that isolated test double: no app,
      // runtime, permissions, production or persisted source is changed.
      const legacyWorkerTest=join(root,"apps/ulc-linz/test/worker.test.ts");
      const workerTest=await readFile(legacyWorkerTest,"utf8");
      const oldMock=[
        "      async read() {",
        "        return null;",
        "      },",
        "      async create(",
      ].join("\n");
      const newMock=[
        "      async read() {",
        "        return null;",
        "      },",
        "      async readWithVocabulary() {",
        "        return { item: null };",
        "      },",
        "      async create(",
      ].join("\n");
      await writeFile(legacyWorkerTest,
        uniqueReplace(workerTest,oldMock,newMock,
          "T29 readWithVocabulary isolated worker test mock"),"utf8");
      const compiled=await readFile(target);
      must(compiled.includes(Buffer.from(marker)),
        "P01 candidate marker missing after copy");
      digest.update(root===base.stageRoot?"stage\0":"production\0")
        .update(compiled).update("\0").update(metricsSource).update("\0");
    }
    const candidateDigest=digest.digest("hex");
    must(/^[a-f0-9]{64}$/.test(candidateDigest)&&
      candidateDigest!==base.candidateDigest,"candidate fingerprint did not advance");
    retain=keepBuild;
    return {
      ...base,featureId:P01_FEATURE,candidateRevision:P01_REVISION,
      candidateDigest,requires70TableSchema:true,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
      requiresSeparateStageWorkerGo:true,
    };
  }finally{if(base&&!retain)await cleanupT52IndividualSets(base);}
}
export async function cleanupP01StageCandidate(candidate){
  if(candidate)await cleanupT52IndividualSets(candidate);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const p=await assembleP01StageCandidate();
  process.stdout.write(JSON.stringify({
    feature:p.featureId,revision:p.candidateRevision,digest:p.candidateDigest,
    databaseMigrations:p.databaseMigrations,providerWrites:p.providerWrites,
    deployApproved:p.deployApproved,
  })+"\n");
}