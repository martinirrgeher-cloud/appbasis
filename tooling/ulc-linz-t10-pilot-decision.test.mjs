import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { inspectUlcProductionEvidenceStructure } from "./ulc-linz-m5-provider-receipt-validation.mjs";

import {
  evaluateUlcT10PilotDecision,
  readCurrentUlcT10PilotDecision,
  hasCurrentUlcProductionEvidence,
  inspectUlcProductionEvidence,
  evaluateUlcT10HistoricalDecision,
} from "./ulc-linz-t10-pilot-decision.mjs";

test("B25 T10 read-only observer consumes current protected scope, not deleted T11 attestation", async () => {
  const script = await readFile(new URL("./ulc-linz-t10-pilot-decision.mjs", import.meta.url), "utf8");
  assert.ok(script.includes("verifyCurrentUlcProtectedModuleScope"));
  assert.ok(!script.includes("./ulc-linz-t11-protected-production-attestation.mjs"));
  const outcome = await readCurrentUlcT10PilotDecision();
  for (const id of ["exercise-catalog","training-blocks","training-documentation"])
    assert.equal(outcome.checks.find(x=>x.id==="module:"+id)?.status,"verified-in-repository",id);
  for (const property of ["operatorApproved","deploymentAuthorized",
    "personalDataActivationAuthorized","historicalRestorePromotionAuthorized"])
    assert.equal(outcome[property],false,property);
});

test("actual ULC T10 checks may become evidenced without authorizing production", async () => {
  const result = await readCurrentUlcT10PilotDecision();
  assert.equal(result.source, "git-working-tree-only");
  assert.equal(result.evaluationKind,"current-readiness");
  assert.ok(Number.isFinite(Date.parse(result.evaluatedAt)));
  assert.equal(result.prerequisitesVerifiedAtEvaluationTime,result.readyForOperatorReview);
  assert.equal(result.gates.softwareContract.checkCount+result.gates.providerEvidence.checkCount+result.gates.operatorDeclaration.checkCount,19);
  for(const gate of Object.values(result.gates)){
    assert.equal(gate.status,gate.openCheckIds.length?"blocked":"verified");
    if(gate.status==="blocked")assert.ok(gate.reasonCodes.length>0);
  }
  assert.equal(result.checkedModules.length, 6);
  assert.equal(result.checks.length, 19);
  assert.equal(result.openChecks.length,
    result.checks.filter(x => x.status === "open").length);
  assert.equal(result.readyForOperatorReview, result.openChecks.length === 0);
  assert.equal(result.evidenceStatus,
    result.openChecks.length === 0 ? "repository-prerequisites-verified" : "blocked");
  assert.equal(result.checks.find(x => x.id === "retention:predeployment-safe")?.status,
    "verified-in-repository");
  assert.equal(result.operatorApproved, false);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.personalDataActivationAuthorized, false);
  assert.equal(result.historicalRestorePromotionAuthorized, false);
  assert.equal(result.finalStatus,
    result.readyForOperatorReview && result.operatorT10DeclarationRecordedInRepository
      ? "T10-REPOSITORY-READY-T11-SEPARATE-AUTHORIZATION-REQUIRED"
      : "NO-GO-until-separate-documented-T10-approval");
});

function t10LegalDecision(legalApproval) {
  const scope = "private-members-only-six-module-pilot-no-private-minor-media";
  return {
    schemaVersion: 1, application: "ulc-linz", environment: "production",
    documentType: "t10-current-production-legal-decision",
    currentSchemaTableCount: 69, scope, legalApproval, runtimeActive: false,
    decision: legalApproval ? {
      privateRecordReference: "private:ulc-linz/t10-formal-controller-signoff",
      responsibleRole: "authorised-club-privacy-controller",
      decidedOn: "2026-11-27",
      coveredPurposes: ["members", "parents", "training", "security"],
      includesMinorsAndParents: true,
      approvedPilotScope: scope,
    } : null,
  };
}

