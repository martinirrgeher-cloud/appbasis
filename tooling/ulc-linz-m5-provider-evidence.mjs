// Source-only receipt validation. No provider calls; no approvals.
// Structural validity must never be treated as current evidence.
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
function inspectReceiptRecords(receipts, asOf) {
  if (!Array.isArray(receipts) || receipts.length === 0) return ["MISSING_EVIDENCE"];
  const reasons = [];
  for (const receipt of receipts) {
    if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
      reasons.push("INVALID_RECEIPT"); continue;
    }
    if (receipt.appEnvironment !== "ulc-linz-production" ||
        !validHttpsDocumentReference(receipt.reference) ||
        !validHttpsDocumentReference(receipt.accountBindingReference)) {
      reasons.push("INVALID_ACCOUNT_BINDING");
    }
    if (!validCanonicalUtc(receipt.observedAt) || !validCanonicalUtc(receipt.validUntilOrReviewAt)) {
      reasons.push("INVALID_RECEIPT_TIME"); continue;
    }
    const observed = Date.parse(receipt.observedAt);
    const validUntil = Date.parse(receipt.validUntilOrReviewAt);
    if (validUntil <= observed) reasons.push("INVALID_RECEIPT_TIME");
    else if (asOf !== undefined && observed > asOf) reasons.push("EVIDENCE_NOT_YET_VALID");
    else if (asOf !== undefined && validUntil <= asOf) reasons.push("EVIDENCE_EXPIRED");
  }
  return reasons;
}

function uniqueReasons(reasons) {
  return Object.freeze([...new Set(reasons)].sort());
}

// Only checks the receipt format, binding and ordered validity interval.
// In particular an expired receipt can be well-formed, never current.
export function inspectUlcProductionEvidenceStructure(receipts) {
  const reasonCodes = uniqueReasons(inspectReceiptRecords(receipts, undefined));
  return Object.freeze({status: reasonCodes.length ? "malformed" : "well-formed", reasonCodes});
}

export function inspectUlcProductionEvidence(receipts, now = new Date()) {
  const reasonCodes = uniqueReasons(
    !(now instanceof Date) || !Number.isFinite(now.getTime())
      ? ["INVALID_CLOCK"] : inspectReceiptRecords(receipts, now.getTime())
  );
  return Object.freeze({status: reasonCodes.length ? "blocked" : "verified", reasonCodes});
}
