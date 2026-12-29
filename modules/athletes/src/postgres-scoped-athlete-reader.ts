import type { Athlete, AthleteContact, AthleteGroupMembership, TrainingGroup } from "./domain/masterdata";
import type { AthleteMasterdataPostgresClient, AthleteMasterdataSnapshot } from "./postgres-masterdata-repository";

/** Read-only, opt-in adapter. The caller must supply the tenant and exact IDs
 * from the same authorized transaction; no change to the existing lifecycle
 * repository or its reviewed write/read contracts. */
export class PostgresScopedAthleteReader {
  constructor(private readonly client: AthleteMasterdataPostgresClient) {}
  /** Shared catalog audience vocabulary without reading any athlete,
   * trainer, contact or membership records. */
  async readActiveTrainingGroups(organizationId: string): Promise<readonly TrainingGroup[]> {
    const org=requiredIdentifier(organizationId,"Organization id");
    const rows=await this.client.unsafe(`SELECT id, organization_id, name, short_name, description,
      attendance_mode, is_active, sort_order FROM appbasis_training_group
      WHERE organization_id=$1 AND is_active ORDER BY sort_order,name,id`,[org]);
    const result=rows.map(row=>trainingGroupFromRow(row,org));
    if(result.some(g=>!g.isActive))invalidRow();
    return Object.freeze(result);
  }

  /** Explicit tenant-bound subset for authorized app-level subject adapters.
   * The caller resolves the IDs in its own authorization transaction. No
   * trainers, contacts or private notes are read on the minimal roster path. */
  async readAthleteSubset(organizationId:string,athleteIds:readonly string[],groupIds:readonly string[],includePersonalFields=false):Promise<AthleteMasterdataSnapshot>{
    const org=requiredIdentifier(organizationId,"Organization id");
    const ids=JSON.stringify(athleteIds.map(id=>requiredIdentifier(id,"Athlete id")));
    const groups=JSON.stringify(groupIds.map(id=>requiredIdentifier(id,"Group id")));
    const rows=await this.client.unsafe(`SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.sort_order,g.name,g.id) FROM
        (SELECT id,organization_id,name,short_name,description,attendance_mode,is_active,sort_order
         FROM appbasis_training_group WHERE organization_id=$1 AND is_active AND id IN (SELECT jsonb_array_elements_text($3::jsonb))) g),'[]'::jsonb) AS training_groups,
      COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.last_name,a.first_name,a.id) FROM
        (SELECT id,organization_id,first_name,last_name,birth_year,CASE WHEN $4::boolean THEN notes ELSE NULL END AS notes,is_active
         FROM appbasis_athlete WHERE organization_id=$1 AND is_active AND id IN (SELECT jsonb_array_elements_text($2::jsonb))) a),'[]'::jsonb) AS athletes,
      COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.athlete_id,m.group_id,m.started_on) FROM
        (SELECT organization_id,athlete_id,group_id,started_on::text AS started_on,ended_on::text AS ended_on
         FROM appbasis_athlete_group_membership WHERE organization_id=$1 AND athlete_id IN (SELECT jsonb_array_elements_text($2::jsonb))
         AND group_id IN (SELECT jsonb_array_elements_text($3::jsonb))) m),'[]'::jsonb) AS athlete_group_memberships,
      COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.athlete_id,c.priority,c.id) FROM
        (SELECT id,organization_id,athlete_id,contact_name,relationship,phone,is_emergency,priority,notes
         FROM appbasis_athlete_contact WHERE $4::boolean AND organization_id=$1 AND athlete_id IN (SELECT jsonb_array_elements_text($2::jsonb))) c),'[]'::jsonb) AS athlete_contacts`,
      [org,ids,groups,includePersonalFields]);
    if(rows.length!==1||!rows[0])invalidRow();
    const row=rows[0]!;
    const result=Object.freeze({
      trainingGroups:Object.freeze(requiredSnapshotRows(row.training_groups).map(r=>trainingGroupFromRow(r,org))),
      athletes:Object.freeze(requiredSnapshotRows(row.athletes).map(r=>athleteFromRow(r,org))),
      athleteGroupMemberships:Object.freeze(requiredSnapshotRows(row.athlete_group_memberships).map(r=>athleteGroupMembershipFromRow(r,org))),
      athleteContacts:Object.freeze(requiredSnapshotRows(row.athlete_contacts).map(r=>athleteContactFromRow(r,org))),
      trainers:Object.freeze([]),trainerGroupMemberships:Object.freeze([]),
    });
    if(result.athletes.some(a=>!a.isActive||!athleteIds.includes(a.id)||(!includePersonalFields&&a.notes!==null))||
       result.trainingGroups.some(g=>!g.isActive||!groupIds.includes(g.id))||
       result.athleteGroupMemberships.some(m=>!athleteIds.includes(m.athleteId)||!groupIds.includes(m.groupId))||
       result.athleteContacts.some(c=>!includePersonalFields||!athleteIds.includes(c.athleteId)))invalidRow();
    return result;
  }

}

