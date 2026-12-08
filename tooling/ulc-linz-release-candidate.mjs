/**
 * #836 – stable release candidate adapter.
 *
 * The GitHub workflow and protected release programs never get new names.
 * Each reviewed feature PR may update THIS adapter to compose a new signed
 * Worker build, and must bump CANDIDATE_REVISION. It may not deploy directly.
 *
 * The first revision intentionally equals the already-live T49 release.
 * This prevents a useless re-deploy immediately after enabling the workflow.
 */
import {createHash} from "node:crypto";
import {readFile,writeFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT51CompactExercises,cleanupT51CompactExercises,
} from "./ulc-linz-t51-compact-exercises.mjs";

export const CANDIDATE_REVISION="ulc-t51-compact-plan-block-parameters-20261208";
export const CANDIDATE_FEATURE="ulc-t51-compact-plan-block-parameters";
export const CANDIDATE_RUNTIME_MARKER="ULC_LINZ_CANDIDATE_REVISION:"+CANDIDATE_REVISION;
export const CANDIDATE_WORKER_FILES=Object.freeze([
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/exercise-catalog-ui.ts",
  "apps/ulc-linz/worker/exercise-catalog-single-sheet.ts",
  "apps/ulc-linz/worker/exercise-catalog-options-ui.ts",
  "apps/ulc-linz/worker/training-blocks-ui.ts",
  "apps/ulc-linz/worker/training-plans-ui.ts",
]);
function ensure(ok,why){if(!ok)throw Error("ULC RELEASE CANDIDATE STOP: "+why);}
export const CANDIDATE_SOURCE_ROOTS=Object.freeze([
  "apps/ulc-linz","packages",
]);
const EXCLUDED_DIRS=new Set(["node_modules","test","tests","__tests__",
  ".git","dist","build","coverage",".turbo"]);
const INCLUDED_SOURCE=/\.(?:[cm]?[jt]sx?|css|json|sql)$/i;
async function collectSourceFiles(root,rel){
  let entries;
  try {entries=await readdir(join(root,rel),{withFileTypes:true});}
  catch(error){
    if(error?.code==="ENOENT")return [];
    throw error;
  }
  const paths=[];
  for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name,"en"))){
    if(EXCLUDED_DIRS.has(entry.name))continue;
    const sub=rel+"/"+entry.name;
    ensure(!entry.isSymbolicLink(),"source candidate contains symlink "+sub);
    if(entry.isDirectory())paths.push(...await collectSourceFiles(root,sub));
    else if(entry.isFile()&&INCLUDED_SOURCE.test(entry.name)&&
      !entry.name.startsWith("wrangler."))paths.push(sub);
  }
  return paths;
}
export async function canonicalUlcSourceDigest(root,marker){
  const files=(await Promise.all(CANDIDATE_SOURCE_ROOTS.map(rel=>
    collectSourceFiles(root,rel)))).flat().sort();
  ensure(files.length>=50,"incomplete signed Worker source tree");
  const hash=createHash("sha256");
  for(const path of files){
    const bytes=await readFile(join(root,path));
    // The marker is visible in /app.js but must not manufacture a source
    // change: review diffs, not just revision numbers, trigger releases.
    const normalized=path==="apps/ulc-linz/worker/ui.ts"
      ?Buffer.from(bytes.toString("utf8").replace("\n/* "+marker+" */",""),"utf8")
      :bytes;
    hash.update(path).update("\x00").update(normalized).update("\x00");
  }
  return hash.digest("hex");
}
export async function assembleUlcReleaseCandidate({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","invalid source-only parameter");
  let source,retained=false;
  try{
    source=await assembleT51CompactExercises({keepBuild:true});
    ensure(source.featureId===CANDIDATE_FEATURE&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.requires70TableSchema===true&&source.deployApproved===false,
      "unauthorized unsigned/migration candidate source");
    // The exact reviewed revision must be visible in LIVE /app.js, not
    // inferred only from a Git SHA or the presence of older feature markers.
    // Append this benign JS comment inside the existing signed client
    // script, preserving all T45/T46/T47/T48 modules and selection state.
    const marker="/* "+CANDIDATE_RUNTIME_MARKER+" */";
    const anchor="export const ULC_LINZ_APP_SCRIPT = "+
      String.fromCharCode(96)+'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";';
    for(const root of [source.stageRoot,source.productionRoot]){
      const file=join(root,"apps/ulc-linz/worker/ui.ts");
      const original=await readFile(file,"utf8");
      ensure(original.split(anchor).length===2&&!original.includes(marker),
        "signed main UI revision insertion anchor changed");
      const next=original.replace(anchor,anchor+"\n"+marker);
      await writeFile(file,next,{mode:0o644});
      ensure((await readFile(file,"utf8")).includes(marker),
        "signed UI candidate marker write failed");
    }
    const sha=new Map();
    for(const root of [source.stageRoot,source.productionRoot]){
      sha.set(root,await canonicalUlcSourceDigest(root,CANDIDATE_RUNTIME_MARKER));
    }
    const stageDigest=sha.get(source.stageRoot);
    const prodDigest=sha.get(source.productionRoot);
    // Historical Stage/Prod worktrees intentionally retain different
    // environment-related files. Every common signed application module is
    // still required to match exactly. The provenance fingerprint covers
    // BOTH environment source trees to detect changes outside the catalog.
    for(const path of CANDIDATE_WORKER_FILES){
      const stage=await readFile(join(source.stageRoot,path));
      const prod=await readFile(join(source.productionRoot,path));
      ensure(stage.equals(prod),"common signed Worker module drift: "+path);
    }
    const combined=createHash("sha256")
      .update("ulc-signed-release-source-pair-v1\x00")
      .update(stageDigest).update("\x00")
      .update(prodDigest).digest("hex");
    const proof=Object.freeze({
      candidateRevision:CANDIDATE_REVISION,
      candidateRuntimeMarker:CANDIDATE_RUNTIME_MARKER,
      candidateFeature:CANDIDATE_FEATURE,
      candidateStageDigest:stageDigest,
      candidateProductionDigest:prodDigest,
      candidateDigest:combined,
      changedDatabaseTables:0,databaseMigrations:0,providerWrites:0,
      requires70TableSchema:true,deployApproved:false,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally{
    if(source&&!retained)await cleanupT51CompactExercises(source);
  }
}
export async function cleanupUlcReleaseCandidate(source){
  await cleanupT51CompactExercises(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleUlcReleaseCandidate())+"\n");
}
