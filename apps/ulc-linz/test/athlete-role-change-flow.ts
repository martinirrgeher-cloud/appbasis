import { expect } from "vitest";
import { PostgresUlcVideoLabRepository } from "../worker/videolab-postgres";
import { PostgresUlcUserRoleChange, assertAthleteRoleReservationAvailable } from "../worker/user-role-change";
import { PostgresAthleteVideoLabAccess, type AthleteAccessSql } from "../worker/athlete-videolab-access";

export async function assertAthleteRoleChangeFlow(sql:AthleteAccessSql) {
  // Reuse the independent scoped VideoLab fixture after its final revocation.
  const org="ath-vl-club", actor="ath-vl-admin", target="ath-vl-user", athlete="ath-vl-own", trainer="role-new-trainer";
  const service=new PostgresUlcUserRoleChange(sql);
  await sql.unsafe("INSERT INTO appbasis_trainer(id,organization_id,first_name,last_name) VALUES($1,$2,'Test','Trainer'),('foreign-trainer','another-org','Other','Trainer')",[trainer,org]);
  await sql.unsafe("INSERT INTO appbasis_permission_role(role_id) VALUES('ulc-linz:trainer') ON CONFLICT DO NOTHING");
  await sql.unsafe("INSERT INTO appbasis_permission_role_capability(role_id,capability_id) VALUES('ulc-linz:trainer','ulc-linz:module:athletes:edit') ON CONFLICT DO NOTHING");
  await sql.unsafe(`INSERT INTO "session"(id,token,user_id,expires_at,updated_at) VALUES('role-session','role-token',$1,now()+interval '1 day',now())`,[target]);
  const video=new PostgresAthleteVideoLabAccess(sql);
  await video.admin(org,actor,target,{revision:3,connection:{kind:"own"},statistics:{level:"view",scope:{kind:"own"}}});
  await expect(service.admin("wrong-tenant",actor,target)).rejects.toMatchObject({code:"DENIED"});
  await expect(service.admin(org,target,target)).rejects.toMatchObject({code:"DENIED"});
  const data=await service.admin(org,actor,target);
  if(!("candidates" in data)) throw new Error("Missing role snapshot");
  const {candidates,...snapshot}=data;
  expect(candidates.map(x=>x.id)).toContain(trainer);
  expect(candidates.map(x=>x.id)).not.toContain("foreign-trainer");
  await expect(service.admin(org,actor,target,{...snapshot,nextSubject:"foreign-trainer"})).rejects.toMatchObject({code:"STALE"});
  await expect(service.admin(org,actor,target,{...snapshot,revision:-1,nextSubject:trainer})).rejects.toMatchObject({code:"STALE"});
  const repo=new PostgresUlcVideoLabRepository(sql);
  const grant=await repo.issueGrant(org,target);
  expect(grant).not.toBeNull();
  const faulty=new PostgresUlcUserRoleChange({unsafe:(query,parameters)=>sql.unsafe(query,parameters),begin:run=>sql.begin(tx=>run({unsafe:(query,parameters)=>{
    if(query.startsWith("INSERT INTO ulc_linz_user_role_change"))throw new Error("forced transaction failure");
    return tx.unsafe(query,parameters);
  }}))});
  await expect(faulty.admin(org,actor,target,{...snapshot,nextSubject:trainer})).rejects.toThrow("forced transaction failure");
  expect(await sql.unsafe("SELECT source_role,subject_id FROM ulc_linz_membership WHERE identity_id=$1",[target])).toEqual([{source_role:"athlete",subject_id:athlete}]);
  expect(await repo.authorize(grant!.token)).not.toBeNull();
  await expect(service.admin(org,actor,target,{...snapshot,nextSubject:trainer})).resolves.toMatchObject({sourceRole:"trainer",identityId:target});
  expect(await sql.unsafe("SELECT source_role,subject_id FROM ulc_linz_membership WHERE identity_id=$1",[target])).toEqual([{source_role:"trainer",subject_id:trainer}]);
  expect(await sql.unsafe("SELECT subject_id FROM ulc_linz_athlete_identity_reservation WHERE identity_id=$1",[target])).toEqual([{subject_id:athlete}]);
  await expect(assertAthleteRoleReservationAvailable(sql,org,athlete)).rejects.toMatchObject({code:"ULC_LINZ_ATHLETE_USER_CONFLICT"});
  expect(await repo.authorize(grant!.token)).toBeNull();
  expect(await sql.unsafe("SELECT identity_id FROM ulc_linz_subject_scope WHERE identity_id=$1",[target])).toEqual([]);
  expect(await sql.unsafe('SELECT id FROM "session" WHERE user_id=$1',[target])).toEqual([]);
  expect(await sql.unsafe("SELECT capability_id FROM appbasis_permission_principal_grant WHERE principal_id=$1",[target])).toEqual([]);
  expect(await sql.unsafe("SELECT capability_id FROM appbasis_permission_principal_revoke WHERE principal_id=$1",[target])).toContainEqual({capability_id:"ulc-linz:module:athletes:edit"});
  await expect(sql.unsafe("INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES('duplicate-role-user',$1,$2,'athlete')",[org,athlete])).rejects.toMatchObject({code:"23505"});
  const revert=await service.admin(org,actor,target);
  if(!("candidates" in revert))throw new Error("Missing revert snapshot");
  const {candidates:eligible,...expected}=revert;
  expect(eligible.map(x=>x.id)).toEqual([athlete]);
  await expect(service.admin(org,actor,target,{...expected,nextSubject:athlete})).resolves.toMatchObject({sourceRole:"athlete",identityId:target});
  expect(await sql.unsafe("SELECT subject_id,relation_type FROM ulc_linz_subject_scope WHERE identity_id=$1",[target])).toEqual([{subject_id:athlete,relation_type:"self"}]);
  expect((await video.admin(org,actor,target)).config).toEqual({revision:6,connection:null,statistics:{level:"none",scope:null}});
  expect(await sql.unsafe("SELECT previous_role,next_role FROM ulc_linz_user_role_change WHERE identity_id=$1 ORDER BY revision",[target])).toEqual([{previous_role:"athlete",next_role:"trainer"},{previous_role:"trainer",next_role:"athlete"}]);
  expect(await sql.unsafe("SELECT id FROM appbasis_athlete WHERE id=$1",[athlete])).toEqual([{id:athlete}]);
}