function requiredSnapshotRows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every((row) =>
    row !== null && typeof row === 'object' && !Array.isArray(row))) invalidRow();
  return value as readonly Record<string, unknown>[];
}

function trainingGroupFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): TrainingGroup {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  return {
    id: rowString(row, 'id'),
    organizationId,
    name: rowString(row, 'name'),
    shortName: rowNullableString(row, 'short_name'),
    description: rowNullableString(row, 'description'),
    attendanceMode: rowTrainingGroupAttendanceMode(row['attendance_mode']),
    isActive: rowBoolean(row, 'is_active'),
    sortOrder: rowInteger(row, 'sort_order'),
  };
}

function athleteFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): Athlete {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  return {
    id: rowString(row, 'id'),
    organizationId,
    firstName: rowString(row, 'first_name'),
    lastName: rowString(row, 'last_name'),
    birthYear: rowNullableInteger(row, 'birth_year'),
    notes: rowNullableString(row, 'notes'),
    isActive: rowBoolean(row, 'is_active'),
  };
}

function athleteContactFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
  expectedAthleteId?: string,
): AthleteContact {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  const athleteId = rowString(row, 'athlete_id');
  if (expectedAthleteId !== undefined && athleteId !== expectedAthleteId) {
    invalidRow();
  }
  return {
    id: rowString(row, 'id'),
    organizationId,
    athleteId,
    contactName: rowString(row, 'contact_name'),
    relationship: rowNullableString(row, 'relationship'),
    phone: rowString(row, 'phone'),
    isEmergency: rowBoolean(row, 'is_emergency'),
    priority: rowInteger(row, 'priority'),
    notes: rowNullableString(row, 'notes'),
  };
}

function athleteGroupMembershipFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): AthleteGroupMembership {
  return {
    organizationId: rowOrganization(row, expectedOrganizationId),
    athleteId: rowString(row, 'athlete_id'),
    groupId: rowString(row, 'group_id'),
    startedOn: rowString(row, 'started_on'),
    endedOn: rowNullableString(row, 'ended_on'),
  };
}

function requiredIdentifier(value: string, label: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 200 ||
    value.trim() !== value
  ) {
    throw new Error(`${label} is invalid.`);
  }
  return value;
}

function rowOrganization(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): string {
  const value = rowString(row, 'organization_id');
  if (value !== expectedOrganizationId) invalidRow();
  return value;
}

function rowString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') invalidRow();
  return value;
}

function rowNullableString(
  row: Record<string, unknown>,
  key: string,
): string | null {
  const value = row[key];
  if (value === null) return null;
  if (typeof value !== 'string') invalidRow();
  return value;
}

function rowTrainingGroupAttendanceMode(
  value: unknown,
): TrainingGroup['attendanceMode'] {
  if (value !== 'trainer_roll_call' && value !== 'self_registration') {
    invalidRow();
  }
  return value;
}

function rowBoolean(row: Record<string, unknown>, key: string): boolean {
  const value = row[key];
  if (typeof value !== 'boolean') invalidRow();
  return value;
}

function rowInteger(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) invalidRow();
  return value;
}

function rowNullableInteger(
  row: Record<string, unknown>,
  key: string,
): number | null {
  const value = row[key];
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) invalidRow();
  return value;
}

function invalidRow(): never {
  throw new Error('Athletes masterdata row has an invalid shape.');
}
