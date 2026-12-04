/**
 * Organization-bound, current trainer-group scope for the documentation UI
 * and all direct HTTP subject reads/writes. This is not a substitute for the
 * in-transaction actor+subject write fence.
 */
export interface UlcDocumentationGroupSql {
  unsafe(
    query: string,
    parameters?: Array<string | number | boolean | null>,
  ): PromiseLike<readonly Record<string, unknown>[]>;
}

export interface UlcDocumentationGroup {
  readonly id: string;
  readonly name: string;
  readonly shortName: string | null;
}

export interface UlcDocumentationGroupRoster {
  readonly groups: readonly UlcDocumentationGroup[];
  readonly memberships: readonly Readonly<{ subjectId: string; groupId: string }>[];
  readonly groupRequired: boolean;
}

export interface UlcDocumentationGroupScope {
  listVisible(organizationId: string, actorId: string): Promise<UlcDocumentationGroupRoster | null>;
  canAccessSubject(
    organizationId: string,
    actorId: string,
    subjectId: string,
    sessionDate: string,
  ): Promise<boolean>;
}

type Actor = Readonly<{ role: "admin" | "functionary" | "trainer" | "athlete"; subjectId: string }>;

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 ||
      value.length > 200 || value.trim() !== value) {
    throw new Error("Invalid documentation group scope data.");
  }
  return value;
}

function readActor(row: readonly Record<string, unknown>[]): Actor | null {
  if (row.length !== 1 || !row[0]) return null;
  const role = row[0].source_role;
  if (role !== "admin" && role !== "trainer" &&
      role !== "functionary" && role !== "athlete") return null;
  return { role, subjectId: role === "trainer" || role === "athlete"
    ? requiredString(row[0].subject_id) : "" };
}

export function createUlcDocumentationGroupScope(
  sql: UlcDocumentationGroupSql,
): UlcDocumentationGroupScope {
  async function actor(organizationId: string, actorId: string): Promise<Actor | null> {
    return readActor(await sql.unsafe(
      `SELECT source_role, subject_id FROM ulc_linz_membership
       WHERE organization_id = $1 AND identity_id = $2
         AND active = true AND ended_at IS NULL`,
      [organizationId, actorId],
    ));
  }

  return Object.freeze({
    async listVisible(organizationId: string, actorId: string) {
      const current = await actor(organizationId, actorId);
      if (current === null) return null;
      if (current.role === "athlete") {
        return Object.freeze({ groups: [], memberships: [], groupRequired: false });
      }
      const groupRows = await sql.unsafe(
        `SELECT g.id, g.name, g.short_name
         FROM appbasis_training_group AS g
         WHERE g.organization_id = $1 AND g.is_active = true
           AND ($2 <> 'trainer' OR EXISTS (
             SELECT 1 FROM appbasis_trainer_group_membership AS tg
             JOIN appbasis_trainer AS trainer
               ON trainer.organization_id = tg.organization_id
              AND trainer.id = tg.trainer_id AND trainer.is_active = true
             WHERE tg.organization_id = g.organization_id
               AND tg.group_id = g.id AND tg.trainer_id = $3
           ))
         ORDER BY g.name ASC, g.id ASC`,
        [organizationId, current.role, current.subjectId],
      );
      const groups = groupRows.map(row => Object.freeze({
        id: requiredString(row.id),
        name: requiredString(row.name),
        shortName: row.short_name === null ? null : requiredString(row.short_name),
      }));
      const membershipRows = await sql.unsafe(
        `SELECT ag.athlete_id, ag.group_id
         FROM appbasis_athlete_group_membership AS ag
         JOIN appbasis_athlete AS athlete
           ON athlete.organization_id = ag.organization_id
          AND athlete.id = ag.athlete_id AND athlete.is_active = true
         JOIN appbasis_training_group AS g
           ON g.id = ag.group_id AND g.organization_id = ag.organization_id
          AND g.is_active = true
         WHERE ag.organization_id = $1
           AND ag.started_on <= CURRENT_DATE
           AND (ag.ended_on IS NULL OR ag.ended_on >= CURRENT_DATE)
           AND ($2 <> 'trainer' OR EXISTS (
             SELECT 1 FROM appbasis_trainer_group_membership AS tg
             JOIN appbasis_trainer AS trainer
               ON trainer.organization_id = tg.organization_id
              AND trainer.id = tg.trainer_id AND trainer.is_active = true
             WHERE tg.organization_id = ag.organization_id
               AND tg.group_id = ag.group_id AND tg.trainer_id = $3
           ))
         ORDER BY ag.group_id, ag.athlete_id`,
        [organizationId, current.role, current.subjectId],
      );
      return Object.freeze({
        groups: Object.freeze(groups),
        memberships: Object.freeze(membershipRows.map(row => Object.freeze({
          subjectId: requiredString(row.athlete_id),
          groupId: requiredString(row.group_id),
        }))),
        groupRequired: current.role === "trainer",
      });
    },

    async canAccessSubject(organizationId: string, actorId: string, subjectId: string, sessionDate: string) {
      const current = await actor(organizationId, actorId);
      if (current === null) return false;
      if (current.role === "athlete") return current.subjectId === subjectId;
      if (current.role !== "trainer") return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) return false;
      const rows = await sql.unsafe(
        `SELECT ag.athlete_id FROM appbasis_athlete_group_membership AS ag
         JOIN appbasis_athlete AS athlete
           ON athlete.organization_id = ag.organization_id
          AND athlete.id = ag.athlete_id AND athlete.is_active = true
         JOIN appbasis_training_group AS g
           ON g.id = ag.group_id AND g.organization_id = ag.organization_id
          AND g.is_active = true
         JOIN appbasis_trainer_group_membership AS tg
           ON tg.organization_id = ag.organization_id
          AND tg.group_id = ag.group_id AND tg.trainer_id = $3
         JOIN appbasis_trainer AS trainer
           ON trainer.organization_id = tg.organization_id
          AND trainer.id = tg.trainer_id AND trainer.is_active = true
         WHERE ag.organization_id = $1 AND ag.athlete_id = $2
           -- A trainer may only operate on *currently* assigned athletes;
           -- the day parameter is validated, but does not expand permissions.
           AND ag.started_on <= CURRENT_DATE
           AND (ag.ended_on IS NULL OR ag.ended_on >= CURRENT_DATE)
         LIMIT 1`,
        [organizationId, subjectId, current.subjectId],
      );
      return rows.length === 1 && rows[0]?.athlete_id === subjectId;
    },
  });
}
