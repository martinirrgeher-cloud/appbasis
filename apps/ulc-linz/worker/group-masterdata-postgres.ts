/**
 * AP14: role-derived, group-bounded person operations.
 * This is intentionally separate from organization-wide athletes:edit and
 * identity/account administration. Every operation resolves scope again
 * inside the same transaction as the affected person/membership.
 */
import {
  PostgresAthleteMasterdataRepository,
  type AthleteMasterdataPostgresClient,
  type AthleteMasterdataSnapshot,
  type AthleteContactInput,
  type CreateAthleteInput,
  type CreateTrainerInput,
  type UpdateAthleteInput,
  type UpdateTrainerInput,
} from "@appbasis/athletes";
import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity } from "./authorization";
import { createUlcAthleteGroupAssignment, endUlcAthleteGroupAssignment } from "./athlete-group-assignment-postgres";
import { recordAp15PersonCreation } from "./ap15-review-postgres";

interface TransactionSql extends AthleteMasterdataPostgresClient {
  begin<T>(callback: (tx: AthleteMasterdataPostgresClient) => Promise<T>): Promise<T>;
}
export interface UlcGroupMasterdataScope {
  readonly organizationId: string;
  readonly trainerId: string;
  readonly groupIds: readonly string[];
  readonly today: string;
}
const denied = (): never => { throw new UlcLinzAuthorizationDeniedError(); };
function validId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200 && value.trim() === value;
}
function checkedId(value: unknown): string {
  if (!validId(value)) return denied();
  return value;
}
export function assertOwnMasterdataGroup(scope: UlcGroupMasterdataScope, groupId: unknown): string {
  const id = checkedId(groupId);
  if (!scope.groupIds.includes(id)) return denied();
  return id;
}
export function filterGroupMasterdata(snapshot: AthleteMasterdataSnapshot, scope: UlcGroupMasterdataScope): AthleteMasterdataSnapshot {
  const own = new Set(scope.groupIds);
  const groups = snapshot.trainingGroups.filter(g => g.organizationId === scope.organizationId && g.isActive && own.has(g.id));
  const groupIds = new Set(groups.map(g => g.id));
  const activeAthleteMemberships = snapshot.athleteGroupMemberships.filter(m =>
    m.organizationId === scope.organizationId && groupIds.has(m.groupId) &&
    m.startedOn <= scope.today && (m.endedOn === null || m.endedOn >= scope.today));
  const trainerMemberships = snapshot.trainerGroupMemberships.filter(m =>
    m.organizationId === scope.organizationId && groupIds.has(m.groupId));
  const athleteIds = new Set(activeAthleteMemberships.map(m => m.athleteId));
  const trainerIds = new Set(trainerMemberships.map(m => m.trainerId));
  const athletes = snapshot.athletes.filter(a => a.organizationId === scope.organizationId && a.isActive && athleteIds.has(a.id));
  const trainers = snapshot.trainers.filter(t => t.organizationId === scope.organizationId && t.isActive && trainerIds.has(t.id));
  const visibleAthletes = new Set(athletes.map(a => a.id));
  const visibleTrainers = new Set(trainers.map(t => t.id));
  return {
    trainingGroups: groups,
    athletes,
    trainers,
    athleteContacts: snapshot.athleteContacts.filter(c => c.organizationId === scope.organizationId && visibleAthletes.has(c.athleteId)),
    athleteGroupMemberships: activeAthleteMemberships.filter(m => visibleAthletes.has(m.athleteId)),
    trainerGroupMemberships: trainerMemberships.filter(m => visibleTrainers.has(m.trainerId)),
  };
}

export class PostgresUlcGroupMasterdata {
  constructor(private readonly sql: TransactionSql,private readonly ap15PersonEvents=false,
    private readonly boundScope?: (tx:AthleteMasterdataPostgresClient,current:UlcLinzCurrentIdentity)=>Promise<UlcGroupMasterdataScope>) {}

