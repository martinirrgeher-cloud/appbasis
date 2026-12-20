import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { PostgresPermissionStore, can, capabilityId, principalId } from "@appbasis/permissions";
import type { AthleteMasterdataPostgresClient } from "@appbasis/athletes";
import type { UlcLinzCurrentIdentity } from "../worker/authorization";
import { PostgresUlcGroupMasterdata } from "../worker/group-masterdata-postgres";
import { PostgresUlcTrainingSessionRepository } from "../worker/training-session-postgres";
import { PostgresUlcRoleProfileCatalog } from "../worker/role-profile-catalog";
import { irrgeherPermissionReady } from "../worker/irrgeher-permissions";
import { canonicalTestMigrations } from "./canonical-test-schema";

const contractPath="../proposals/ap14/compatibility.json";
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
it("pins the independent V24 owner/inventory and AP13 physical overlay before projecting V25",async()=>{
  const contract=JSON.parse(await readFile(new URL(contractPath,import.meta.url),"utf8"));
  const read=(path:string)=>readFile(new URL("../../../"+path,import.meta.url),"utf8");
  for(const entry of [contract.canonicalManifest,contract.independentInventory,contract.physicalPredecessor,contract.migration]){
    expect(digest(await read(entry.path))).toBe(entry.sha256);
  }
  expect(contract).toMatchObject({status:"source-only",automaticApply:false,requiresSeparateApproval:true,
    physicalPredecessor:{tableCount:76},migration:{owner:"ulc-linz-lifecycle",fromVersion:24,version:25},
    changes:{persistentTableDelta:0,columnDelta:0,aclDelta:0,existingCapabilityDelta:0}});
  const manifest=JSON.parse(await read(contract.canonicalManifest.path));
  const inventory=JSON.parse(await read(contract.independentInventory.path));
  const owner=manifest.owners.find((o:{id:string})=>o.id===contract.migration.owner);
  const reviewed=inventory.persistentOwners.find((o:{id:string})=>o.id===contract.migration.owner);
  expect(owner.schemaVersion).toBe(24);expect(reviewed.schemaVersion).toBe(24);
  expect(owner.migrations).toEqual(reviewed.migrations);
  expect(owner.migrations).not.toContain(contract.migration.path);
  expect([...owner.migrations,contract.migration.path]).toHaveLength(25);
});
const url=process.env.DATABASE_URL;
if(!url) it.skip("AP14 requires disposable PostgreSQL via DATABASE_URL",()=>{});
else describe("AP14 V24 and isolated V25 candidate",()=>{
  const admin=createPostgresDatabase(url).client;
  const name="ap14_"+randomUUID().replaceAll("-","");
  const uri=new URL(url);uri.pathname="/"+name;
  const sql=createPostgresDatabase(uri.toString()).client;
  const txClient={
    unsafe:(query:string,parameters?: (string|number|boolean|null)[])=>sql.unsafe(query,parameters),
    begin:<T>(fn:(tx:AthleteMasterdataPostgresClient)=>Promise<T>)=>sql.begin(async tx=>fn({unsafe:(query,params)=>tx.unsafe(query,params)})),
  };
  let created=false;
  const current:UlcLinzCurrentIdentity={identity:{identityId:"coach",username:"coach",displayName:"Coach",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(),updatedAt:new Date(),passwordChangedAt:new Date(),disabledAt:null,accountStatus:"active"},sessionToken:"test",access:"full"};
  const permissions=new PostgresPermissionStore(sql);
  const old=(action:string)=>"ulc-linz:module:kindertraining:"+action;
  const irg=(action:string)=>"ulc-linz:module:irrgeher:"+action;
  const allowed=(id:string,cap:string)=>can(permissions,{principalId:principalId(id),capability:capabilityId(cap)});
  beforeAll(async()=>{
    await admin.unsafe("CREATE DATABASE "+name);created=true;
    const manifest=JSON.parse(await readFile(new URL("../appbasis.database.json",import.meta.url),"utf8"));
    for(const path of await canonicalTestMigrations(manifest)){
      const source=await readFile(new URL("../../../"+path,import.meta.url),"utf8");
      for(const statement of source.split("--> statement-breakpoint")) if(statement.trim())await sql.unsafe(statement);
    }
    // Same AP13 training overlay as the deployed predecessor; T29 physical
    // extra table/production ACLs are verified separately by live preflight.
    const physical=JSON.parse(await readFile(new URL("../proposals/ap13/compatibility.json",import.meta.url),"utf8"));
    for(const entry of [physical.physicalPredecessor,...physical.migrations]){
      const source=await readFile(new URL("../../../"+entry.path,import.meta.url),"utf8");
      expect(digest(source)).toBe(entry.sha256);
      for(const statement of source.split("--> statement-breakpoint")) if(statement.trim())await sql.unsafe(statement);
    }
    await sql.unsafe(`
      INSERT INTO appbasis_training_group(id,organization_id,name,attendance_mode) VALUES ('ulc-linz-irg','club','Irrgeher','self_registration'),('foreign','club','Foreign','trainer_roll_call');
      INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES ('shared','club','A','Shared'),('foreign-a','club','F','Other');
      INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on)
        VALUES ('club','shared','ulc-linz-irg',current_date-30),('club','shared','foreign',current_date-30),('club','foreign-a','foreign',current_date-30);
      INSERT INTO appbasis_trainer(id,organization_id,first_name,last_name) VALUES ('t','club','B','Coach');
      INSERT INTO appbasis_trainer_group_membership(organization_id,trainer_id,group_id) VALUES ('club','t','ulc-linz-irg');
      INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES ('coach','club','t','trainer');
      INSERT INTO appbasis_permission_principal(principal_id) VALUES ('coach'),('view-only'),('edit-only'),('neither'),('admin-revoked'),('admin-inherited'),('admin-direct'),('admin-direct-edit'),('admin-direct-view'),('athlete-user');
      INSERT INTO appbasis_permission_role(role_id) VALUES ('ulc-linz:trainer'),('ulc-linz:admin'),('ulc-linz:athlete') ON CONFLICT DO NOTHING;
      INSERT INTO appbasis_permission_capability(capability_id) VALUES ('ulc-linz:module:kindertraining:view'),('ulc-linz:module:kindertraining:edit') ON CONFLICT DO NOTHING;
      INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES
        ('coach','ulc-linz:trainer'),('view-only','ulc-linz:trainer'),('edit-only','ulc-linz:trainer'),('neither','ulc-linz:trainer'),('admin-revoked','ulc-linz:admin'),('admin-inherited','ulc-linz:admin'),('admin-direct','ulc-linz:admin'),('admin-direct-edit','ulc-linz:admin'),('admin-direct-view','ulc-linz:admin'),('athlete-user','ulc-linz:athlete');
      INSERT INTO appbasis_permission_role_capability(role_id,capability_id) VALUES ('ulc-linz:admin','ulc-linz:module:kindertraining:view'),('ulc-linz:admin','ulc-linz:module:kindertraining:edit'),('ulc-linz:athlete','ulc-linz:module:kindertraining:edit');
      INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id) VALUES
        ('coach','ulc-linz:module:kindertraining:view'),('coach','ulc-linz:module:kindertraining:edit'),('view-only','ulc-linz:module:kindertraining:view'),('edit-only','ulc-linz:module:kindertraining:edit'),('admin-direct','ulc-linz:module:kindertraining:view'),('admin-direct','ulc-linz:module:kindertraining:edit'),('admin-direct-edit','ulc-linz:module:kindertraining:edit'),('admin-direct-view','ulc-linz:module:kindertraining:view');
      INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id) VALUES ('admin-revoked','ulc-linz:module:kindertraining:edit');
    `);
  },120000);
  afterAll(async()=>{await sql.end();if(created)await admin.unsafe("DROP DATABASE "+name+" WITH (FORCE)");await admin.end()});

  it("uses the current role and active group transactionally; shared profiles editable, foreign assignments not",async()=>{
    const service=new PostgresUlcGroupMasterdata(txClient);
    const snapshot=await service.read(current);
    expect(snapshot.masterdata.athletes.map(a=>a.id)).toEqual(["shared"]);
    expect(snapshot.masterdata.athleteGroupMemberships.map(a=>a.groupId)).toEqual(["ulc-linz-irg"]);
    const patch={firstName:"Changed",lastName:"Shared",birthYear:null,notes:null};
    expect(await service.updateAthlete(current,"shared",patch)).toMatchObject({firstName:"Changed"});
    await expect(service.updateAthlete(current,"foreign-a",patch)).rejects.toThrow();
    await expect(service.endAthleteGroup(current,"shared","foreign")).rejects.toThrow();
    await expect(service.createTrainer(current,{trainer:{firstName:"New",lastName:"Foreign"},groupId:"foreign"})).rejects.toThrow();
    const added=await service.createTrainer(current,{trainer:{firstName:"New",lastName:"Own"},groupId:"ulc-linz-irg"});
    expect(added.groupMembership).toMatchObject({trainerId:added.trainer.id,groupId:"ulc-linz-irg"});
    expect(await sql.unsafe("SELECT group_id FROM appbasis_athlete_group_membership WHERE athlete_id='shared' ORDER BY group_id")).toHaveLength(2);
    await sql.unsafe("UPDATE appbasis_permission_role SET state='inactive' WHERE role_id='ulc-linz:trainer'");
    await expect(service.access(current)).rejects.toThrow();
    await sql.unsafe("UPDATE appbasis_permission_role SET state='active' WHERE role_id='ulc-linz:trainer'");
  });

  it("preserves old effective rights in the candidate migration and uses only the new right for live staff writes afterwards",async()=>{
    expect(await irrgeherPermissionReady(permissions)).toBe(false);
    const repo=new PostgresUlcTrainingSessionRepository(sql,()=>randomUUID(),"require-live-training-actor-transaction");
    const rows=await sql.unsafe("SELECT to_char(CURRENT_DATE,'YYYY-MM-DD') AS day");
    const day=rows[0]?.day;
    if(typeof day!=="string")throw new Error("Missing test day");
    const {session}=await repo.ensureScheduledSession("club","kindertraining","ulc-linz-irg",String(day));
    const write=(state:"maybe"|"attending"|"not_attending",revision:number|null)=>repo.saveRegistration("club",session.id,"shared",state,revision,"coach",null);
    expect(await write("maybe",null)).toMatchObject({revision:1});
    await sql.unsafe("UPDATE appbasis_permission_role SET state='inactive' WHERE role_id='ulc-linz:admin'");
    const ids=["coach","view-only","edit-only","neither","admin-revoked","admin-inherited","admin-direct","admin-direct-edit","admin-direct-view","athlete-user"];
    const legacy=await Promise.all(ids.map(async id=>[await allowed(id,old("view")),await allowed(id,old("edit"))]));
    const candidate=await readFile(new URL("../proposals/ap14/migrations/0024_ulc_linz_irrgeher_staff_permission.sql",import.meta.url),"utf8");
    // Abort immediately if any canonical writer already holds a permission row lock.
    const contender=createPostgresDatabase(uri.toString()).client;
    try {
      await sql.begin(async tx=>{
        await tx.unsafe("SELECT principal_id FROM appbasis_permission_principal WHERE principal_id='coach' FOR UPDATE");
        await expect(contender.begin(async other=>{await other.unsafe(candidate)})).rejects.toMatchObject({code:"55P03"});
      });
    } finally { await contender.end(); }
    expect(await irrgeherPermissionReady(permissions)).toBe(false);
    const schema=()=>sql.unsafe(`SELECT c.relname,c.relacl::text,pg_get_userbyid(c.relowner) AS owner,
      (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0) AS columns,
      (SELECT jsonb_agg(pg_get_constraintdef(k.oid) ORDER BY k.conname) FROM pg_constraint k WHERE k.conrelid=c.oid) AS constraints,
      (SELECT jsonb_agg(pg_get_triggerdef(t.oid) ORDER BY t.tgname) FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal) AS triggers
      FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p') ORDER BY c.relname`);
    const legacyRows=()=>Promise.all(["principal","role","principal_role","capability","role_capability","principal_grant","principal_revoke"].map(
      table=>sql.unsafe("SELECT to_jsonb(t) AS row FROM public.appbasis_permission_"+table+" t WHERE coalesce(to_jsonb(t)->>'capability_id','') NOT LIKE 'ulc-linz:module:irrgeher:%' ORDER BY to_jsonb(t)::text")));
    const originalSchema=await schema(),originalRows=await legacyRows();
    const profiles=new PostgresUlcRoleProfileCatalog(sql,()=>irrgeherPermissionReady(permissions));
    const beforeProfiles=await profiles.read("club");
    const preset=beforeProfiles.profiles.find(p=>p.id==="kindertrainer")!;
    expect(preset).toBeDefined();
    await profiles.save("club","coach",{expectedRevision:beforeProfiles.revision,profile:{...preset,name:"Kindertrainer V24"}});
    const storedBefore=await sql.unsafe("SELECT profiles FROM ulc_linz_permission_profile_catalog WHERE organization_id='club' ORDER BY revision DESC LIMIT 1");
    expect((storedBefore[0]?.profiles as Array<{modules:unknown[]}>).every(p=>p.modules.length===10)).toBe(true);
    await sql.begin(async tx=>{await tx.unsafe(candidate)});
    expect(await schema()).toEqual(originalSchema);
    expect(await legacyRows()).toEqual(originalRows);
    const afterProfiles=await profiles.read("club");
    const oldPreset=afterProfiles.profiles.find(p=>p.id==="kindertrainer")!;
    await profiles.save("club","coach",{expectedRevision:afterProfiles.revision,profile:{...oldPreset,modules:oldPreset.modules.map(m=>m.key==="irrgeher"?{...m,level:"view"}:m)}});
    const storedAfter=await sql.unsafe("SELECT profiles FROM ulc_linz_permission_profile_catalog WHERE organization_id='club' ORDER BY revision");
    expect(storedAfter.map(r=>(r.profiles as Array<{modules:unknown[]}>)[0]?.modules.length)).toEqual([10,11]);
    expect((await profiles.read("club")).profiles.find(p=>p.id==="kindertrainer")?.modules.find(m=>m.key==="irrgeher")?.level).toBe("view");
    expect(await irrgeherPermissionReady(permissions)).toBe(true);
    for(const [i,id] of ids.entries()){
      const before=legacy[i]!;
      expect([await allowed(id,old("view")),await allowed(id,old("edit"))]).toEqual(before);
      const staff=id!=="athlete-user";
      expect([await allowed(id,irg("view")),await allowed(id,irg("edit"))]).toEqual([staff&&before[0]&&before[1],staff&&before[1]]);
    }
    // P2: inactive role inheritance cannot replace explicit rights or grant
    // a view where only one of the two prerequisite direct grants exists.
    expect([await allowed("admin-direct",irg("view")),await allowed("admin-direct",irg("edit"))]).toEqual([true,true]);
    expect([await allowed("admin-direct-edit",irg("view")),await allowed("admin-direct-edit",irg("edit"))]).toEqual([false,true]);
    expect([await allowed("admin-direct-view",irg("view")),await allowed("admin-direct-view",irg("edit"))]).toEqual([false,false]);
    expect([await allowed("admin-inherited",irg("view")),await allowed("admin-inherited",irg("edit"))]).toEqual([false,false]);
    expect(await sql.unsafe("SELECT capability_id FROM appbasis_permission_principal_grant WHERE principal_id='admin-inherited'")).toHaveLength(0);
    expect(await sql.unsafe("SELECT capability_id FROM appbasis_permission_principal_revoke WHERE principal_id='admin-inherited'")).toHaveLength(0);
    await sql.unsafe("UPDATE appbasis_permission_role SET state='active' WHERE role_id='ulc-linz:admin'");
    expect([await allowed("admin-inherited",irg("view")),await allowed("admin-inherited",irg("edit"))]).toEqual([true,true]);
    expect([await allowed("admin-revoked",irg("view")),await allowed("admin-revoked",irg("edit"))]).toEqual([false,false]);
    await sql.unsafe("DELETE FROM appbasis_permission_role_capability WHERE role_id='ulc-linz:admin' AND capability_id='ulc-linz:module:irrgeher:edit'");
    expect(await allowed("admin-inherited",irg("edit"))).toBe(false);
    expect(await allowed("admin-direct",irg("edit"))).toBe(true);
    expect(await allowed("admin-inherited",old("edit"))).toBe(true);
    await sql.unsafe("INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id) VALUES ('coach','ulc-linz:module:kindertraining:edit')");
    expect(await write("attending",1)).toMatchObject({revision:2});
    await sql.unsafe("DELETE FROM appbasis_permission_principal_revoke WHERE principal_id='coach'; INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id) VALUES ('coach','ulc-linz:module:irrgeher:edit')");
    await expect(write("not_attending",2)).rejects.toMatchObject({code:"ULC_TRAINING_ACTOR_WRITE_BLOCKED"});
    expect(await allowed("coach",old("edit"))).toBe(true);
    await expect(sql.begin(async tx=>{await tx.unsafe(candidate)})).rejects.toMatchObject({code:"23505"});
  });
});
