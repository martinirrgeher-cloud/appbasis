import {randomUUID,createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {afterAll,beforeAll,describe,expect,it} from "vitest";
import {createPostgresDatabase} from "@appbasis/database/postgres-provisioning";
import {canonicalTestMigrations} from "./canonical-test-schema";
import {Ap15MasterdataService} from "../worker/ap15-masterdata-service";
import {ap15Actor,assertAp15Access} from "../worker/ap15-access";
import {PostgresAp15Review,recordAp15PersonCreation,type Ap15Sql} from "../worker/ap15-review-postgres";
import {saveAp15GuardedExistingOption,saveAp15GuardedExistingVideo} from "../worker/ap15-legacy-guard";
import {PostgresUlcVideoLabRepository} from "../worker/videolab-postgres";
import {ULC_AP15_SCHEMA_PROBE_SQL} from "../worker/ap15-schema-readiness";
import {PostgresUlcLinzScopePersistence} from "../worker/scope-persistence";

const rootRead=(path:string)=>readFile(new URL("../../../"+path,import.meta.url),"utf8");
const sha=(str:string)=>createHash("sha256").update(str).digest("hex");
it("pins AP15 source-only DDL and the unchanged physical/canonical predecessors",async()=>{
  const contract=JSON.parse(await readFile(new URL("../proposals/ap15/compatibility.json",import.meta.url),"utf8"));
  for(const artifact of [contract.canonicalManifest,contract.independentInventory,contract.ap14,contract.ap13,contract.t29,contract.migration,contract.privacyOverlay,contract.aclContract])
    expect(sha(await rootRead(artifact.path))).toBe(artifact.sha256);
  expect(contract).toMatchObject({status:"source-only",automaticApply:false,requiresSeparateApproval:true,predecessorTableCount:76,targetTableCount:78,migration:{fromVersion:25,version:26}});
});

const url=process.env.DATABASE_URL;
if(!url)it.skip("AP15 requires disposable PostgreSQL via DATABASE_URL",()=>{});
else describe("AP15 isolated proposal, review, reference merge and deletion",()=>{
  const admin=createPostgresDatabase(url).client;
  const name="ap15_"+randomUUID().replaceAll("-","");
  const uri=new URL(url);uri.pathname="/"+name;
  const sql=createPostgresDatabase(uri.toString()).client;
  const db:Ap15Sql={
    unsafe:(query,params)=>sql.unsafe(query,params),
    begin:fn=>sql.begin(async tx=>fn({unsafe:(query,params)=>tx.unsafe(query,params)})),
  };
  let created=false;
  const runtimeRole=name+"_runtime";
  let runtimeRoleCreated=false;
  const trainer={organizationId:"club",identityId:"coach"};
  const reviewer={organizationId:"club",identityId:"admin"};
  const service=new Ap15MasterdataService(db,{
    propose:async(tx,a)=>{await assertAp15Access(tx,a.identityId,"propose","masterdata",a.organizationId);},
    review:async(tx,a)=>{await assertAp15Access(tx,a.identityId,"review","masterdata",a.organizationId);},
  });
  const reviews=new PostgresAp15Review(db);
  beforeAll(async()=>{
    await admin.unsafe("CREATE DATABASE "+name);created=true;
    const manifest=JSON.parse(await readFile(new URL("../appbasis.database.json",import.meta.url),"utf8"));
    for(const path of await canonicalTestMigrations(manifest)){
      const source=await rootRead(path);
      for(const statement of source.split("--> statement-breakpoint"))if(statement.trim())await sql.unsafe(statement);
    }
    const ap13=JSON.parse(await rootRead("apps/ulc-linz/proposals/ap13/compatibility.json"));
    for(const entry of [ap13.physicalPredecessor,...ap13.migrations]){
      const source=await rootRead(entry.path);expect(sha(source)).toBe(entry.sha256);
      for(const statement of source.split("--> statement-breakpoint"))if(statement.trim())await sql.unsafe(statement);
    }
    const t29=await rootRead("tooling/ulc-linz-t29-exercise-options-migration.sql");
    // T29 production file has a database-name guard and live role grants;
    // extract precisely its DDL section for this randomly named disposable DB.
    const from=t29.indexOf("CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option");
    const to=t29.indexOf("WITH orgs AS",from);
    expect(from).toBeGreaterThan(0);expect(to).toBeGreaterThan(from);
    await sql.unsafe(t29.slice(from,to));
    expect((await sql.unsafe("SELECT "+ULC_AP15_SCHEMA_PROBE_SQL+" AS ready"))[0]?.ready).toBeNull();
    const candidate=await rootRead("apps/ulc-linz/proposals/ap15/migrations/0025_ulc_linz_masterdata_review.sql");
    await sql.begin(async tx=>{await tx.unsafe(candidate);});
    await sql.unsafe("CREATE ROLE "+runtimeRole+" NOLOGIN");runtimeRoleCreated=true;
    await sql.unsafe("GRANT USAGE ON SCHEMA public TO "+runtimeRole);
    await sql.unsafe("GRANT SELECT,INSERT,UPDATE ON public.ulc_linz_masterdata_review TO "+runtimeRole);
    await sql.unsafe("GRANT SELECT,INSERT,DELETE ON public.ulc_linz_person_created_event TO "+runtimeRole);
    await sql.unsafe(`
      INSERT INTO public."user"(id,name,email,username) VALUES ('coach','Coach','c@example.invalid','coach'),('admin','Admin','a@example.invalid','admin');
      INSERT INTO appbasis_trainer(id,organization_id,first_name,last_name) VALUES ('t','club','C','Coach');
      INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES ('a','club','A','Athlete');
      INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES ('coach','club','t','trainer'),('admin','club','admin','admin');
      INSERT INTO appbasis_permission_principal(principal_id) VALUES ('coach'),('admin');
      INSERT INTO appbasis_permission_role(role_id) VALUES ('ulc-linz:trainer'),('ulc-linz:admin') ON CONFLICT DO NOTHING;
      INSERT INTO appbasis_permission_capability(capability_id) VALUES ('ulc-linz:module:athletes:view'),('ulc-linz:module:athletes:edit') ON CONFLICT DO NOTHING;
      INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES ('coach','ulc-linz:trainer'),('admin','ulc-linz:admin');
      INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id) VALUES ('coach','ulc-linz:module:athletes:view'),('coach','ulc-linz:module:athletes:edit'),('admin','ulc-linz:module:athletes:edit');
    `);
  },120000);
  afterAll(async()=>{await sql.end();if(created)await admin.unsafe("DROP DATABASE "+name+" WITH (FORCE)");if(runtimeRoleCreated)await admin.unsafe("DROP ROLE "+runtimeRole);await admin.end();});

  it("admits only both exact V26 tables with the non-owning runtime ACL",async()=>{
    const probe=async()=>sql.begin(async tx=>{
      await tx.unsafe("SET LOCAL ROLE "+runtimeRole);
      return (await tx.unsafe("SELECT "+ULC_AP15_SCHEMA_PROBE_SQL+" AS ready"))[0]?.ready;
    });
    expect(await probe()).toBe(true);
    await sql.unsafe("GRANT DELETE ON public.ulc_linz_masterdata_review TO "+runtimeRole);
    try{expect(await probe()).toBe(false);}finally{
      await sql.unsafe("REVOKE DELETE ON public.ulc_linz_masterdata_review FROM "+runtimeRole);
    }
    await sql.unsafe("ALTER TABLE public.ulc_linz_person_created_event ADD COLUMN drift text");
    try{expect(await probe()).toBe(false);}finally{
      await sql.unsafe("ALTER TABLE public.ulc_linz_person_created_event DROP COLUMN drift");
    }
    expect(await probe()).toBe(true);
  });

  it("writes visible proposals, refuses old endpoint bypass and preserves immutable history",async()=>{
    expect(await ap15Actor(db,"coach","propose","masterdata")).toEqual(trainer);
    await expect(ap15Actor(db,"coach","review","masterdata")).rejects.toThrow("AP15_ACCESS_DENIED");
    const c=await service.proposeVideo(trainer,{kind:"discipline",name:"Sprint"},0);
    const item=c.disciplines[0]!;
    expect(item.active).toBe(true);
    expect(await reviews.listPending("club")).toHaveLength(1);
    expect(await reviews.listPending("other")).toHaveLength(0);
    const old=await sql.unsafe("SELECT catalog FROM ulc_linz_video_catalog WHERE organization_id='club' AND revision=1");
    await expect(saveAp15GuardedExistingVideo(db,"coach","club",1,{...c,disciplines:[...c.disciplines,{id:"bypass",name:"Bypass",active:true}]})).rejects.toThrow("AP15_PROPOSAL_REQUIRED");
    await expect(saveAp15GuardedExistingVideo(db,"admin","club",1,{...c,disciplines:[]})).rejects.toThrow("AP15_REVIEW_REQUIRED");
    const result=await service.decideVideo(reviewer,{kind:"discipline",id:item.id,createdRevision:c.revision},{kind:"discipline",id:item.id,action:"rename",name:"60 m"},c.revision);
    expect(result.disciplines[0]?.name).toBe("60 m");
    expect(await new PostgresUlcVideoLabRepository(sql).listCatalog("club")).toMatchObject({revision:2});
    expect(await sql.unsafe("SELECT catalog FROM ulc_linz_video_catalog WHERE organization_id='club' AND revision=1")).toEqual(old);
    expect(await reviews.listPending("club")).toHaveLength(0);
    await expect(service.decideVideo(reviewer,{kind:"discipline",id:item.id,createdRevision:1},{kind:"discipline",id:item.id,action:"confirm"},2)).rejects.toThrow("AP15_REVIEW_CONFLICT");
  });
  it("merges material in both current tables, does not alter another tenant, and retires the source",async()=>{
    const source=await service.proposeOption(trainer,{action:"create",kind:"material",label:"Minihürde"});
    await expect(saveAp15GuardedExistingOption(db,"coach","club","masterdata",{action:"create",kind:"material",label:"Umgehung"})).rejects.toThrow("AP15_PROPOSAL_REQUIRED");
    await sql.unsafe("INSERT INTO ulc_linz_exercise_option(organization_id,kind,key,label) VALUES ('club','material','target','Hürde')");
    for(const table of ["appbasis_exercise_catalog_item","ulc_linz_exercise_catalog_item"]){
      await sql.unsafe(`INSERT INTO ${table}(id,organization_id,name,category_key,equipment) VALUES ($1,'club','Drill','warmup',ARRAY['Band','Minihürde','Hürde','Ball']),($2,'other','Foreign','warmup',ARRAY['Minihürde'])`,[table+"-club",table+"-other"]);
    }
    const merged=await service.decideOption(reviewer,{kind:"material",id:source.key,createdRevision:source.revision},"merge",source.revision,undefined,{id:"target",revision:1});
    expect(merged.isActive).toBe(false);
    for(const table of ["appbasis_exercise_catalog_item","ulc_linz_exercise_catalog_item"]){
      const rows=await sql.unsafe(`SELECT organization_id,equipment FROM ${table} ORDER BY organization_id`);
      expect(rows).toEqual([{organization_id:"club",equipment:["Band","Hürde","Ball"]},{organization_id:"other",equipment:["Minihürde"]}]);
    }
    expect(await sql.unsafe("SELECT status,target_value_id FROM ulc_linz_masterdata_review WHERE organization_id='club' AND value_id=$1",[source.key])).toEqual([{status:"merged",target_value_id:"target"}]);
  });
  it("records new people atomically and cleans personally identifying links on retention/deletion",async()=>{
    await db.begin(async tx=>{await recordAp15PersonCreation(tx,trainer,"athlete","a");});
    expect(await sql.unsafe("SELECT created_by FROM ulc_linz_person_created_event WHERE person_id='a'")).toEqual([{created_by:"coach"}]);
    await sql.unsafe("UPDATE ulc_linz_person_created_event SET created_at=now()-interval '13 months'");
    const scope=new PostgresUlcLinzScopePersistence(sql);
    expect(await scope.purgeExpiredAp15Metadata()).toBe(1);
    await db.begin(async tx=>{await recordAp15PersonCreation(tx,trainer,"athlete","a");});
    await sql.unsafe("DELETE FROM appbasis_athlete WHERE id='a'");
    expect(await sql.unsafe("SELECT person_id FROM ulc_linz_person_created_event")).toHaveLength(0);
    await sql.unsafe("DELETE FROM public.\"user\" WHERE id='coach'");
    expect(await sql.unsafe("SELECT created_by FROM ulc_linz_masterdata_review WHERE organization_id='club' AND created_by IS NOT NULL")).toHaveLength(0);
  });
});
