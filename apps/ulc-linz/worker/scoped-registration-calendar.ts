import {
  PostgresUlcRegistrationCalendarRepository,
  type UlcRegistrationCalendarSqlClient,
} from "./registration-calendar-postgres";
import {
  assertUlcLiveTrainingWriterActor,
  UlcTrainingActorWriteBlockedError,
} from "./training-session-write-actor";
import { IRG_GROUP_ID } from "./self-registration-access";
import type {UlcLinzCurrentIdentity} from "./authorization";
import {UlcLinzAuthorizationDeniedError} from "./authorization";
import {AthleteVideoAccessError} from "./athlete-videolab-access";
import {resolveBoundUnifiedModuleAccess,assertBoundUnifiedTarget} from "./athlete-module-delegation-postgres";
import {V28_RELATION_PRESENT_SQL} from "./v28-schema-contract";

type ModuleId = "kindertraining" | "u12" | "u14" | "irrgeher";
type ExceptionWrite = { expectedRevision: number | null; kind: "extra" | "cancelled" | null };
type CalendarGroup = { id: string; name: string; moduleId: ModuleId };

function denied(): never {
  throw new UlcTrainingActorWriteBlockedError();
}

/** AP18: A separate exception-only authority, never a masterdata grant.
 * Scope proof and the exception CAS share the same transaction. The supplied
 * identity MUST come from the trusted, application-authorized HTTP session.
 */
export class PostgresUlcScopedRegistrationCalendar {
  constructor(private readonly sql: UlcRegistrationCalendarSqlClient) {}

  private async organization(sql: UlcRegistrationCalendarSqlClient, identityId: string, unifiedCaller=false) {
    const rows = await sql.unsafe(
      `SELECT organization_id FROM ulc_linz_membership
       WHERE identity_id = $1 AND active AND ended_at IS NULL
         AND source_role IN ('trainer', 'admin'${unifiedCaller?", 'athlete'":""})`, [identityId],
    );
    const org = rows[0]?.organization_id;
    if (rows.length !== 1 || typeof org !== "string" || !org) denied();
    return org;
  }

  private async withGroup<T>(
    identityId: string, groupId: string, write: boolean,
    run: (calendar: PostgresUlcRegistrationCalendarRepository, org: string, group: CalendarGroup) => Promise<T>,
    caller?:UlcLinzCurrentIdentity,
  ): Promise<T> {
    const client = this.sql as UlcRegistrationCalendarSqlClient & {
      begin?: <R>(run: (tx: UlcRegistrationCalendarSqlClient) => Promise<R>) => Promise<R>;
    };
    if (typeof client.begin !== "function") denied();
    return client.begin(async (tx) => {
      const org = await this.organization(tx, identityId,!!caller);
      // Resolve the concrete module server-side, not from the URL or body.
      const mappings = await tx.unsafe(
        `SELECT module_id FROM ulc_linz_training_module_group
         WHERE organization_id = $1 AND group_id = $2`, [org, groupId],
      );
      const mapped = mappings[0]?.module_id;
      const moduleId: ModuleId = groupId === IRG_GROUP_ID
        ? "irrgeher"
        : mappings.length === 1 && (mapped === "kindertraining" || mapped === "u12" || mapped === "u14")
          ? mapped : denied();
      if (moduleId === "irrgeher" && mappings.length !== 0) denied();

      let unified=false;
      if(caller){
        if(caller.identity.identityId!==identityId||caller.access!=="full")denied();
        const roles=await tx.unsafe("SELECT source_role FROM ulc_linz_membership WHERE identity_id=$1 AND organization_id=$2 AND active AND ended_at IS NULL",[identityId,org]);
        if(roles.length!==1)denied();
        if(roles[0]?.source_role==="trainer"||roles[0]?.source_role==="athlete"){
          const schema=await tx.unsafe(V28_RELATION_PRESENT_SQL);
          if(schema.length!==1||typeof schema[0]?.present!=="boolean")denied();
          if(schema[0].present){
            try{
              const assignment=await resolveBoundUnifiedModuleAccess(tx,caller,org,moduleId,"edit",write);
              await assertBoundUnifiedTarget(tx,assignment,{kind:"group",groupId});
              unified=true;
            }catch(error){if(error instanceof UlcLinzAuthorizationDeniedError||error instanceof AthleteVideoAccessError)denied();throw error;}
          }else if(roles[0]?.source_role==="athlete")denied();
        }
      }
      if(!unified)await assertUlcLiveTrainingWriterActor(tx, {
        organizationId: org, groupId, authenticatedIdentityId: identityId,
        moduleId: moduleId === "irrgeher" ? "kindertraining" : moduleId,
        ...(moduleId === "irrgeher" ? { irrgeherRegistration: true, requireIrrgeherPermissions: true } as const : {}),
      });
      // Same lock order as the canonical training actor/attendance guard;
      // acquire the final group lock directly (no SHARE-to-UPDATE upgrade).
      const groups = await tx.unsafe(
        `SELECT id, name, attendance_mode FROM appbasis_training_group
         WHERE organization_id = $1 AND id = $2 AND is_active
         FOR ${write ? "UPDATE" : "SHARE"}`, [org, groupId],
      );
      const row = groups[0];
      if (groups.length !== 1 || row?.id !== groupId || typeof row.name !== "string" ||
          row.attendance_mode !== (moduleId === "irrgeher" ? "self_registration" : "trainer_roll_call")) denied();
      // Re-read and lock the existing canonical mapping after actor and group
      // proof. A moved or deleted mapping cannot pass with stale permissions.
      const current = await tx.unsafe(
        `SELECT module_id FROM ulc_linz_training_module_group
         WHERE organization_id = $1 AND group_id = $2 FOR SHARE`, [org, groupId],
      );
      if (moduleId === "irrgeher"
          ? current.length !== 0
          : current.length !== 1 || current[0]?.module_id !== moduleId) denied();
      return run(new PostgresUlcRegistrationCalendarRepository(tx), org,
        { id: groupId, name: row.name, moduleId });
    });
  }

  async listGroups(identityId: string,caller?:UlcLinzCurrentIdentity): Promise<CalendarGroup[]> {
    const org = await this.organization(this.sql, identityId,!!caller);
    // There are at most three canonical mappings and the Irrgeher group.
    // These are candidate IDs only: every returned group is independently
    // checked under the same current authority as a read/write.
    const candidates = await this.sql.unsafe(
      `SELECT group_id FROM ulc_linz_training_module_group WHERE organization_id = $1
       UNION SELECT $2::text AS group_id ORDER BY group_id`, [org, IRG_GROUP_ID],
    );
    const result: CalendarGroup[] = [];
    for (const candidate of candidates) {
      if (typeof candidate.group_id !== "string") denied();
      try {
        result.push(await this.withGroup(identityId, candidate.group_id, false,
          async (_calendar, liveOrg, group) => liveOrg === org ? group : denied(),caller));
      } catch (error) {
        if (!(error instanceof UlcTrainingActorWriteBlockedError)) throw error;
      }
    }
    return result;
  }

  async readException(identityId: string, groupId: string, date: string,caller?:UlcLinzCurrentIdentity) {
    return this.withGroup(identityId, groupId, false, async (calendar, org) =>
      calendar.readException(org, groupId, date),caller);
  }

  async writeException(identityId: string, groupId: string, date: string, input: ExceptionWrite,caller?:UlcLinzCurrentIdentity) {
    return this.withGroup(identityId, groupId, true, async (calendar, org) =>
      calendar.writeException(org, groupId, date, input.expectedRevision, input.kind),caller);
  }
}
