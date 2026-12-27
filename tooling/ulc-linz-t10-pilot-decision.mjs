// Read-only T10 evidence consolidation. This never approves a production
// deployment, changes a status/contract, or calls a provider.
// Source: current Git working tree, not independently authenticated account
// agreements or live runtime; those require a separate operator decision.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { verifyCurrentUlcProtectedModuleScope } from "./production-contract.mjs";

const MODULES = Object.freeze([
  "countdown", "athletes", "exercise-catalog", "training-blocks",
  "training-plans", "training-documentation",
]);
/**
 * T10 validates configuration and provider-account evidence, not live traffic.
 * Genuine production ingress, app persistence and security logging can only
 * be observed at the separately authorised T11 first run.
 * Provider screenshots/connector reads were observed outside app runtime, while older Neon
 * restore promotion remains denied and must never be exercised to satisfy T10.
 */
const PREDEPLOYMENT_FLOWS = Object.freeze([
  ["ulc-linz-user", "cloudflare", "application-request-processing", "t11-first-live"],
  ["cloudflare", "neon-postgresql", "application-persistence", "t11-first-live"],
  ["cloudflare", "neon-postgresql", "security-log-persistence", "t11-first-live"],
  ["appbasis-control-plane", "cloudflare", "provider-evidence-read", "out-of-app-runtime-read-only-source"],
  ["appbasis-control-plane", "neon-postgresql", "provider-evidence-read", "out-of-app-runtime-read-only-source"],
  ["neon-postgresql", "neon-postgresql", "managed-backup-recovery", "quarantine-no-promotion"],
]);

function inspectT10PredeploymentFlow(flow, expected, now) {
  if (!flow || !expected ||
      flow.from !== expected[0] || flow.to !== expected[1] ||
      flow.purpose !== expected[2]) return evidenceResult(['FLOW_CONTRACT_MISMATCH']);
  // A real traffic proof is not silently invented while production is blocked.
  // The existing runtime evidenceStatus remains OPEN until T11 observation.
  if (flow.evidenceStatus !== "open" ||
      flow.predeployment?.evidenceStatus !== "verified" ||
      flow.predeployment?.operationalDisposition !== expected[3] ||
      typeof flow.predeployment?.scope !== "string" ||
      flow.predeployment.scope.length < 20) return evidenceResult(['FLOW_CONTRACT_MISMATCH']);
  return inspectUlcProductionEvidence(flow.predeployment.evidence, now);
}


function validCanonicalUtc(value) {
  if (typeof value !== "string" || value.length !== 24 || !value.endsWith("Z")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}
function validHttpsDocumentReference(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.includes(".") &&
      url.username === "" && url.password === "" && url.pathname.length > 1;
  } catch {
    return false;
  }
}
function validDateOnly(value) {
  if (typeof value !== "string" || value.length !== 10) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}
// Production provider evidence is not an "open" → "verified" checkbox.
// M5 has always required date, source, app/account binding and next review.
// Machine-readable reason categories, never return receipt/account contents.
function evidenceResult(reasons) {
  const reasonCodes=Object.freeze([...new Set(reasons)].sort());
  return Object.freeze({status:reasonCodes.length===0?"verified":"blocked",reasonCodes});
}

export function inspectUlcProductionEvidence(receipts, now = new Date()) {
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return evidenceResult(["INVALID_CLOCK"]);
  if(!Array.isArray(receipts)||receipts.length===0)return evidenceResult(["MISSING_EVIDENCE"]);
  const reasons=[];
  const asOf=now.getTime();
  for(const receipt of receipts){
    if(!receipt||typeof receipt!=="object"||Array.isArray(receipt)){
      reasons.push("INVALID_RECEIPT");continue;
    }
    if(receipt.appEnvironment!=="ulc-linz-production"||
       !validHttpsDocumentReference(receipt.reference)||
       !validHttpsDocumentReference(receipt.accountBindingReference)){
      reasons.push("INVALID_ACCOUNT_BINDING");
    }
    if(!validCanonicalUtc(receipt.observedAt)||!validCanonicalUtc(receipt.validUntilOrReviewAt)){
      reasons.push("INVALID_RECEIPT_TIME");continue;
    }
    const observed=Date.parse(receipt.observedAt),validUntil=Date.parse(receipt.validUntilOrReviewAt);
    if(validUntil<=observed)reasons.push("INVALID_RECEIPT_TIME");
    else if(observed>asOf)reasons.push("EVIDENCE_NOT_YET_VALID");
    else if(validUntil<=asOf)reasons.push("EVIDENCE_EXPIRED");
  }
  return evidenceResult(reasons);
}

