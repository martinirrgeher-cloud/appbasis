import { parseAthleteScopeAssignment, type AthleteScopeAssignment, type AthleteScopedModule } from "./athlete-module-scope";
import { UlcLinzAuthorizationDeniedError } from "./authorization";

/** Internal SQL fragment for appbasis_athlete alias `a`, never HTTP input.
 * The caller must resolve and authorize the persisted assignment and capability
 * in the same transaction/snapshot as the query. This fragment does not grant
 * capabilities and must not be used by itself for mutations.
 * It rechecks active membership and subject/group relationships at query time.
 * Explicit scope is mandatory, including for whole-organization access.
 */
export function athleteSubjectScopeSql(
  rawAssignment: AthleteScopeAssignment,
  expectedModule: AthleteScopedModule,
  organizationId: string,
  firstParameter: number,
): Readonly<{ predicate: string; parameters: string[] }> {
  const assignment = parseAthleteScopeAssignment(rawAssignment);
  if (assignment.organizationId !== organizationId || assignment.moduleKey !== expectedModule ||
      !Number.isSafeInteger(firstParameter) || firstParameter < 1 || firstParameter > 1000) {
    throw new UlcLinzAuthorizationDeniedError();
  }
  const identity = `$${firstParameter}`;
  const parameters = [assignment.identityId];
  const membership = `a.is_active=true AND EXISTS (
    SELECT 1 FROM ulc_linz_membership actor
    WHERE actor.organization_id=a.organization_id AND actor.identity_id=${identity}
      AND actor.source_role IN ('athlete','trainer') AND actor.active=true AND actor.ended_at IS NULL
  )`;
  let relation: string;
  switch (assignment.scope.kind) {
    case "own":
      relation = `EXISTS (SELECT 1 FROM ulc_linz_subject_scope rel
        JOIN ulc_linz_membership owner ON owner.identity_id=rel.identity_id
          AND owner.organization_id=rel.organization_id AND owner.subject_id=rel.subject_id
        WHERE rel.identity_id=${identity} AND rel.organization_id=a.organization_id
          AND rel.subject_id=a.id AND rel.relation_type='self' AND owner.source_role='athlete')`;
      break;
    case "groups": {
      const groups = `$${firstParameter + 1}`;
      parameters.push(JSON.stringify(assignment.scope.groupIds));
      relation = `EXISTS (SELECT 1 FROM appbasis_athlete_group_membership ag
        JOIN appbasis_training_group g ON g.id=ag.group_id AND g.organization_id=ag.organization_id
        WHERE ag.organization_id=a.organization_id AND ag.athlete_id=a.id AND g.is_active=true
          AND ag.group_id IN (SELECT jsonb_array_elements_text(${groups}::jsonb))
          AND ag.started_on <= (now() AT TIME ZONE 'Europe/Vienna')::date
          AND (ag.ended_on IS NULL OR ag.ended_on >= (now() AT TIME ZONE 'Europe/Vienna')::date))`;
      break;
    }
    case "organization":
      relation = "true";
      break;
    default:
      throw new UlcLinzAuthorizationDeniedError();
  }
  return Object.freeze({ predicate: `(${membership} AND ${relation})`, parameters });
}
