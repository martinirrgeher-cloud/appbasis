import {createHash} from "node:crypto";

const sha=/^[a-f0-9]{40}$/;
const hex=/^[a-f0-9]{64}$/;
function utc(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value))throw Error("RESTORE PROOF STOP: invalid UTC time");
  const parsed=new Date(value);
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString()!==(value.length===20?value.slice(0,-1)+".000Z":value))
    throw Error("RESTORE PROOF STOP: invalid UTC time");
  return parsed.toISOString();
}
function digest(value){return createHash("sha256").update(value).digest("hex");}
function must(value){if(!value)throw Error("RESTORE PROOF STOP: invalid or incomplete metadata");}

// Called ONLY after the isolated PostgreSQL process and all SQL checks exit 0.
// A record is not a trusted attestation without the protected Actions run/job
// and exact reviewed workflow provenance. No credentials, names, data or raw key.
export function createK2RestoreProof({manifest,object,runnerSha,runId,runAttempt,
  restoreOutput,elapsedSeconds,completedAt,contractSql}={}){
  const count=/^ULC K2 restored public tables: ([1-9][0-9]{0,5})$/.exec(restoreOutput||"");
  must(count&&Number.isSafeInteger(elapsedSeconds)&&elapsedSeconds>=0&&
    sha.test(runnerSha||"")&&Number.isSafeInteger(runId)&&runId>0&&runAttempt===1);
  must(manifest?.schemaVersion===1&&manifest.appId==="ulc-linz"&&manifest.backupKind==="daily"&&
    manifest.dumpFile==="database.pgdump"&&sha.test(manifest.sourceGitSha||"")&&
    manifest.sourceGitSha===object?.Metadata?.sourcecommit&&object.Metadata.appbasisapp==="ulc-linz"&&
    hex.test(object.Metadata.sha256||"")&&
    typeof manifest.objectKey==="string"&&/^appbasis\/ulc-linz\/pilot\/db\/neondb\/daily\/[0-9]{4}-[0-9]{2}-[0-9]{2}(?:-release-[a-f0-9]{40}-[1-9][0-9]{5,14})?\.tar\.aesgcm$/.test(manifest.objectKey));
  must(Array.isArray(contractSql)&&contractSql.length===3&&contractSql.every(s=>typeof s==="string"&&s.length>0));
  const created=utc(manifest.createdAt),completed=utc(completedAt);
  must(created.slice(0,10)===manifest.objectKey.split("/").at(-1).slice(0,10)&&Date.parse(created)<=Date.parse(completed));
  return Object.freeze({
    version:1,checkId:"restore:k2-authenticated-isolated-pg18",status:"PASS",
    runnerSha,runId,runAttempt,backupSourceSha:manifest.sourceGitSha,
    ciphertextSha256:object.Metadata.sha256,backupKeySha256:digest(manifest.objectKey),
    backupCreatedAt:created,completedAt:completed,elapsedSeconds,
    restoredPublicTableCount:Number(count[1]),restoreContractSha256:digest(JSON.stringify(contractSql)),
    scope:"supported-owner-schema-and-write-fence-integrity-isolated-pg18",
    networkIsolated:true,productionWrites:0,restorePromotionAuthorized:false,
    exactCurrentSchemaParityProven:false,sourceRowParityProven:false,
    originalAclParityProven:false,mediaRecoveryProven:false,legalDeletionReconciliationProven:false,
  });
}
