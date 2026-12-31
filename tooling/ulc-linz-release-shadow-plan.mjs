/** AP26: deterministic shadow planning only. No admission, execution or trust authority. */
import { createHash } from "node:crypto";
import { classifyReleaseChanges } from "./appbasis-release-v2-risk.mjs";
import { verifySchemaReplay } from "./ulc-linz-schema-replay-contract.mjs";
import { compareSchemaDumpContracts } from "./ulc-linz-schema-dump-contract.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const digest = value => hash(JSON.stringify(value));
const stop = (ok, reason) => { if (!ok) throw Error("ULC shadow plan STOP: " + reason); };
const hex = (value, length) => typeof value === "string" && value.length === length && /^[a-f0-9]+$/.test(value);
const keys = (value, names) => value !== null && typeof value === "object" &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).sort().join(",") === [...names].sort().join(",");
const freeze = value => {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const record = ({path,sha256,mode,owner}) => ({path,sha256,mode,owner});

function identity(input, replay, isBaseline) {
  const special = isBaseline ? ["receiptSha256","activeWorkerVersion"] : ["buildEvidenceSha256"];
  const common = ["sourceSha","treeSha","workerArtifactSha256","runtimeConfigSha256","targetSha256","schema"];
  stop(keys(input,[...common,...special]),"identity fields");
  const {sourceSha,treeSha,workerArtifactSha256,runtimeConfigSha256,targetSha256,schema} = input;
  stop(hex(sourceSha,40) && hex(treeSha,40),"Git identity");
  stop([workerArtifactSha256,runtimeConfigSha256,targetSha256].every(x=>hex(x,64)),"artifact/config/target identity");
  stop(keys(schema,["replayManifestSha256","contract"]) && schema.replayManifestSha256===replay.manifestSha256,"schema replay identity");
  stop(keys(schema.contract,["format","shapeSha256","ownerAclDdlSha256"]),"schema contract fields");
  compareSchemaDumpContracts(schema.contract,schema.contract);
  const {format,shapeSha256,ownerAclDdlSha256}=schema.contract;
  const result={sourceSha,treeSha,workerArtifactSha256,runtimeConfigSha256,targetSha256,
    schema:{replayManifestSha256:replay.manifestSha256,contract:{format,shapeSha256,ownerAclDdlSha256}}};
  if(isBaseline) {
    stop(hex(input.receiptSha256,64) && typeof input.activeWorkerVersion==="string" &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(input.activeWorkerVersion),"baseline receipt/active version");
    return {...result,receiptSha256:input.receiptSha256,activeWorkerVersion:input.activeWorkerVersion};
  }
  stop(hex(input.buildEvidenceSha256,64),"candidate build evidence");
  return {...result,buildEvidenceSha256:input.buildEvidenceSha256};
}

/**
 * Inputs are reported snapshots, not authenticated evidence. Replay inputs are
 * the complete manifest/app/read triples from the respective source snapshots.
 * Changes must later come from a trusted complete direct Git diff, not a PR list.
 * This module cannot authorize any phase, including a no-mutation conclusion.
 */
export function buildShadowReleasePlan({baseline,candidate,baselineReplay,candidateReplay,changes}) {
  const oldReplay=verifySchemaReplay(baselineReplay), newReplay=verifySchemaReplay(candidateReplay);
  const base=identity(baseline,oldReplay,true), next=identity(candidate,newReplay,false);
  stop(base.targetSha256===next.targetSha256,"target differs");
  stop(base.runtimeConfigSha256===next.runtimeConfigSha256,"runtime config change requires separate planning");
  stop(Array.isArray(changes),"changed file inventory");
  stop((base.treeSha===next.treeSha)===(changes.length===0),"tree/diff inconsistency");
  stop(base.sourceSha!==next.sourceSha || base.treeSha===next.treeSha,"same source with different tree");
  const oldRecords=oldReplay.entries.map(record), newRecords=newReplay.entries.map(record);
  stop(newRecords.length>=oldRecords.length &&
    digest(newRecords.slice(0,oldRecords.length))===digest(oldRecords),"applied migration ledger is not an exact prefix");
  const appended=newRecords.slice(oldRecords.length);
  const byPath=new Map();
  for(const change of changes) {
    stop(change && typeof change.path==="string" && !byPath.has(change.path),"invalid or duplicate changed path");
    byPath.set(change.path,change);
  }
  const suffix=new Map(appended.map(e=>[e.path,e]));
  for(const old of oldRecords) stop(!byPath.has(old.path),"historical SQL changed: "+old.path);
  for(const change of changes) {
    if(change.path.toLowerCase().endsWith(".sql")) {
      const entry=suffix.get(change.path);
      stop(entry && change.status==="A" && typeof change.content==="string" &&
        hash(change.content)===entry.sha256,"unbound SQL change: "+change.path);
    }
  }
  for(const entry of appended) stop(byPath.has(entry.path),"new migration missing from diff: "+entry.path);
  if(appended.length) {
    for(const path of ["tooling/ulc-linz-schema-replay-manifest.json","apps/ulc-linz/appbasis.database.json"])
      stop(byPath.get(path)?.status==="M","registry update missing from diff: "+path);
  }
  const schema=compareSchemaDumpContracts(base.schema.contract,next.schema.contract);
  stop(appended.length>0 || (schema.shapeMatched && schema.ownerAclDdlMatched),"schema drift without registered migration");
  const database=appended.length>0;
  const worker=base.workerArtifactSha256!==next.workerArtifactSha256;
  stop(changes.length>0 || (!worker && !database),"mutation reported from identical source tree");
  const classification=changes.length ? classifyReleaseChanges(changes,{baseSha:base.sourceSha,headSha:next.sourceSha}) : null;
  const sourceRisk=classification?.risk ?? "NONE";
  // A non-NONE source delta must still be reviewed even if reported artifacts match.
  // A changed artifact from a NONE diff is an anomaly, not a FAST release.
  stop(!worker || sourceRisk!=="NONE","artifact differs for non-release source delta");
  const risk=database?"CRITICAL":sourceRisk;
  const phases=[
    {phase:"VERIFY_INPUTS",requires:["authenticated-latest-receipt","complete-direct-git-diff","exact-build-provenance","live-target-and-schema-match","source-ci"]},
    ...(risk==="CRITICAL"?[{phase:"CRITICAL_REVIEW",requires:["independent-exact-scope-review"]}]:[]),
    ...((worker||database)?[
      {phase:"PREFLIGHT",requires:["stage-acceptance","runtime-compatibility","recovery-plan",...(risk==="FAST"?[]:["origin-pinned-backup"]),...(risk==="CRITICAL"?["isolated-restore-proof"]:[]),...(database?["migration-data-loss-and-privilege-disposition"]:[])]},
      {phase:"OPERATOR_GO",requires:["authenticated-plan-bound-production-approval",...(database?["explicit-destructive-change-approval-if-required"]:[])]},
      ...(database?[{phase:"MIGRATE",requires:["fresh-target-and-receipt-fence","fresh-protected-backup","migration-lock","sql-digest-match","data-loss-and-privilege-review"]},
        {phase:"VERIFY_DATABASE",requires:["migration-ledger-and-schema-match","ownership-and-effective-acl","data-integrity"]}]:[]),
      ...(worker?[{phase:"UPLOAD",requires:["fresh-target-and-receipt-fence","exact-artifact-digest"]},
        {phase:"SWITCH_TRAFFIC",requires:["fresh-target-and-version-fence","verified-uploaded-version"]}]:[]),
      {phase:"VERIFY_OUTCOME",requires:["runtime-smoke","active-version-and-traffic","schema-and-recovery-invariants"]},
      {phase:"RECORD_RECEIPT",requires:["verified-outcome","atomic-receipt-chain-advance"]},
    ]:[{phase:"VERIFY_NO_MUTATION",requires:["authenticated-identical-runtime-artifact","authenticated-unchanged-ledger-and-schema","no-outstanding-config-or-provider-drift"]}])
  ];
  const body={format:"ulc-release-shadow-plan-v1",baseline:base,candidate:next,
    sourceRisk,sourceRiskManifestSha256:classification?.manifestSha256??null,risk,
    outcome:worker||database?"MUTATION_PLANNED":"NO_MUTATION_PLANNED",
    mutations:{database,worker},appendedMigrations:appended,phases,
    allowsRelease:false,deploymentAuthorized:false};
  return freeze({...body,planSha256:digest(body)});
}