  private async resolve(tx: AthleteMasterdataPostgresClient, current: UlcLinzCurrentIdentity): Promise<UlcGroupMasterdataScope> {
    assertIdentityActionAllowed(current, "application");
    const identityId = checkedId(current.identity.identityId);
    // Same principal-parent lock as the canonical permission administrator.
    const principal=await tx.unsafe("SELECT principal_id FROM appbasis_permission_principal WHERE principal_id=$1 FOR SHARE",[identityId]);
    if(principal.length!==1 || principal[0]?.principal_id!==identityId)return denied();
    const roles=await tx.unsafe("SELECT role_id FROM appbasis_permission_principal_role WHERE principal_id=$1 ORDER BY role_id FOR SHARE",[identityId]);
    if(roles.length!==1 || roles[0]?.role_id!=="ulc-linz:trainer")return denied();
    const role=await tx.unsafe("SELECT role_id FROM appbasis_permission_role WHERE role_id=$1 AND state='active' FOR SHARE",["ulc-linz:trainer"]);
    if(role.length!==1 || role[0]?.role_id!=="ulc-linz:trainer")return denied();
    // Lock membership and trainer, so deactivation or rebinding cannot race a scoped write.
    const rows = await tx.unsafe(
      `SELECT m.organization_id,m.source_role,m.active,m.subject_id,
              to_char(CURRENT_DATE,'YYYY-MM-DD') AS today
       FROM ulc_linz_membership m
       WHERE m.identity_id=$1 AND m.ended_at IS NULL
       FOR SHARE OF m`, [identityId]);
    const row = rows[0];
    if (rows.length !== 1 || !row || row.source_role !== "trainer" || row.active !== true) return denied();
    const organizationId = checkedId(row.organization_id);
    const trainerId = checkedId(row.subject_id);
    const today = row.today;
    if (typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return denied();
    const trainer = await tx.unsafe(
      "SELECT id FROM appbasis_trainer WHERE organization_id=$1 AND id=$2 AND is_active=true FOR SHARE",
      [organizationId,trainerId]);
    if (trainer.length !== 1 || trainer[0]?.id !== trainerId) return denied();
    const assignments = await tx.unsafe(
      `SELECT tm.group_id
       FROM appbasis_trainer_group_membership tm
       JOIN appbasis_training_group g ON g.organization_id=tm.organization_id AND g.id=tm.group_id
       WHERE tm.organization_id=$1 AND tm.trainer_id=$2 AND g.is_active=true
       ORDER BY tm.group_id FOR SHARE OF tm,g`, [organizationId,trainerId]);
    const groupIds = assignments.map(a => checkedId(a.group_id));
    if (groupIds.length === 0 || new Set(groupIds).size !== groupIds.length) return denied();
    return Object.freeze({organizationId,trainerId,groupIds:Object.freeze(groupIds),today});
  }

  private run<T>(current: UlcLinzCurrentIdentity, operation: (tx: AthleteMasterdataPostgresClient, scope: UlcGroupMasterdataScope, repository: PostgresAthleteMasterdataRepository) => Promise<T>): Promise<T> {
    return this.sql.begin(async tx => {
      const scope = await (this.boundScope?this.boundScope(tx,current):this.resolve(tx,current));
      return operation(tx,scope,new PostgresAthleteMasterdataRepository(tx));
    });
  }

  async access(current: UlcLinzCurrentIdentity): Promise<UlcGroupMasterdataScope> {
    return this.run(current, async (_tx, scope) => scope);
  }

  async read(current: UlcLinzCurrentIdentity) {
    return this.run(current, async (_tx, scope, repository) => ({
      scope,
      masterdata: filterGroupMasterdata(await repository.readOrganizationSnapshot(scope.organizationId),scope),
    }));
  }

  private async assertPerson(tx: AthleteMasterdataPostgresClient, scope: UlcGroupMasterdataScope, type: "athlete" | "trainer", personId: string) {
    checkedId(personId);
    // Identifiers in SQL originate only from this closed internal discriminator.
    const table = type === "athlete" ? "appbasis_athlete" : "appbasis_trainer";
    const membership = type === "athlete" ? "appbasis_athlete_group_membership" : "appbasis_trainer_group_membership";
    const personColumn = type === "athlete" ? "athlete_id" : "trainer_id";
    const today = this.boundScope ? "$4::date" : "CURRENT_DATE";
    const dated = type === "athlete" ? `AND pm.started_on<=${today} AND (pm.ended_on IS NULL OR pm.ended_on>=${today})` : "";
    // Same athlete row lock as the ULC add/end membership service.
    const person = await tx.unsafe(
      `SELECT id FROM ${table} WHERE organization_id=$1 AND id=$2 AND is_active=true FOR UPDATE`,
      [scope.organizationId,personId]);
    if (person.length !== 1 || person[0]?.id !== personId) return denied();
    const matches = await tx.unsafe(
      `SELECT pm.group_id FROM ${membership} pm
        WHERE pm.organization_id=$1 AND pm.${personColumn}=$2
          AND pm.group_id IN (SELECT jsonb_array_elements_text($3::jsonb)) ${dated}
        ORDER BY pm.group_id FOR SHARE OF pm`,
      [scope.organizationId,personId,JSON.stringify(scope.groupIds),...(type==="athlete"&&this.boundScope?[scope.today]:[])]);
    if (!matches.length || matches.some(m => !scope.groupIds.includes(String(m.group_id)))) return denied();
  }

  createAthlete(current: UlcLinzCurrentIdentity, input: { athlete: CreateAthleteInput; groupId: string; startedOn: string; contacts: readonly AthleteContactInput[] }) {
    return this.run(current, async (tx,scope,repository) => {
      const groupId = assertOwnMasterdataGroup(scope,input.groupId);
      const athlete = await repository.createAthlete(scope.organizationId,input.athlete);
      const groupMembership = await createUlcAthleteGroupAssignment(tx,scope.organizationId,
        {athleteId:athlete.id,groupId,startedOn:input.startedOn});
      const contacts = [];
      for (const contact of input.contacts) {
        const created = await repository.createAthleteContact(scope.organizationId,athlete.id,contact);
        if (!created) throw new Error("Athlete contact creation failed; rollback.");
        contacts.push(created);
      }
      if(this.ap15PersonEvents)await recordAp15PersonCreation(tx,{organizationId:scope.organizationId,identityId:current.identity.identityId},"athlete",athlete.id);
      return {athlete,groupMembership,contacts};
    });
  }

  createTrainer(current: UlcLinzCurrentIdentity, input: {trainer: CreateTrainerInput; groupId: string}) {
    return this.run(current, async (tx,scope,repository) => {
      const groupId = assertOwnMasterdataGroup(scope,input.groupId);
      const trainer = await repository.createTrainer(scope.organizationId,input.trainer);
      const groupMembership = await repository.createTrainerGroupMembership(scope.organizationId,{trainerId:trainer.id,groupId});
      if(this.ap15PersonEvents)await recordAp15PersonCreation(tx,{organizationId:scope.organizationId,identityId:current.identity.identityId},"trainer",trainer.id);
      return {trainer,groupMembership};
    });
  }

  updateAthlete(current: UlcLinzCurrentIdentity, id: string, input: UpdateAthleteInput) {
    return this.run(current, async (tx,scope,repository) => {
      await this.assertPerson(tx,scope,"athlete",id);
      return repository.updateAthlete(scope.organizationId,id,input);
    });
  }

  updateTrainer(current: UlcLinzCurrentIdentity, id: string, input: UpdateTrainerInput) {
    return this.run(current, async (tx,scope,repository) => {
      await this.assertPerson(tx,scope,"trainer",id);
      return repository.updateTrainer(scope.organizationId,id,input);
    });
  }

  createContact(current: UlcLinzCurrentIdentity, athleteId: string, input: AthleteContactInput) {
    return this.run(current, async (tx,scope,repository) => {
      await this.assertPerson(tx,scope,"athlete",athleteId);
      return repository.createAthleteContact(scope.organizationId,athleteId,input);
    });
  }

  updateContact(current: UlcLinzCurrentIdentity, athleteId: string, contactId: string, input: Parameters<PostgresAthleteMasterdataRepository["updateAthleteContact"]>[3]) {
    return this.run(current, async (tx,scope,repository) => {
      await this.assertPerson(tx,scope,"athlete",athleteId);
      return repository.updateAthleteContact(scope.organizationId,athleteId,contactId,input);
    });
  }

  deleteContact(current:UlcLinzCurrentIdentity,athleteId:string,contactId:string) {
    return this.run(current,async(tx,scope,repository)=>{
      await this.assertPerson(tx,scope,"athlete",athleteId);
      return repository.deleteAthleteContact(scope.organizationId,athleteId,contactId);
    });
  }

  addAthleteGroup(current: UlcLinzCurrentIdentity, input: Parameters<typeof createUlcAthleteGroupAssignment>[2]) {
    return this.run(current, async (tx,scope) => {
      assertOwnMasterdataGroup(scope,input.groupId);
      await this.assertPerson(tx,scope,"athlete",input.athleteId);
      return createUlcAthleteGroupAssignment(tx,scope.organizationId,input);
    });
  }

  endAthleteGroup(current: UlcLinzCurrentIdentity, athleteId: string, groupId: string) {
    return this.run(current, async (tx,scope) => {
      assertOwnMasterdataGroup(scope,groupId);
      await this.assertPerson(tx,scope,"athlete",athleteId);
      return endUlcAthleteGroupAssignment(tx,scope.organizationId,athleteId,groupId);
    });
  }

  addTrainerGroup(current: UlcLinzCurrentIdentity, input: Parameters<PostgresAthleteMasterdataRepository["createTrainerGroupMembership"]>[1]) {
    return this.run(current, async (tx,scope,repository) => {
      assertOwnMasterdataGroup(scope,input.groupId);
      await this.assertPerson(tx,scope,"trainer",input.trainerId);
      return repository.createTrainerGroupMembership(scope.organizationId,input);
    });
  }
}