const scopedFlowDescriptors = [
  ["ulc-linz-user", "cloudflare", "application-request-processing", "t11-first-live"],
  ["cloudflare", "neon-postgresql", "application-persistence", "t11-first-live"],
  ["cloudflare", "neon-postgresql", "security-log-persistence", "t11-first-live"],
  ["appbasis-control-plane", "cloudflare", "provider-evidence-read", "out-of-app-runtime-read-only-source"],
  ["appbasis-control-plane", "neon-postgresql", "provider-evidence-read", "out-of-app-runtime-read-only-source"],
  ["neon-postgresql", "neon-postgresql", "managed-backup-recovery", "quarantine-no-promotion"],
];
function predeploymentFlows() {
  return scopedFlowDescriptors.map(([from, to, purpose, operationalDisposition]) => ({
    from, to, purpose,
    evidenceStatus: "open", // Live evidence intentionally not asserted ahead of T11.
    predeployment: {
      evidenceStatus: "verified", operationalDisposition,
      scope: "Source-checked protected ULC pilot, outside live user ingress before T11.",
      evidence: [currentReceipt()],
    },
  }));
}

const FIXTURE_CLOCK=Date.parse("2026-11-28T12:00:00.000Z");
const fixtureClock=()=>new Date(FIXTURE_CLOCK);
function currentReceipt() {
  return {
    appEnvironment: "ulc-linz-production",
    observedAt: new Date(FIXTURE_CLOCK-3600_000).toISOString(),
    validUntilOrReviewAt: new Date(FIXTURE_CLOCK+86400_000).toISOString(),
    reference: "https://github.com/martinirrgeher-cloud/appbasis/issues/716",
    accountBindingReference: "https://github.com/martinirrgeher-cloud/appbasis/issues/716",
  };
}

function syntheticReadyInput() {
  const ids = ["countdown","athletes","exercise-catalog","training-blocks",
    "training-plans","training-documentation"];
  return {
    app: {
      schemaVersion: 1, appId: "ulc-linz", modules: ids, status: "ready",
      crossCutting: {
        dataExport: "verified", applicationLifecycle: "verified", privacy: "verified",
      },
    },
    modules: Object.fromEntries(ids.map(id => [id, {
      moduleId: id, status: "ready", requirements: {
        authorization: "verified", database: id === "countdown" ? "not-applicable" : "verified",
        lifecycle: id === "countdown" ? "not-applicable" : "verified",
      },
    }])),
    retention: t10LegalDecision(true),
    provider: {
      application: "ulc-linz",
      providerScope: ["cloudflare","neon-postgresql"].map(id => ({
        id, appSpecificProductionEvidence: "verified", evidence: [currentReceipt()],
      })),
      dataFlows: predeploymentFlows(),
      productionEvidence: Object.fromEntries(
        ["dataRegion","dpa","encryption","subprocessors"]
          .map(key => [key, [currentReceipt()]])),
      m5: {
        dataRegion: "verified", dpa: "verified",
        encryption: "verified", subprocessors: "verified",
      },
    },
  };
}

test("even fully synthetic ready contracts do not confer operator deployment approval", () => {
  const result=evaluateUlcT10HistoricalDecision(syntheticReadyInput(),fixtureClock());
  assert.equal(result.evidenceStatus, "historical-prerequisites-verified");
  assert.deepEqual(result.openChecks, []);
  assert.equal(result.prerequisitesVerifiedAtEvaluationTime,true);
  assert.equal(result.readyForOperatorReview, false);
  assert.equal(result.operatorApproved, false);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.personalDataActivationAuthorized, false);
  assert.equal(result.historicalRestorePromotionAuthorized, false);
  assert.equal(result.operatorT10DeclarationRecordedInRepository, true);
  assert.equal(result.finalStatus,
    "HISTORICAL-REGRESSION-NOT-A-CURRENT-APPROVAL");
});

