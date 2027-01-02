/** N4.4 separate legacy observation identity. No original Worker artifact
 * provenance, no generic receipt, no implied trust or release authority.
 */
import {createHash} from "node:crypto";
import {compareSchemaDumpContracts} from "./ulc-linz-schema-dump-contract.mjs";
const stop=(ok,why)=>{if(!ok)throw Error("ULC legacy transition STOP: "+why);};
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[0-9a-f]+$/.test(x);
const id=x=>Number.isSafeInteger(x)&&x>0;
const keys=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")===[...fields].sort().join(",");
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
export const LEGACY_TRANSITION_KIND="ulc-legacy-release-anchor-v1";
export const LEGACY_TRANSITION_PREDICATE="https://github.com/martinirrgeher-cloud/appbasis/attestations/"+LEGACY_TRANSITION_KIND;
export const transitionHash=x=>createHash("sha256").update(x).digest("hex");
// Stable subject: no volatile timestamps, no raw roles, password, DDL, or
// fabricated old artifact/receipt SHA. The future signed predicate binds time/run.
export function canonicalLegacyTransitionSubject(x){
  stop(keys(x,["kind","legacy","targetSha256","runtimeConfigSha256","databaseTargetSha256","schema","effectiveAclFormat","effectiveAclSha256"])&&
    x.kind===LEGACY_TRANSITION_KIND&&keys(x.legacy,["deploymentId","statusId","runId","workflowId","jobId","sourceSha","activeWorkerVersion","legacyPayloadSha256","legacyBundleDigest"])&&
    [x.legacy.deploymentId,x.legacy.statusId,x.legacy.runId,x.legacy.workflowId,x.legacy.jobId].every(id)&&
    hex(x.legacy.sourceSha,40)&&uuid(x.legacy.activeWorkerVersion)&&
    [x.legacy.legacyPayloadSha256,x.legacy.legacyBundleDigest,x.targetSha256,x.runtimeConfigSha256,x.databaseTargetSha256,x.effectiveAclSha256].every(v=>hex(v,64))&&
    x.effectiveAclFormat==="ulc-release-effective-acl-v4"&&keys(x.schema,["format","shapeSha256","ownerAclDdlSha256"]),"invalid distinct legacy anchor");
  compareSchemaDumpContracts(x.schema,x.schema);
  const {deploymentId,statusId,runId,workflowId,jobId,sourceSha,activeWorkerVersion,legacyPayloadSha256,legacyBundleDigest}=x.legacy;
  const {format,shapeSha256,ownerAclDdlSha256}=x.schema;
  return Buffer.from(JSON.stringify({kind:x.kind,legacy:{deploymentId,statusId,runId,workflowId,jobId,sourceSha,activeWorkerVersion,legacyPayloadSha256,legacyBundleDigest},
    targetSha256:x.targetSha256,runtimeConfigSha256:x.runtimeConfigSha256,databaseTargetSha256:x.databaseTargetSha256,
    schema:{format,shapeSha256,ownerAclDdlSha256},effectiveAclFormat:x.effectiveAclFormat,effectiveAclSha256:x.effectiveAclSha256}));
}
export function parseLegacyTransitionSubject(bytes){
  stop(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=65536,"invalid subject bytes");
  let value;try{value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{throw Error("ULC legacy transition STOP: invalid subject JSON");}
  stop(canonicalLegacyTransitionSubject(value).equals(bytes),"noncanonical legacy anchor");
  return value;
}

// A generic predecessor is a distinct subject, not a fabricated legacy
// receipt. The previous generic receipt hash is preserved across releases.
export const GENERIC_PREDECESSOR_KIND="ulc-generic-release-predecessor-v1";
export const GENERIC_PREDECESSOR_PREDICATE="https://github.com/martinirrgeher-cloud/appbasis/attestations/"+GENERIC_PREDECESSOR_KIND;
export function canonicalGenericPredecessor(x){
  const p=x?.prior;
  stop(keys(x,["kind","prior","targetSha256","runtimeConfigSha256","databaseTargetSha256","schema","effectiveAclFormat","effectiveAclSha256"])&&x.kind===GENERIC_PREDECESSOR_KIND&&
    keys(p,["deploymentId","statusId","runId","workflowId","jobId","sourceSha","activeWorkerVersion","receiptSha256","workerArtifactSha256"])&&
    [p.deploymentId,p.statusId,p.runId,p.workflowId,p.jobId].every(id)&&hex(p.sourceSha,40)&&uuid(p.activeWorkerVersion)&&
    [p.receiptSha256,p.workerArtifactSha256,x.targetSha256,x.runtimeConfigSha256,x.databaseTargetSha256,x.effectiveAclSha256].every(v=>hex(v,64)&&v!=="0".repeat(64))&&
    x.effectiveAclFormat==="ulc-release-effective-acl-v4"&&keys(x.schema,["format","shapeSha256","ownerAclDdlSha256"]),"invalid generic predecessor");
  compareSchemaDumpContracts(x.schema,x.schema);
  const {deploymentId,statusId,runId,workflowId,jobId,sourceSha,activeWorkerVersion,receiptSha256,workerArtifactSha256}=p;
  const {format,shapeSha256,ownerAclDdlSha256}=x.schema;
  return Buffer.from(JSON.stringify({kind:x.kind,prior:{deploymentId,statusId,runId,workflowId,jobId,sourceSha,activeWorkerVersion,receiptSha256,workerArtifactSha256},targetSha256:x.targetSha256,runtimeConfigSha256:x.runtimeConfigSha256,databaseTargetSha256:x.databaseTargetSha256,schema:{format,shapeSha256,ownerAclDdlSha256},effectiveAclFormat:x.effectiveAclFormat,effectiveAclSha256:x.effectiveAclSha256}));
}
export function parseReleasePredecessor(raw){
  stop(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=65536,"invalid predecessor");
  let x;try{x=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}catch{stop(false,"invalid predecessor JSON");}
  if(x.kind===LEGACY_TRANSITION_KIND)return parseLegacyTransitionSubject(raw);
  stop(canonicalGenericPredecessor(x).equals(raw),"noncanonical generic predecessor");return x;
}
export function predecessorIdentity(x){return x.kind===GENERIC_PREDECESSOR_KIND?x.prior:x.legacy;}
export function predecessorPredicateType(x){return x.kind===GENERIC_PREDECESSOR_KIND?GENERIC_PREDECESSOR_PREDICATE:LEGACY_TRANSITION_PREDICATE;}
