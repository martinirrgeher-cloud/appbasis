import type { Grant, Measurement, Sources, Transaction } from "./timinglab";

export interface TimingSql {
  unsafe(query: string, parameters: (string | number)[]): PromiseLike<readonly Record<string,unknown>[]>;
}

// Bind both sources and storage to the SAME serializable transaction. No
// provider connection, role, access policy or migration is installed here.
export function timingTransaction(sql: TimingSql, sources: Sources): Transaction {
  return {
    videoLabStatisticsAccess: sources.videoLabStatisticsAccess,
    resolve: b => sources.resolve(b),
    readOrganizationSnapshot: org => sources.readOrganizationSnapshot(org),
    listCatalog: org => sources.listCatalog(org),
    async link(hash,grant) {
      const {identityId,sessionHash,expires,...context} = grant;
      await sql.unsafe(`INSERT INTO ulc_linz_timing_grant
        (digest,identity_id,session_hash,expires_ms,context) VALUES ($1,$2,$3,$4,$5::jsonb)`,
        [hash,identityId,sessionHash,expires,JSON.stringify(context)]);
    },
    async grant(hash) {
      const [row] = await sql.unsafe(`SELECT identity_id,session_hash,expires_ms,context
        FROM ulc_linz_timing_grant WHERE digest=$1 FOR UPDATE`,[hash]);
      if (!row) return null;
      return {...row.context as Grant,identityId:String(row.identity_id),
        sessionHash:String(row.session_hash),expires:Number(row.expires_ms)};
    },
    async revoke(binding) {
      await sql.unsafe(`DELETE FROM ulc_linz_timing_grant
        WHERE (identity_id=$1 AND session_hash=$2) OR expires_ms <= $3`,
        [binding.identityId,binding.sessionHash,Date.now()]);
    },
    async find(org,id) {
      const [row] = await sql.unsafe(`SELECT measurement FROM ulc_linz_timing_attempt
        WHERE organization_id=$1 AND attempt_id=$2 FOR UPDATE`,[org,id]);
      return !row ? null : row.measurement === null ? "deleted" : row.measurement as Measurement;
    },
    async insert(value) {
      await sql.unsafe(`INSERT INTO ulc_linz_timing_attempt
        (organization_id,attempt_id,measurement) VALUES ($1,$2,$3::jsonb)`,
        [value.organizationId,value.id,JSON.stringify(value)]);
    },
    async list(org,groups,athletes,from,to) {
      const rows = await sql.unsafe(`SELECT measurement FROM ulc_linz_timing_attempt
        WHERE organization_id=$1 AND measurement IS NOT NULL
        AND measurement->>'groupId' IN (SELECT jsonb_array_elements_text($2::jsonb))
        AND measurement->>'athleteId' IN (SELECT jsonb_array_elements_text($3::jsonb))
        AND measurement->>'date' BETWEEN $4 AND $5
        ORDER BY measurement->>'date' DESC,attempt_id LIMIT 2001`,
        [org,JSON.stringify(groups),JSON.stringify(athletes),from,to]);
      if (rows.length > 2000) throw Error("Narrow statistics range");
      return rows.map(row => row.measurement as Measurement);
    },
    async remove(org,id) {
      await sql.unsafe(`UPDATE ulc_linz_timing_attempt SET measurement=NULL
        WHERE organization_id=$1 AND attempt_id=$2`,[org,id]);
    },
  };
}

// Hook for the future approved athlete-erasure transaction. Not installed
// in the live erasure workflow by this source-only proposal.
export async function eraseTimingAthlete(sql: TimingSql, org: string, athlete: string) {
  await sql.unsafe(`UPDATE ulc_linz_timing_attempt SET measurement=NULL
    WHERE organization_id=$1 AND measurement->>'athleteId'=$2`,[org,athlete]);
}
