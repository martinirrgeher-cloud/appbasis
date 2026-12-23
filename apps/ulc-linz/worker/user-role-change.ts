import { UlcLinzAthleteUserProvisioningConflictError } from "./athlete-user-provisioning";
import { can, capabilityId, principalId, roleId, PostgresPermissionStore, PostgresPrincipalAccessAdministration, type PermissionPostgresClient } from "@appbasis/permissions";
import { AthleteVideoAccessError, lockVideoActor, readVideoLabScope, videoLabScopeReady, type AthleteAccessSql } from "./athlete-videolab-access";

type Role = "athlete" | "trainer";
const isRole = (v: unknown): v is Role => v === "athlete" || v === "trainer";
const validId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200 && v.trim() === v && !/[\u0000-\u001f\u007f]/.test(v);
const fail = (code: AthleteVideoAccessError["code"]): never => { throw new AthleteVideoAccessError(code); };
const same = (a: unknown, b: readonly string[]) => Array.isArray(a) && a.every(x => typeof x === "string") && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

export async function roleChangeReady(tx: PermissionPostgresClient) {
  if (!await videoLabScopeReady(tx)) return false;
  const rows = await tx.unsafe(`SELECT to_regclass('public.ulc_linz_athlete_identity_reservation') IS NOT NULL
    AND to_regclass('public.ulc_linz_user_role_change') IS NOT NULL
    AND (has_table_privilege(to_regclass('public.ulc_linz_athlete_identity_reservation'),'SELECT') AND has_table_privilege(to_regclass('public.ulc_linz_athlete_identity_reservation'),'INSERT'))
    AND (has_table_privilege(to_regclass('public.ulc_linz_user_role_change'),'SELECT') AND has_table_privilege(to_regclass('public.ulc_linz_user_role_change'),'INSERT'))
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.ulc_linz_membership'::regclass
      AND tgname='ulc_linz_reserve_athlete_identity' AND tgenabled IN ('O','A')) AS ready`);
  return rows[0]?.ready === true;
}

export class PostgresUlcUserRoleChange {
  constructor(private readonly sql: AthleteAccessSql) {}

