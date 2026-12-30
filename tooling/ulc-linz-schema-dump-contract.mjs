import { createHash } from "node:crypto";

export const SCHEMA_DUMP_CONTRACT_FORMAT = "pg-dump-schema-ddl-v1";

// Only remove pg_dump's generated outer psql restriction key. Do not
// interpret SQL, remove comments globally, reorder objects or normalize ACLs.
// The caller must capture trusted, complete dumps with the same tool version
// and options against a stable schema. This is not a dump provenance check.
export function normalizeSchemaDump(dump) {
  if (typeof dump !== "string" && !(dump instanceof Uint8Array)) {
    throw new TypeError("Expected UTF-8 pg_dump output");
  }
  const input = typeof dump === "string" ? dump : new TextDecoder("utf-8", { fatal: true }).decode(dump);
  const lines = input.split("\n");
  const first = lines.findIndex(line => line !== "" && !line.startsWith("--"));
  let last = lines.length - 1;
  while (last >= 0 && lines[last] === "") last--;
  const start = /^\\restrict ([A-Za-z0-9]+)$/.exec(lines[first] ?? "");
  const end = /^\\unrestrict ([A-Za-z0-9]+)$/.exec(lines[last] ?? "");
  if (!start || !end || start[1] !== end[1] || first >= last ||
      !lines.slice(0, first + 4).includes("-- PostgreSQL database dump") ||
      !lines.slice(last - 5, last).includes("-- PostgreSQL database dump complete")) {
    throw new Error("Unsupported or incomplete pg_dump restriction envelope");
  }
  lines[first] = "\\restrict GENERATED_KEY";
  lines[last] = "\\unrestrict GENERATED_KEY";
  return lines.join("\n");
}

const digest = dump => createHash("sha256").update(normalizeSchemaDump(dump), "utf8").digest("hex");

export function buildSchemaDumpContract({ shapeDump, ownerAclDump }) {
  return Object.freeze({
    format: SCHEMA_DUMP_CONTRACT_FORMAT,
    shapeSha256: digest(shapeDump),
    ownerAclDdlSha256: digest(ownerAclDump),
  });
}

const isSha256 = value => typeof value === "string" && value.length === 64 && /^[a-f0-9]{64}$/.test(value);

function assertContract(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      value.format !== SCHEMA_DUMP_CONTRACT_FORMAT ||
      !isSha256(value.shapeSha256) ||
      !isSha256(value.ownerAclDdlSha256)) {
    throw new Error("Invalid schema dump contract");
  }
}

export function compareSchemaDumpContracts(expected, observed) {
  assertContract(expected);
  assertContract(observed);
  return Object.freeze({
    format: SCHEMA_DUMP_CONTRACT_FORMAT,
    shapeMatched: expected.shapeSha256 === observed.shapeSha256,
    ownerAclDdlMatched: expected.ownerAclDdlSha256 === observed.ownerAclDdlSha256,
    allowsRelease: false,
  });
}
