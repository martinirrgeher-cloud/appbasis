/**
 * K03b: reproducible SOURCE-ONLY manifest of the signed P05 candidate.
 * No deploy, network, SQL, provider access, secrets, or modification of main.
 * A candidate hash is a source fingerprint, not proof of deployed Worker bytes.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {assembleP05StageCandidate,cleanupP05StageCandidate,P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const SCOPES=Object.freeze([
  "apps/ulc-linz/worker",
  "apps/ulc-linz/appbasis.database.json",
  "modules/training-plans/appbasis.module.json",
]);
const DIGEST=/^[a-f0-9]{64}$/;
const FEATURE="ulc-p05-stage-youth-lazy-endpoint-timing";
const REQUIRED_STAGE_DIFFERENCES=Object.freeze([
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/u12-ui.ts",
  "apps/ulc-linz/worker/performance-metrics.ts",
]);

export function classifyK03b({main,stage,production}){
  if(main===stage&&stage===production)return "shared-unchanged";
  if(stage===production)return "shared-candidate-drift";
  if(main===production)return "stage-only";
  if(main===stage)return "production-only";
  return "mixed-drift";
}

/** No file contents, identifiers, connection strings or credential values emitted. */
async function fileHashes(root){
  const map=new Map();
  async function visit(path){
    const full=join(root,path);
    let entries;
    try{entries=await readdir(full,{withFileTypes:true});}
    catch(e){if(e.code==="ENOTDIR"){
      const bytes=await readFile(full);
      assert.ok(bytes.length<4_000_000,"K03b refuses unexpectedly large source: "+path);
      map.set(path,createHash("sha256").update(bytes).digest("hex"));
      return;
    }throw e;}
    for(const entry of entries){
      if(entry.isSymbolicLink())throw Error("K03b refuses source symlink: "+path+"/"+entry.name);
      if(!entry.isDirectory()&&!entry.isFile())throw Error("K03b refuses non-file source");
      await visit(path+"/"+entry.name);
    }
  }
  for(const scope of SCOPES)await visit(scope);
  return map;
}

export function sourceManifest(main,stage,production){
  const paths=[...new Set([...main.keys(),...stage.keys(),...production.keys()])].sort();
  const files=paths.map(path=>{
    const hashes={main:main.get(path)??null,stage:stage.get(path)??null,
      production:production.get(path)??null};
    return {path,...hashes,classification:classifyK03b(hashes)};
  });
  const summary=Object.fromEntries(
    ["shared-unchanged","shared-candidate-drift","stage-only","production-only","mixed-drift"]
      .map(k=>[k,files.filter(f=>f.classification===k).length]));
  return Object.freeze({files,summary,needsCanonicalMigration:
    files.some(f=>f.classification!=="shared-unchanged")});
}

export async function inspectK03bSource(){
  let candidate;
  try{
    candidate=await assembleP05StageCandidate({keepBuild:true});
    assert.equal(candidate.featureId,FEATURE);
    assert.equal(candidate.candidateRevision,P05_REVISION);
    assert.match(candidate.candidateDigest,DIGEST);
    assert.equal(candidate.providerWrites,0);
    assert.equal(candidate.databaseMigrations,0);
    assert.equal(candidate.deployApproved,false);
    assert.notEqual(candidate.stageRoot,candidate.productionRoot);
    const [main,stage,production]=await Promise.all([
      fileHashes(ROOT),fileHashes(candidate.stageRoot),fileHashes(candidate.productionRoot),
    ]);
    const data=sourceManifest(main,stage,production);
    for(const path of REQUIRED_STAGE_DIFFERENCES){
      const row=data.files.find(file=>file.path===path);
      assert.ok(row&&row.stage&&row.production&&row.stage!==row.production,
        "K03b signed P03/P04/P05 Stage source delta missing: "+path);
    }
    assert.ok(data.needsCanonicalMigration,
      "K03b unexpected canonical parity: inspect baseline and signed Stage evidence");
    return Object.freeze({
      version:1,
      purpose:"K03b source-only parity inventory, not release or deployed-byte attestation",
      candidateRevision:candidate.candidateRevision,
      candidateDigest:candidate.candidateDigest,
      scopes:SCOPES,
      ...data,
      liveStageBytesVerified:false,
      releaseApproved:false,
    });
  }finally{
    if(candidate)await cleanupP05StageCandidate(candidate);
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=await inspectK03bSource();
  console.log(JSON.stringify(result,null,2));
}