test("T10 predeployment flow gate is exact and cannot be satisfied by invented T11 traffic", () => {
  function probe(dataFlows) {
    const ids = ["countdown","athletes","exercise-catalog","training-blocks",
      "training-plans","training-documentation"];
    return evaluateUlcT10HistoricalDecision({
      app: {schemaVersion:1,appId:"ulc-linz",modules:ids,status:"blocked",crossCutting:{}},
      modules: Object.fromEntries(ids.map(moduleId => [moduleId,{
        moduleId,status:"ready", requirements:{
          authorization:"verified",database:"verified",lifecycle:"verified",
        },
      }])),
      retention:t10LegalDecision(false),
      provider:{
        application:"ulc-linz",
        providerScope:["cloudflare","neon-postgresql"].map(id=>({
          id,appSpecificProductionEvidence:"open",
        })),
        dataFlows,m5:{},
      },
    },fixtureClock()).checks.find(check=>check.id==="provider:data-flows")?.status;
  }
  const good = predeploymentFlows();
  assert.equal(probe(good),"verified-in-repository");
  assert.equal(good.every(x=>x.evidenceStatus==="open"),true);
  const missing = structuredClone(good);
  delete missing[0].predeployment;
  assert.equal(probe(missing),"open");
  const fakeLive = structuredClone(good);
  fakeLive[0].evidenceStatus="verified";
  assert.equal(probe(fakeLive),"open");
  const wrongDisposition = structuredClone(good);
  wrongDisposition[5].predeployment.operationalDisposition="t11-first-live";
  assert.equal(probe(wrongDisposition),"open");
  const unrelatedAccount = structuredClone(good);
  unrelatedAccount[2].predeployment.evidence[0].appEnvironment="other-app";
  assert.equal(probe(unrelatedAccount),"open");
  const stale = structuredClone(good);
  stale[1].predeployment.evidence[0].validUntilOrReviewAt =
    new Date(FIXTURE_CLOCK-60_000).toISOString();
  assert.equal(probe(stale),"open");
  const unexpected = structuredClone(good);
  unexpected[3].to="unapproved-provider";
  assert.equal(probe(unexpected),"open");
  assert.throws(()=>probe(good.slice(1)),/flow scope changed/);
});

test("provider verification never passes with bare flags, stale or unbound proofs", () => {
  const proof = currentReceipt();
  const valid=receipts=>hasCurrentUlcProductionEvidence(receipts,fixtureClock());
  assert.equal(valid([proof]), true);
  assert.equal(valid([]), false);
  assert.equal(valid([{...proof, appEnvironment: "other-app"}]), false);
  assert.equal(valid([{...proof,
    validUntilOrReviewAt: new Date(FIXTURE_CLOCK-1_000).toISOString()}]), false);
  assert.equal(valid([{...proof, accountBindingReference: ""}]), false);
  assert.equal(valid([{...proof, reference: "https://"}]), false);
  assert.equal(valid([{...proof, accountBindingReference: "https://"}]), false);
  assert.equal(valid([{...proof,
    validUntilOrReviewAt: "2027-02-29T00:00:00.000Z"}]), false);
  assert.equal(valid([{...proof,
    observedAt: "2026-11-27T14:00:00"}]), false);
});

test("provider evidence reports stable reason codes and rejects the exact expiry boundary",()=>{
 const proof=currentReceipt(),expires=Date.parse(proof.validUntilOrReviewAt);
 assert.deepEqual(inspectUlcProductionEvidence([proof],new Date(expires-1)),{status:"verified",reasonCodes:[]});
 assert.deepEqual(inspectUlcProductionEvidence([proof],new Date(expires)),{status:"blocked",reasonCodes:["EVIDENCE_EXPIRED"]});
 assert.deepEqual(inspectUlcProductionEvidence([proof],new Date(Date.parse(proof.observedAt)-1)),{status:"blocked",reasonCodes:["EVIDENCE_NOT_YET_VALID"]});
 assert.deepEqual(inspectUlcProductionEvidence([],fixtureClock()),{status:"blocked",reasonCodes:["MISSING_EVIDENCE"]});
 assert.deepEqual(inspectUlcProductionEvidence([{...proof,accountBindingReference:""}],fixtureClock()),{status:"blocked",reasonCodes:["INVALID_ACCOUNT_BINDING"]});
 assert.deepEqual(inspectUlcProductionEvidence([{...proof,validUntilOrReviewAt:"invalid"}],fixtureClock()),{status:"blocked",reasonCodes:["INVALID_RECEIPT_TIME"]});
 assert.deepEqual(inspectUlcProductionEvidence([proof],new Date("invalid")),{status:"blocked",reasonCodes:["INVALID_CLOCK"]});
});

