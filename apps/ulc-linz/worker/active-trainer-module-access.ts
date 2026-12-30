import type { UlcLinzMembershipResolver } from "./authorization";
import type { UlcLinzSqlClient } from "./scope-persistence";

/** One authoritative, tenant-bound active-trainer predicate. On a
 * transaction-bound path the caller can hold the trainer row through commit.
 * Legacy capability checks use the same predicate without changing their
 * existing transaction model. No session or grant can substitute for it. */
export async function activeTrainerSubject(
  sql: UlcLinzSqlClient, identityId: string, organizationId: string, lock = false,
): Promise<boolean> {
  const trainers = await sql.unsafe(`SELECT t.id FROM public.ulc_linz_membership m
      JOIN public.appbasis_trainer t ON t.id=m.subject_id AND t.organization_id=m.organization_id
      WHERE m.identity_id=$1 AND m.organization_id=$2 AND m.source_role='trainer'
      AND m.active AND m.ended_at IS NULL AND t.is_active=true
      ${lock ? "FOR SHARE OF t" : ""}`, [identityId, organizationId]);
  const subject = trainers[0]?.id;
  return trainers.length === 1 && typeof subject === "string" &&
    subject.length > 0 && subject.length <= 200 && subject.trim() === subject &&
    !/[\x00-\x1f\x7f]/.test(subject);
}

/** Apply to ALL production module membership consumers, without changing
 * the historically pinned lifecycle persistence or its retention semantics. */
export function withActiveTrainerMembership(
  sql: UlcLinzSqlClient, base: UlcLinzMembershipResolver,
): UlcLinzMembershipResolver {
  return Object.freeze({
    async resolveMembership(input: { identityId: string; organizationId: string }) {
      const membership = await base.resolveMembership(input);
      if (membership?.sourceRole !== "trainer" || membership.active !== true) return membership;
      if (membership.organizationId !== input.organizationId ||
          !await activeTrainerSubject(sql, input.identityId, input.organizationId)) {
        return Object.freeze({ ...membership, active: false });
      }
      return membership;
    },
  });
}