export function hasCurrentUlcProductionEvidence(receipts, now = new Date()) {
  return inspectUlcProductionEvidence(receipts,now).status==="verified";
}

function checked(value, message) {
  if (!value) throw new Error(message);
}

function evaluateT10(input, now, evaluationKind) {
  checked(now instanceof Date&&Number.isFinite(now.getTime()),"Invalid T10 evaluation time.");
  const historical=evaluationKind==="historical-regression";
  checked(input && typeof input === "object" && !Array.isArray(input),
    "Invalid T10 evidence input.");
  const { app, modules, retention, provider, scopedPilot } = input;
  checked(app?.appId === "ulc-linz" && app.schemaVersion === 1,
    "T10 app contract is not ULC Linz.");
  checked(Array.isArray(app.modules) &&
    JSON.stringify(app.modules) === JSON.stringify(MODULES),
    "T10 selected six-module app contract changed; review required.");
  checked(modules && typeof modules === "object" && !Array.isArray(modules),
    "T10 module contracts unavailable.");
  checked(retention?.application === "ulc-linz" &&
    retention?.schemaVersion === 1 &&
    retention?.documentType === "t10-current-production-legal-decision" &&
    retention?.currentSchemaTableCount === 69 &&
    retention?.environment === "production" &&
    retention?.scope === "private-members-only-six-module-pilot-no-private-minor-media",
    "T10 current 69-table legal decision source mismatch.");
  checked(provider?.application === "ulc-linz",
    "T10 provider source mismatch.");

  const checks = [];
  const add = (id, passed, detail, reasons = []) => checks.push(Object.freeze({
    id, status: passed ? "verified-in-repository" : "open", detail,
    gate: id.startsWith("provider:")?"provider-evidence":id==="retention:legal"?"operator-declaration":"software-contract",
    reasonCodes:Object.freeze([...new Set(passed?[]:reasons.length?reasons:
      [id==="retention:legal"?"OPERATOR_DECLARATION_MISSING":"SOFTWARE_CONTRACT_NOT_VERIFIED"])].sort()),
  }));
  const addProvider = (id, declared, evidence, detail) => add(id,
    declared && evidence.status==="verified",detail,
    [...(declared?[]:["EVIDENCE_NOT_DECLARED"]),...evidence.reasonCodes]);
  for (const moduleId of MODULES) {
    const module = modules[moduleId];
    checked(module?.moduleId === moduleId,
      "T10 module identity mismatch: " + moduleId);
    const req = module.requirements || {};
    const allVerified = Object.values(req).length > 0 &&
      Object.values(req).every(value => value === "verified" || value === "not-applicable");
    // Scoped ULC evidence is not global module readiness or deployment GO.
    // The central contract verifies the actual canonical Worker/adapter blobs.
    const scopedReady = scopedPilot?.appId === "ulc-linz" &&
      scopedPilot?.scope === "ulc-only-protected-canonical-worker" &&
      scopedPilot?.approvedPilotScope === retention.scope &&
      ["exercise-catalog", "training-blocks", "training-documentation"].includes(moduleId) &&
      scopedPilot?.legalApproved === false &&
      scopedPilot?.deploymentAuthorized === false &&
      scopedPilot?.privateMediaAllowed === false &&
      scopedPilot?.oldRestorePromotionAllowed === false &&
      scopedPilot?.verifiedModuleIds?.includes(moduleId) === true &&
      module.status === "blocked" &&
      req.authorization === "verified" && req.database === "verified" &&
      req.lifecycle === "blocked";
    const verified = (module.status === "ready" && allVerified) || scopedReady;
    add("module:" + moduleId, verified,
      verified
        ? scopedReady ? "app-scoped protected ULC pilot, current canonical source pinned"
          : "ready with verified generic module requirements"
        : "module=" + module.status + "; requirements=" +
          Object.entries(req).map(([key,value]) => key + ":" + value).join(","));
  }

  add("app:data-export", app.crossCutting?.dataExport === "verified",
    "app crossCutting.dataExport");
  add("app:lifecycle", app.crossCutting?.applicationLifecycle === "verified",
    "app crossCutting.applicationLifecycle");
  add("app:privacy", app.crossCutting?.privacy === "verified",
    "app crossCutting.privacy");
  add("app:composition", app.status === "ready",
    "app production composition contract status");
  const legal = retention.decision;
  const validDecision = legal && typeof legal === "object" &&
    typeof legal.privateRecordReference === "string" &&
    legal.privateRecordReference.length > 12 &&
    typeof legal.responsibleRole === "string" &&
    legal.responsibleRole.length > 4 &&
    validDateOnly(legal.decidedOn) &&
    Array.isArray(legal.coveredPurposes) && legal.coveredPurposes.length >= 4 &&
    legal.includesMinorsAndParents === true &&
    legal.approvedPilotScope === retention.scope;
  const t10DeclarationRecorded = retention.legalApproval === true && !!validDecision;
  add("retention:legal", t10DeclarationRecorded,
    "current 69-table operator legal decision with private scope/date/role evidence required");

  // runtimeActive must be FALSE before deployment. Do not use its absence
  // as a circular pre-launch blocker or falsely label it as operating.
  add("retention:predeployment-safe", retention.runtimeActive === false,
    "runtime policy must not pre-activate before approved release");

  const requiredProviderIds = ["cloudflare", "neon-postgresql"];
  const ids = provider.providerScope?.map(v => v.id);
  checked(Array.isArray(ids) && JSON.stringify(ids) === JSON.stringify(requiredProviderIds),
    "T10 provider list changed; explicit audit required.");
  for (const item of provider.providerScope) {
    addProvider("provider:" + item.id,item.appSpecificProductionEvidence==="verified",
      inspectUlcProductionEvidence(item.evidence,now),
      "fresh account-bound app production evidence required; not a legal confirmation");
  }
  checked(Array.isArray(provider.dataFlows) &&
    provider.dataFlows.length === PREDEPLOYMENT_FLOWS.length,
    "T10 declared data-flow scope changed; explicit audit required.");
  const flowEvidence=evidenceResult(PREDEPLOYMENT_FLOWS.flatMap((expected,index)=>
    inspectT10PredeploymentFlow(provider.dataFlows[index],expected,now).reasonCodes));
  addProvider("provider:data-flows",true,flowEvidence,
    "T10 requires all six exact provider paths to have fresh account-bound " +
      "predeployment evidence and explicit T11/STOP disposition; real live " +
      "traffic remains unverified until T11");
  for (const key of ["dataRegion","dpa","encryption","subprocessors"]) {
    addProvider("provider:" + key,provider.m5?.[key]==="verified",
      inspectUlcProductionEvidence(provider.productionEvidence?.[key],now),
      "app-specific fresh account-bound " + key + " proof required");
  }

  const open = Object.freeze(checks.filter(x => x.status === "open").map(x => x.id));
  const resultFor=gate=>{
    const assigned=checks.filter(x=>x.gate===gate);
    const blockers=assigned.filter(x=>x.status==="open");
    return Object.freeze({
      status:blockers.length?"blocked":"verified",
      checkCount:assigned.length,
      openCheckIds:Object.freeze(blockers.map(x=>x.id)),
      // One check may have several causes, no receipt contents are returned.
      reasonCodes:Object.freeze([...new Set(blockers.flatMap(x=>x.reasonCodes))].sort()),
    });
  };
  return Object.freeze({
    schemaVersion: 1,
    application: "ulc-linz",
    source: "git-working-tree-only",
    checkedModules: Object.freeze([...MODULES]),
    evaluationKind,
    evaluatedAt: now.toISOString(),
    gates:Object.freeze({
      softwareContract:resultFor("software-contract"),
      providerEvidence:resultFor("provider-evidence"),
      operatorDeclaration:resultFor("operator-declaration"),
    }),
    evidenceStatus: historical
      ? (open.length===0?"historical-prerequisites-verified":"historical-prerequisites-blocked")
      : (open.length===0?"repository-prerequisites-verified":"blocked"),
    prerequisitesVerifiedAtEvaluationTime: open.length === 0,
    readyForOperatorReview: !historical && open.length === 0,
    openChecks: open,
    checks: Object.freeze(checks),
    providerDataFlowEvidencePhase: "predeployment-only",
    pendingRealLiveChecksAtT11: Object.freeze([
      "application-request-processing",
      "application-persistence",
      "security-log-persistence",
    ]),
    prohibitedHistoricalRestorePromotion: true,
    // This indicates only that a dated scoped GO declaration is present
    // in the repository, NOT that we authenticated the controller.
    operatorT10DeclarationRecordedInRepository: t10DeclarationRecorded,
    // Never synthesize live/Cloudflare permissions from legal JSON, CI or tests.
    operatorApprovalRequired: true,
    operatorApproved: false,
    deploymentAuthorized: false,
    personalDataActivationAuthorized: false,
    historicalRestorePromotionAuthorized: false,
    irreversibleActionsPerformed: false,
    finalStatus: historical ? "HISTORICAL-REGRESSION-NOT-A-CURRENT-APPROVAL"
      : open.length === 0 && t10DeclarationRecorded
        ? "T10-REPOSITORY-READY-T11-SEPARATE-AUTHORIZATION-REQUIRED"
        : "NO-GO-until-separate-documented-T10-approval",
  });
}

