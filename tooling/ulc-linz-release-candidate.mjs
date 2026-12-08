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
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT48FilteredCatalogExport,cleanupT48FilteredCatalogExport,
} from "./ulc-linz-t48-filtered-export.mjs";

export const CANDIDATE_REVISION="ulc-t48-filtered-export-20261208";
export const CANDIDATE_FEATURE="ulc-t48-filtered-catalog-export";
export const CANDIDATE_RUNTIME_MARKER="ULC_LINZ_CANDIDATE_REVISION:"+CANDIDATE_REVISION;
export const CANDIDATE_WORKER_FILES=Object.freeze([
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/exercise-catalog-ui.ts",
  "apps/ulc-linz/worker/exercise-catalog-single-sheet.ts",
  "apps/ulc-linz/worker/exercise-catalog-options-ui.ts",
]);
function ensure(ok,why){if(!ok)throw Error("ULC RELEASE CANDIDATE STOP: "+why);}
export async function assembleUlcReleaseCandidate({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","invalid source-only parameter");
  let source,retained=false;
  try{
    source=await assembleT48FilteredCatalogExport({keepBuild:true});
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
      const hash=createHash("sha256");
      for(const path of CANDIDATE_WORKER_FILES){
        const bytes=await readFile(join(root,path));
        // A revision-only bump must NOT look like a real feature change.
        // The visible runtime marker is excluded from the canonical digest.
        const canonical=path==="apps/ulc-linz/worker/ui.ts"
          ?Buffer.from(bytes.toString("utf8").replace("\n"+marker,""),"utf8")
          :bytes;
        hash.update(path).update("\x00").update(canonical).update("\x00");
      }
      sha.set(root,hash.digest("hex"));
    }
    const stageDigest=sha.get(source.stageRoot);
    const prodDigest=sha.get(source.productionRoot);
    ensure(stageDigest===prodDigest,"Stage/Production signed source mismatch");
    const proof=Object.freeze({
      candidateRevision:CANDIDATE_REVISION,
      candidateRuntimeMarker:CANDIDATE_RUNTIME_MARKER,
      candidateFeature:CANDIDATE_FEATURE,
      candidateDigest:stageDigest,
      changedDatabaseTables:0,databaseMigrations:0,providerWrites:0,
      requires70TableSchema:true,deployApproved:false,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally{
    if(source&&!retained)await cleanupT48FilteredCatalogExport(source);
  }
}
export async function cleanupUlcReleaseCandidate(source){
  await cleanupT48FilteredCatalogExport(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleUlcReleaseCandidate())+"\n");
}