test("structural evidence and current eligibility are separate, with identical malformed-receipt rejection", () => {
  const proof = currentReceipt();
  const expiredAt = new Date(proof.validUntilOrReviewAt);
  assert.deepEqual(inspectUlcProductionEvidenceStructure([proof]), {
    status: "well-formed", reasonCodes: [],
  });
  assert.equal(inspectUlcProductionEvidence([proof], expiredAt).status, "blocked");
  const invalidCases = [
    [[], "MISSING_EVIDENCE"],
    [[null], "INVALID_RECEIPT"],
    [Array(1), "INVALID_RECEIPT"],
    [[{...proof, appEnvironment: "other-app"}], "INVALID_ACCOUNT_BINDING"],
    [[{...proof, accountBindingReference: ""}], "INVALID_ACCOUNT_BINDING"],
    [[{...proof, reference: "https://"}], "INVALID_ACCOUNT_BINDING"],
    [[{...proof, validUntilOrReviewAt: "invalid"}], "INVALID_RECEIPT_TIME"],
    [[{...proof, validUntilOrReviewAt: proof.observedAt}], "INVALID_RECEIPT_TIME"],
  ];
  for (const [receipts, reason] of invalidCases) {
    const structure = inspectUlcProductionEvidenceStructure(receipts);
    assert.equal(structure.status, "malformed");
    assert.ok(structure.reasonCodes.includes(reason));
    const current = inspectUlcProductionEvidence(receipts, fixtureClock());
    assert.equal(current.status, "blocked");
    assert.ok(current.reasonCodes.includes(reason));
  }
});

test("denies mismatched selected modules, foreign app and provider scope drift", () => {
  const valid = {
    app: {
      schemaVersion: 1, appId: "ulc-linz", status: "blocked",
      modules: ["countdown","athletes","exercise-catalog","training-blocks",
        "training-plans","training-documentation"],
      crossCutting: {},
    },
    modules: Object.fromEntries(
      ["countdown","athletes","exercise-catalog","training-blocks",
        "training-plans","training-documentation"].map(id => [id, {
          moduleId: id, status: "blocked", requirements: { lifecycle: "blocked" },
        }]),
    ),
    retention: t10LegalDecision(false),
    provider: {
      application: "ulc-linz",
      providerScope: [
        { id: "cloudflare", appSpecificProductionEvidence: "open" },
        { id: "neon-postgresql", appSpecificProductionEvidence: "open" },
      ],
      dataFlows: [{ evidenceStatus: "open" }], m5: {},
    },
  };
  assert.throws(() => evaluateUlcT10PilotDecision({
    ...valid, app: {...valid.app, modules: valid.app.modules.slice(1)},
  }), /six-module/);
  assert.throws(() => evaluateUlcT10PilotDecision({
    ...valid, retention: {...valid.retention, application: "other"},
  }), /legal decision source mismatch/);
  assert.throws(() => evaluateUlcT10PilotDecision({
    ...valid, provider: {...valid.provider, providerScope: valid.provider.providerScope.slice(1)},
  }), /provider list changed/);
});