/** Real-time readiness keeps the original signature and uses today's clock.
 * The clock cannot be overridden through the CLI or caller options. */
export function evaluateUlcT10PilotDecision(input) {
  return evaluateT10(input,new Date(),"current-readiness");
}
/** Regression only. Even valid historic receipts cannot yield current readiness. */
export function evaluateUlcT10HistoricalDecision(input,asOf) {
  return evaluateT10(input,asOf,"historical-regression");
}

async function readT10Inputs(root) {
  const json = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const app = await json("apps/ulc-linz/appbasis.production.json");
  const modules = Object.fromEntries(await Promise.all(
    MODULES.map(async id => [id, await json("modules/" + id + "/appbasis.production.json")]),
  ));
  const retention = await json("apps/ulc-linz/privacy/t10-current-production-legal-decision.json");
  const provider = await json("apps/ulc-linz/privacy/m5-provider-compliance-inventory.json");
  // The central production contract now proves the CURRENT canonical
  // protected Worker and its app-limited module scope, not the T11 candidate.
  // Historical T10 legal/provider records are read only and cannot authorize deploy.
  const appDefinition = await json("apps/ulc-linz/appbasis.app.json");
  const scopedPilot = await verifyCurrentUlcProtectedModuleScope(
    fileURLToPath(root), appDefinition, app);
  return {app,modules,retention,provider,scopedPilot};
}
export async function readCurrentUlcT10PilotDecision(root = new URL("../", import.meta.url)) {
  return evaluateUlcT10PilotDecision(await readT10Inputs(root));
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== "--require-repository-ready")) {
    console.error("Usage: node tooling/ulc-linz-t10-pilot-decision.mjs [--require-repository-ready]");
    process.exitCode = 2;
  } else {
    try {
      const result = await readCurrentUlcT10PilotDecision();
      console.log(JSON.stringify(result, null, 2));
      if (args.includes("--require-repository-ready") && !result.readyForOperatorReview) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error(String(error instanceof Error ? error.message : error));
      process.exitCode = 2;
    }
  }
}
