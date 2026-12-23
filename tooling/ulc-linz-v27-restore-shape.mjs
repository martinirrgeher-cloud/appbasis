// Keep the historical tooling import stable. The runtime and K2 use the
// identical catalog fingerprint, not independently maintained SQL copies.
export {ULC_V27_CATALOG_FINGERPRINT_SQL,ULC_V27_EXPECTED_FINGERPRINT,
  ULC_V27_RESTORE_STRUCTURE_SQL,ULC_V27_RUNTIME_PROBE_SQL,V26_TABLE_COUNT,V27_TABLE_COUNT}
  from "../apps/ulc-linz/worker/v27-schema-contract.ts";