test("real T10 operator GO is pinned to protected six-module privacy evidence without T11 deployment", async () => {
  const read = async path => JSON.parse(await readFile(new URL("../" + path, import.meta.url), "utf8"));
  const legal = await read("apps/ulc-linz/privacy/t10-current-production-legal-decision.json");
  const app = await read("apps/ulc-linz/appbasis.production.json");
  const provider = await read("apps/ulc-linz/privacy/m5-provider-compliance-inventory.json");
  // Historical assertion uses a reviewed fixed instant, not the wall clock.
  // Never reuse this result for current readiness.
  const current = await readCurrentUlcT10PilotDecision();

  const approvedScope = "private-members-only-six-module-pilot-no-private-minor-media";
  assert.equal(legal.legalApproval, true);
  assert.equal(legal.runtimeActive, false);
  assert.equal(legal.currentSchemaTableCount, 69);
  assert.equal(legal.scope, approvedScope);
  assert.equal(legal.decision?.privateRecordReference,
    "private:ulc-linz/t10-operator-go-2026-11-28");
  assert.equal(legal.decision?.decidedOn, "2026-11-28");
  assert.equal(legal.decision?.approvedPilotScope, approvedScope);
  assert.equal(legal.decision?.includesMinorsAndParents, true);
  assert.equal(legal.decision?.responsibleRole, "authorised-ulc-linz-club-controller");
  assert.deepEqual(legal.decision?.approvedProviderScope,
    ["cloudflare", "neon-postgresql"]);
  for (const k of ["t11DeploymentAuthorized", "t11IngressAuthorized",
    "personalDataActivationAuthorized", "oldRestorePromotionAuthorized",
    "privateMediaAuthorized"]) assert.equal(legal.decision?.[k], false);
  assert.equal(legal.decision?.authorityBasis, "explicit-operator-chat-go-2026-11-28");

  assert.equal(app.status, "ready");
  assert.equal(app.crossCutting.privacy, "verified");
  assert.equal(app.crossCutting.applicationLifecycle, "verified");
  assert.deepEqual(app.blockers, []);
  assert.deepEqual(app.modules, [
    "countdown", "athletes", "exercise-catalog", "training-blocks",
    "training-plans", "training-documentation",
  ]);
  const entries = app.evidence.privacy;
  const paths = entries.map(e => e.path);
  for (const path of [
    "apps/ulc-linz/privacy/T10-PRIVACY-RELEASE-EVIDENCE-20261128.md",
    "apps/ulc-linz/privacy/t10-current-production-legal-decision.json",
    "apps/ulc-linz/privacy/m5-provider-compliance-inventory.json",
    "apps/ulc-linz/privacy/T02-APP-DATENSCHUTZINFORMATION-ENTWURF.md",
    "apps/ulc-linz/privacy/T07-LOESCHPRAXIS-BETRIEBSANWEISUNG-20261127.md",
    "apps/ulc-linz/worker/privacy-info-ui.ts",
    "apps/ulc-linz/worker/production-protected.ts",
  ]) assert.ok(paths.includes(path), path);
  for (const { path, gitBlobSha } of entries) {
    const bytes = await readFile(new URL("../" + path, import.meta.url));
    const digest = createHash("sha1")
      .update("blob " + bytes.length + "\0", "utf8")
      .update(bytes)
      .digest("hex");
    assert.equal(gitBlobSha, digest, path);
  }
  // No released private media, real traffic, old restore or automated retention.
  assert.equal(provider.dataFlows.length, 6);
  assert.equal(provider.dataFlows.every(x =>
    x.evidenceStatus === "open" && x.predeployment?.evidenceStatus === "verified"), true);
  assert.equal(current.checks.length, 19);
  assert.equal(current.operatorT10DeclarationRecordedInRepository, true);
  // Current external evidence may expire or be renewed independently of the source contract.
  assert.equal(current.gates.softwareContract.status,"verified");
  assert.equal(current.gates.operatorDeclaration.status,"verified");
  assert.equal(current.readyForOperatorReview,current.openChecks.length===0);
  for (const id of ["retention:legal", "app:privacy", "app:composition"]) {
    assert.equal(current.checks.find(x => x.id === id)?.status,
      "verified-in-repository", id);
  }
  assert.equal(current.operatorApproved, false,
    "Repository evaluator must not synthesize a separate live approval");
  for (const key of ["deploymentAuthorized", "personalDataActivationAuthorized",
    "historicalRestorePromotionAuthorized", "irreversibleActionsPerformed"])
    assert.equal(current[key], false);
});

test("fixture provider review date expires without turning software regression into a failure",()=>{
 const input=syntheticReadyInput();
 const expiry=FIXTURE_CLOCK+86400_000;
 const before=evaluateUlcT10HistoricalDecision(input,new Date(expiry-1));
 const after=evaluateUlcT10HistoricalDecision(input,new Date(expiry));
 assert.equal(before.gates.providerEvidence.status,"verified");
 assert.equal(after.gates.softwareContract.status,"verified");
 assert.equal(after.gates.operatorDeclaration.status,"verified");
 assert.equal(after.gates.providerEvidence.status,"blocked");
 assert.deepEqual(after.gates.providerEvidence.reasonCodes,["EVIDENCE_EXPIRED"]);
 assert.deepEqual(after.openChecks,["provider:cloudflare","provider:neon-postgresql","provider:data-flows","provider:dataRegion","provider:dpa","provider:encryption","provider:subprocessors"]);
 assert.equal(after.prerequisitesVerifiedAtEvaluationTime,false);
 for(const result of [before,after]){
   assert.equal(result.readyForOperatorReview,false);
   assert.equal(result.deploymentAuthorized,false);
   assert.equal(result.personalDataActivationAuthorized,false);
 }
});
