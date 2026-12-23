import { expect } from "vitest";
import { purgeExpiredV27Metadata } from "../worker/athlete-v27-privacy";
import { exportV27Account } from "../worker/athlete-v27-export";
import { PostgresUlcUserRoleChange } from "../worker/user-role-change";
import type { AthleteAccessSql } from "../worker/athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "../worker/authorization";

export async function assertV27PrivacyFlow(sql:AthleteAccessSql){
  const org="ath-vl-club", actor="ath-vl-admin",target="ath-vl-user",athlete="ath-vl-own",trainer="role-new-trainer";
  const service=new PostgresUlcUserRoleChange(sql);
  const snapshot=await service.admin(org,actor,target);
  if(!("candidates" in snapshot))throw new Error("Missing snapshot");
  const {candidates,...expected}=snapshot;
  await service.admin(org,actor,target,{...expected,nextSubject:trainer});
  const now=new Date();
  const identity=(id:string)=>({identityId:id,personId:"stable-person-not-role-subject",username:id,displayName:id,contactEmail:null,createdAt:now,updatedAt:now,mustChangePassword:false,passwordChangedAt:now,disabledAt:null,accountStatus:"active" as const});
  const current:UlcLinzCurrentIdentity={identity:identity(actor),access:"full",sessionToken:"private"};
  const identities={find:async(id:string)=>identity(id)};
  const request={organizationId:org,identityId:target};
  const result=await exportV27Account(sql,identities,current,request);
  expect(result.membership).toMatchObject({role:"trainer",subjectId:trainer});
  expect(result.reservations).toEqual([{subject_id:athlete}]);
  expect(result.roleChanges).toHaveLength(3);
  expect(JSON.stringify(result)).not.toContain("actor_principal_id");
  expect(JSON.stringify(result)).not.toContain("private");
  expect(await sql.unsafe("SELECT reason FROM ulc_linz_lifecycle_audit WHERE event_type='identity.export.completed' AND target_identity_id=$1",[target])).toEqual([{reason:"v27-account"}]);
  await expect(exportV27Account(sql,identities,current,{...request,organizationId:"foreign"})).rejects.toThrow();
  await expect(exportV27Account(sql,identities,{...current,identity:identity(target)},request)).rejects.toThrow();
  const faulty={unsafe:(query:string,parameters?:Array<string|number|boolean|null>)=>sql.unsafe(query,parameters),begin:<T>(run:(tx:import("@appbasis/permissions").PermissionPostgresClient)=>Promise<T>)=>sql.begin(tx=>run({unsafe:(query,parameters)=>{
    if(query.startsWith("INSERT INTO public.ulc_linz_lifecycle_audit"))throw new Error("audit failed");
    return tx.unsafe(query,parameters);
  }}))};
  await expect(exportV27Account(faulty,identities,current,request)).rejects.toThrow("audit failed");
  // Synthetic athlete-owner erasure: cascades must remove only historical
  // subject association, never the active trainer account.
  await sql.unsafe("DELETE FROM appbasis_athlete WHERE id=$1",[athlete]);
  expect(await sql.unsafe("SELECT identity_id FROM ulc_linz_athlete_identity_reservation WHERE subject_id=$1",[athlete])).toEqual([]);
  expect(await sql.unsafe("SELECT identity_id,source_role FROM ulc_linz_membership WHERE identity_id=$1",[target])).toEqual([{identity_id:target,source_role:"trainer"}]);
  expect(await sql.unsafe("SELECT revision FROM ulc_linz_user_role_change WHERE previous_athlete_id=$1 OR next_athlete_id=$1",[athlete])).toEqual([]);
  // Old audit metadata is removed/redacted, keeping revision monotonic.
  await sql.unsafe("UPDATE ulc_linz_user_role_change SET created_at=now()-interval '13 months' WHERE identity_id=$1",[target]);
  await sql.unsafe("UPDATE ulc_linz_athlete_module_scope SET created_at=now()-interval '13 months' WHERE identity_id=$1",[target]);
  expect(await purgeExpiredV27Metadata(sql,now)).toBeGreaterThan(0);
  expect(await purgeExpiredV27Metadata(sql,now)).toBe(0);
  expect(await sql.unsafe("SELECT revision,actor_principal_id,previous_athlete_id,previous_trainer_id,next_athlete_id,next_trainer_id FROM ulc_linz_user_role_change WHERE identity_id=$1",[target])).toEqual([{revision:3,actor_principal_id:null,previous_athlete_id:null,previous_trainer_id:null,next_athlete_id:null,next_trainer_id:null}]);
  expect(await sql.unsafe("SELECT revision,actor_principal_id FROM ulc_linz_athlete_module_scope WHERE identity_id=$1",[target])).toEqual([{revision:7,actor_principal_id:null}]);
  // Account membership erasure cascades the V27 account-scoped metadata.
  await sql.unsafe("DELETE FROM ulc_linz_membership WHERE identity_id=$1",[target]);
  for(const table of ["ulc_linz_user_role_change","ulc_linz_athlete_module_scope","ulc_linz_athlete_identity_reservation"]){
    expect(await sql.unsafe("SELECT identity_id FROM "+table+" WHERE identity_id=$1",[target])).toEqual([]);
  }
  expect(await sql.unsafe("SELECT id FROM appbasis_trainer WHERE id=$1",[trainer])).toEqual([{id:trainer}]);
}