  async admin(org: string, actor: string, target: string, input?: unknown) {
    if (![org, actor, target].every(validId) || actor === target) return fail("DENIED");
    try {
      return await this.sql.begin(async tx => {
        if (!await roleChangeReady(tx)) return fail("UNAVAILABLE");
        await lockVideoActor(tx, actor, "admin", org);
        const permissions = new PostgresPermissionStore(tx);
        if (!await can(permissions, {principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")})) return fail("DENIED");
        const rows = await tx.unsafe(`SELECT m.source_role,m.subject_id,u.role FROM ulc_linz_membership m
          JOIN "user" u ON u.id=m.identity_id WHERE m.identity_id=$1 AND m.organization_id=$2 FOR UPDATE OF m,u`,[target,org]);
        const row = rows[0];
        if (rows.length !== 1 || !row || !isRole(row.source_role) || !validId(row.subject_id) ||
          String(row.role || "").split(",").some(r=>["admin","superadmin"].includes(r.trim()))) return fail("DENIED");
        const previousRole = row.source_role, previousSubject = row.subject_id;
        const nextRole: Role = previousRole === "athlete" ? "trainer" : "athlete";
        const previousTable=previousRole==="athlete"?"appbasis_athlete":"appbasis_trainer";
        // Lock both real masterdata records against concurrent owner erasure.
        if((await tx.unsafe(`SELECT id FROM ${previousTable} WHERE id=$1 AND organization_id=$2 AND is_active FOR SHARE`,[previousSubject,org])).length!==1)return fail("DENIED");
        await lockVideoActor(tx,target,previousRole,org,true);
        const p = await permissions.findPrincipal(principalId(target));
        if (!p) return fail("DENIED");
        const rev = await tx.unsafe("SELECT coalesce(max(revision),0)::integer AS revision FROM ulc_linz_user_role_change WHERE identity_id=$1",[target]);
        const revision=Number(rev[0]?.revision);
        const video = await readVideoLabScope(tx,org,target);
        // Existing managed relations are incompatible with this ordinary two-role change.
        const scopes = await tx.unsafe("SELECT organization_id,subject_id,relation_type FROM ulc_linz_subject_scope WHERE identity_id=$1",[target]);
        if (scopes.some(s=>previousRole!=="athlete"||s.organization_id!==org||s.subject_id!==previousSubject||s.relation_type!=="self")) return fail("DENIED");
        const reservations = await tx.unsafe("SELECT subject_id,organization_id FROM ulc_linz_athlete_identity_reservation WHERE identity_id=$1",[target]);
        const reservation=reservations[0];
        if (reservations.length>1 || (reservation && reservation.organization_id!==org) ||
          (previousRole==="athlete" && reservation?.subject_id!==previousSubject)) return fail("DENIED");
        // Tables chosen from trusted role enum, not request payload.
        const table=nextRole==="trainer"?"appbasis_trainer":"appbasis_athlete";
        const candidates=await tx.unsafe(`SELECT s.id,s.first_name,s.last_name FROM ${table} s
          WHERE s.organization_id=$1 AND s.is_active
          AND NOT EXISTS (SELECT 1 FROM ulc_linz_membership m WHERE m.subject_id=s.id AND m.identity_id<>$2)
          AND NOT EXISTS (SELECT 1 FROM ulc_linz_athlete_identity_reservation r WHERE r.subject_id=s.id AND r.identity_id<>$2)
          AND ($3::text IS NULL OR s.id=$3)
          ORDER BY lower(s.last_name),lower(s.first_name),s.id`,[org,target,nextRole==="athlete"&&reservation?String(reservation.subject_id):null]);
        const snapshot={previousRole,previousSubject,nextRole,revision,videoRevision:video.revision,grants:p.grants,revokes:p.revokes,candidates};
        if(input===undefined) return snapshot;
        if(!input||typeof input!=="object"||Array.isArray(input))return fail("INVALID");
        const data=input as Record<string,unknown>;
        if(Object.keys(data).sort().join()!=="grants,nextRole,nextSubject,previousRole,previousSubject,revision,revokes,videoRevision"||
          !validId(data.nextSubject)||data.nextRole!==nextRole) return fail("INVALID");
        if(data.previousRole!==previousRole||data.previousSubject!==previousSubject||data.revision!==revision||data.videoRevision!==video.revision||!same(data.grants,p.grants)||!same(data.revokes,p.revokes)) return fail("STALE");
        if(!candidates.some(c=>c.id===data.nextSubject))return fail("STALE");
        const nextSubject=data.nextSubject;
        const subject=await tx.unsafe(`SELECT id FROM ${table} WHERE id=$1 AND organization_id=$2 AND is_active FOR SHARE`,[nextSubject,org]);
        if(subject.length!==1)return fail("STALE");
        const newRoleId=roleId("ulc-linz:"+nextRole);
        const role=await permissions.findRole(newRoleId);
        if(!role||revision>=2147483647||video.revision>=2147483647)return fail("UNAVAILABLE");
        // Nothing from the old role is carried forward, including defaults.
        // Admin explicitly assigns new module permissions after the change.
        const admin=new PostgresPrincipalAccessAdministration({unsafe:(query,parameters)=>tx.unsafe(query,parameters),begin:run=>run(tx)});
        await admin.replacePrincipalAccess(principalId(target),[newRoleId],{grants:[],revokes:role.capabilities},
          {actorPrincipalId:principalId(actor),reason:"ULC administrator changed account role; access reset"},
          {expectedRoleIds:p.roleIds,expectedGrants:p.grants,expectedRevokes:p.revokes});
        await tx.unsafe("UPDATE ulc_linz_membership SET source_role=$1,subject_id=$2,updated_at=clock_timestamp() WHERE identity_id=$3 AND organization_id=$4",[nextRole,nextSubject,target,org]);
        await tx.unsafe("DELETE FROM ulc_linz_subject_scope WHERE identity_id=$1",[target]);
        if(nextRole==="athlete")await tx.unsafe("INSERT INTO ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES($1,$2,$3,'self')",[target,org,nextSubject]);
        await tx.unsafe("INSERT INTO ulc_linz_athlete_module_scope(identity_id,organization_id,revision,statistics_level,actor_principal_id) VALUES($1,$2,$3,'none',$4)",[target,org,video.revision+1,actor]);
        await tx.unsafe("INSERT INTO ulc_linz_user_role_change(identity_id,revision,organization_id,previous_role,next_role,previous_athlete_id,previous_trainer_id,next_athlete_id,next_trainer_id,actor_principal_id) VALUES($1,$2,$3,$4,$5,CASE WHEN $4='athlete' THEN $6 ELSE NULL END,CASE WHEN $4='trainer' THEN $6 ELSE NULL END,CASE WHEN $5='athlete' THEN $7 ELSE NULL END,CASE WHEN $5='trainer' THEN $7 ELSE NULL END,$8)",[target,revision+1,org,previousRole,nextRole,previousSubject,nextSubject,actor]);
        await tx.unsafe('DELETE FROM "session" WHERE user_id=$1',[target]);
        await tx.unsafe("DELETE FROM ulc_linz_video_sync_grant WHERE organization_id=$1 AND identity_id=$2",[org,target]);
        return {identityId:target,sourceRole:nextRole,subjectId:nextSubject};
      });
    } catch(error) {
      if(error && typeof error==="object" && "code" in error && ["23505","STALE_PRINCIPAL_ROLES","STALE_PRINCIPAL_PERMISSIONS"].includes(String(error.code)))return fail("STALE");
      throw error;
    }
  }
}


// Avoid creating an unbound identity in the ordinary promoted-athlete case.
// The database uniqueness trigger remains the authoritative concurrent fence.
export async function assertAthleteRoleReservationAvailable(tx:PermissionPostgresClient,org:string,athlete:string) {
  const present=await tx.unsafe("SELECT to_regclass('public.ulc_linz_athlete_identity_reservation') IS NOT NULL AS ready");
  if(present[0]?.ready!==true)return;
  const rows=await tx.unsafe(`SELECT r.identity_id FROM ulc_linz_athlete_identity_reservation r
    JOIN ulc_linz_membership m ON m.identity_id=r.identity_id
    WHERE r.organization_id=$1 AND r.subject_id=$2 AND m.source_role<>'athlete'`,[org,athlete]);
  if(rows.length)throw new UlcLinzAthleteUserProvisioningConflictError();
}
