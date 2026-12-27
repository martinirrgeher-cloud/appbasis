// Current provider-evidence admission for the running ULC application.
// Source receipts are not independently authenticated contracts, live traffic,
// a legal approval or a release authorization. No network or provider writes.
import {inspectUlcProductionEvidence} from "./ulc-linz-m5-provider-receipt-validation.mjs";

export const ULC_PROVIDER_INVENTORY_PATH = "apps/ulc-linz/privacy/m5-provider-compliance-inventory.json";
const PROVIDERS = ["cloudflare", "neon-postgresql"];
const DOMAINS = ["dataRegion", "dpa", "encryption", "subprocessors"];
const FLOWS = [
  ["ulc-linz-user","cloudflare","application-request-processing","t11-first-live",["cloudflare"]],
  ["cloudflare","neon-postgresql","application-persistence","t11-first-live",PROVIDERS],
  ["cloudflare","neon-postgresql","security-log-persistence","t11-first-live",PROVIDERS],
  ["appbasis-control-plane","cloudflare","provider-evidence-read","out-of-app-runtime-read-only-source",["cloudflare"]],
  ["appbasis-control-plane","neon-postgresql","provider-evidence-read","out-of-app-runtime-read-only-source",["neon-postgresql"]],
  ["neon-postgresql","neon-postgresql","managed-backup-recovery","quarantine-no-promotion",["neon-postgresql"]],
];
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const keysEqual = (items, expected) => items.length === expected.length &&
  new Set(items).size === expected.length && expected.every(x => items.includes(x));
const flowKey = f => JSON.stringify([f?.from,f?.to,f?.purpose]);

// Explicit clock is available ONLY for read-only deterministic regression.
// This function returns diagnostics, never permission to deploy.
export function evaluateUlcProviderAdmissionEvidence(inventory, asOf) {
  const checks=[];
  const add=(id,reasons=[])=>checks.push(Object.freeze({
    id,status:reasons.length?"blocked":"verified",reasonCodes:Object.freeze([...new Set(reasons)].sort()),
  }));
  const validClock=asOf instanceof Date && Number.isFinite(asOf.getTime());
  const clock=validClock?new Date(asOf.getTime()):new Date(NaN);
  const scope=Array.isArray(inventory?.providerScope)?inventory.providerScope:[];
  const flowList=Array.isArray(inventory?.dataFlows)?inventory.dataFlows:[];
  const policy=inventory?.freshnessPolicy;
  const m5=inventory?.m5;
  add("inventory:scope",[
    ...(!validClock?["INVALID_CLOCK"]:[]),
    ...(!record(inventory)||inventory.schemaVersion!==1||inventory.application!=="ulc-linz"||
       !keysEqual(scope.map(p=>p?.id),PROVIDERS)||
       !keysEqual(flowList.map(flowKey),FLOWS.map(([from,to,purpose])=>flowKey({from,to,purpose})))||
       !record(inventory.productionEvidence)||!keysEqual(Object.keys(inventory.productionEvidence),DOMAINS)
      ?["INVENTORY_SCOPE_MISMATCH"]:[]),
    ...(policy?.observedAtRequired!==true||policy?.documentOrConfigurationReferenceRequired!==true||
       policy?.appEnvironmentBindingRequired!==true||policy?.validUntilOrReviewAtRequired!==true||
       policy?.staleEvidence!=="fail-closed"||
       m5?.providerScope!=="cloudflare-and-neon-postgresql-only"||
       m5?.unknownProvider!=="fail-closed"||m5?.missingEvidence!=="fail-closed"||
       m5?.foreignEnvironmentEvidence!=="fail-closed"||m5?.baselineIsProductionEvidence!==false
      ?["FAIL_CLOSED_POLICY_MISMATCH"]:[]),
  ]);
  const bindings=new Map();
  for(const id of PROVIDERS){
    const provider=scope.find(p=>p?.id===id);
    const receipts=provider?.evidence;
    const evidence=inspectUlcProductionEvidence(receipts,clock);
    const refs=new Set(Array.isArray(receipts)?receipts.filter(record).map(r=>r.accountBindingReference):[]);
    // Invalid receipts cannot establish an account-binding set.
    bindings.set(id,evidence.status==="verified"?refs:new Set());
    add("provider:"+id,[
      ...(provider?.appSpecificProductionEvidence==="verified"?[]:["EVIDENCE_NOT_DECLARED"]),
      ...evidence.reasonCodes,
    ]);
  }
  const overlap=[...bindings.get(PROVIDERS[0])].some(ref=>bindings.get(PROVIDERS[1]).has(ref));
  add("inventory:account-binding",overlap?["AMBIGUOUS_PROVIDER_BINDING"]:[]);
  function boundEvidence(receipts, required) {
    const result=inspectUlcProductionEvidence(receipts,clock);
    if(result.status!=="verified")return result.reasonCodes;
    const refs=new Set(receipts.map(r=>r.accountBindingReference));
    const accepted=new Set(required.flatMap(id=>[...bindings.get(id)]));
    if(overlap||[...refs].some(ref=>!accepted.has(ref))||
       required.some(id=>![...bindings.get(id)].some(ref=>refs.has(ref))))
      return ["ACCOUNT_COVERAGE_MISMATCH"];
    return [];
  }
  for(const key of DOMAINS) {
    add("provider:"+key,[
      ...(m5?.[key]==="verified"?[]:["EVIDENCE_NOT_DECLARED"]),
      ...boundEvidence(inventory?.productionEvidence?.[key],PROVIDERS),
    ]);
  }
  // Existing six paths/dispositions define the reviewed scope, not an
  // assertion of live traffic. The operator's separate runtime checks remain.
  const flowReasons=[];
  for(const [from,to,purpose,disposition,required] of FLOWS){
    const flow=flowList.find(x=>flowKey(x)===flowKey({from,to,purpose}));
    const pre=flow?.predeployment;
    if(!flow||!["open","verified"].includes(flow.evidenceStatus)||
       pre?.evidenceStatus!=="verified"||pre?.operationalDisposition!==disposition||
       typeof pre?.scope!=="string"||pre.scope.length<20){
      flowReasons.push("FLOW_CONTRACT_MISMATCH");continue;
    }
    flowReasons.push(...boundEvidence(pre.evidence,required));
    if(flow.evidenceStatus==="verified")flowReasons.push(...boundEvidence(flow.evidence,required));
  }
  add("provider:data-flows",flowReasons);
  const blocked=checks.filter(c=>c.status==="blocked");
  return Object.freeze({
    status:blocked.length?"blocked":"verified",
    evaluatedAt:validClock?clock.toISOString():null,
    checks:Object.freeze(checks),
    openCheckIds:Object.freeze(blocked.map(c=>c.id)),
    reasonCodes:Object.freeze([...new Set(blocked.flatMap(c=>c.reasonCodes))].sort()),
    releaseAuthorized:false,
    liveTrafficVerified:false,
  });
}

// Mandatory boundary function: no time override, no operator/approval bypass.
// Only immutable reviewed source supplied by the existing release runner.
export function requireCurrentUlcProviderAdmissionEvidence(inventoryText) {
  let inventory;
  try { inventory=JSON.parse(inventoryText); }
  catch { throw Error("PROVIDER EVIDENCE STOP: INVALID_INVENTORY_JSON"); }
  const outcome=evaluateUlcProviderAdmissionEvidence(inventory,new Date());
  if(outcome.status!=="verified")
    throw Error("PROVIDER EVIDENCE STOP: "+outcome.openCheckIds.join(",")+" ["+outcome.reasonCodes.join(",")+"]");
  return outcome;
}
