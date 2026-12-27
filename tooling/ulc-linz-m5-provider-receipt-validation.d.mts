export function inspectUlcProductionEvidenceStructure(receipts: unknown): Readonly<{
  status: "well-formed" | "malformed";
  reasonCodes: readonly string[];
}>;
export function inspectUlcProductionEvidence(receipts: unknown, now?: Date): Readonly<{
  status: "verified" | "blocked";
  reasonCodes: readonly string[];
}>;
