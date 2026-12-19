import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { PostgresTrainingPlanRepository, TrainingPlanService, type TrainingPlanPostgresClient } from "@appbasis/training-plans";
import { PostgresTrainingBlockRepository, TrainingBlockService } from "@appbasis/training-blocks";
import { PostgresTrainingDocumentationRepository, TrainingDocumentationService } from "@appbasis/training-documentation";
import { PostgresUlcTrainingSessionRepository } from "../worker/training-session-postgres";
import { createTrainingPlanOverviewReader } from "../worker/postgres";
import { canonicalTestMigrations } from "./canonical-test-schema";

const url = process.env.DATABASE_URL;
if (!url) {
  it.skip("AP13 requires disposable PostgreSQL via DATABASE_URL", () => {});
} else describe("AP13 disposable PostgreSQL", () => {
  const admin = createPostgresDatabase(url).client;
  const name = "ap13_" + randomUUID().replaceAll("-", "");
  const uri = new URL(url);
  uri.pathname = "/" + name;
  const sql = createPostgresDatabase(uri.toString()).client;
  let created = false;
  const client: TrainingPlanPostgresClient = {
    unsafe: (query, params) => sql.unsafe(query, params),
    begin: callback => sql.begin(async tx => callback({
      unsafe: (query, params) => tx.unsafe(query, params),
    })),
  };
  async function install(path: string) {
    const source = await readFile(new URL("../../../" + path, import.meta.url), "utf8");
    for (const statement of source.split("--> statement-breakpoint")) {
      if (statement.trim()) await sql.unsafe(statement);
    }
  }
  beforeAll(async () => {
    await admin.unsafe("CREATE DATABASE " + name);
    created = true;
    const manifest = JSON.parse(await readFile(new URL("../appbasis.database.json", import.meta.url),"utf8"));
    for (const path of await canonicalTestMigrations(manifest)) await install(path);
  }, 120000);
  afterAll(async () => {
    await sql.end();
    if (created) await admin.unsafe("DROP DATABASE " + name + " WITH (FORCE)");
    await admin.end();
  });

  it("round trips legacy, empty sections, copy, history, block and documentation and rejects old writers", async () => {
    const plans = new TrainingPlanService({ repository: new PostgresTrainingPlanRepository(client) });
    const blocks = new TrainingBlockService({ repository: new PostgresTrainingBlockRepository(client) });
    const docs = new TrainingDocumentationService({ repository: new PostgresTrainingDocumentationRepository(client) });
    const legacy = await plans.create("org", { subjectId:"a", planDate:"2026-12-01", items:[{kind:"exercise",name:"Alt"}] });
    const old = await blocks.create("org",{name:"Alt",exercises:[{exerciseId:"run"}]});
    await install("apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql");
    await install("apps/ulc-linz/proposals/ap13/training-plans-v4.sql");
    await install("apps/ulc-linz/proposals/ap13/training-blocks-v8.sql");
    expect(await plans.findCurrent("org",legacy.id)).toEqual(legacy);
    expect(await blocks.findCurrent("org",old.id)).toEqual(old);
    const focuses = [{name:"Leer",start:0},{name:"Tempo",start:0},{name:"Ende",start:1}];
    const setDetails = [{amount:"200",unit:"m",repetitions:"2"},{amount:"1",unit:"km",repetitions:"1"}];
    const prescription = {name:"Lauf",sets:"2",amount:null,unit:null,repetitions:null,setDetails};
    const plan = await plans.create("org",{subjectId:"a",planDate:"2026-12-02",note:"Tag",focuses,
      items:[{kind:"exercise",...prescription}]});
    const copy = await plans.copyCurrentTo("org",plan.id,1,"b","2026-12-03");
    expect(await plans.findCurrent("org",copy!.id)).toMatchObject({revision:{focuses,note:"Tag",items:[{setDetails}]}});
    await expect(sql.unsafe("INSERT INTO appbasis_training_plan_revision(organization_id,plan_id,revision,created_at) VALUES ('org',$1,2,now())",[plan.id])).rejects.toMatchObject({code:"23514"});
    await plans.update("org",plan.id,1,{focuses:[],items:[]});
    expect(await plans.findRevision("org",plan.id,1)).toMatchObject({focuses,items:[{setDetails}]});
    const block = await blocks.create("org",{name:"Tempo",exercises:[{exerciseId:"run",prescription}]});
    expect((await blocks.duplicate("org",block.id))?.revision.exercises[0]?.prescription).toEqual(prescription);
    await expect(sql.unsafe("INSERT INTO appbasis_training_block_revision(organization_id,block_id,revision,name,created_at) VALUES ('org',$1,2,'Alt',now())",[block.id])).rejects.toMatchObject({code:"23514"});
    const actualSetDetails = [...setDetails].reverse();
    const doc = await docs.create("org",{subjectId:"a",sessionDate:"2026-12-02",sourcePlanId:plan.id,sourcePlanRevision:1,
      items:[{kind:"exercise",name:"Lauf",plannedSets:"2",actualSets:"2",plannedSetDetails:setDetails,actualSetDetails}]});
    expect(await docs.findCurrent("org",doc.id)).toMatchObject({revision:{items:[{plannedSetDetails:setDetails,actualSetDetails}]}});
  });

  it("locks staff authority, target and scheduled session, preserves actor, calendar and CAS without attendance", async () => {
    await sql.unsafe(`
      INSERT INTO appbasis_training_group(id,organization_id,name,attendance_mode) VALUES ('ulc-linz-irg','club','Renamed','self_registration');
      INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES ('target','club','A','Test');
      INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on)
        VALUES ('club','target','ulc-linz-irg',current_date-30);
      INSERT INTO appbasis_trainer(id,organization_id,first_name,last_name) VALUES ('t','club','B','Test');
      INSERT INTO appbasis_trainer_group_membership(organization_id,trainer_id,group_id) VALUES ('club','t','ulc-linz-irg');
      INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role)
        VALUES ('coach','club','t','trainer'),('admin','club','admin','admin');
      INSERT INTO appbasis_permission_principal(principal_id) VALUES ('coach'),('admin');
      INSERT INTO appbasis_permission_role(role_id) VALUES ('ulc-linz:trainer'),('ulc-linz:admin');
      INSERT INTO appbasis_permission_capability(capability_id) VALUES ('ulc-linz:module:kindertraining:edit');
      INSERT INTO appbasis_permission_role_capability(role_id,capability_id)
        VALUES ('ulc-linz:trainer','ulc-linz:module:kindertraining:edit'),('ulc-linz:admin','ulc-linz:module:kindertraining:edit');
      INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES ('coach','ulc-linz:trainer'),('admin','ulc-linz:admin');
    `);
    const repo = new PostgresUlcTrainingSessionRepository(sql, () => randomUUID(), "require-live-training-actor-transaction");
    const date = new Date().toISOString().slice(0,10);
    const {session} = await repo.ensureScheduledSession("club","kindertraining","ulc-linz-irg",date);
    const write = (actor:string,rev:number|null) => repo.saveRegistration("club",session.id,"target","maybe",rev,actor,null,"Später");
    expect(await write("coach",null)).toMatchObject({updatedByIdentityId:"coach",athleteId:"target",revision:1});
    await expect(write("admin",null)).rejects.toThrow();
    expect(await write("admin",1)).toMatchObject({updatedByIdentityId:"admin",revision:2});
    const overview = createTrainingPlanOverviewReader(sql);
    const intentions = () => overview.listIntentions!("club",["ulc-linz-irg"],date,date,"target");
    expect(await intentions()).toMatchObject([{subjectId:"target",intention:"maybe"}]);
    expect(await overview.listIntentions!("club",["other"],date,date)).toEqual([]);
    await sql.unsafe("DELETE FROM appbasis_trainer_group_membership WHERE trainer_id='t'");
    await expect(write("coach",2)).rejects.toMatchObject({code:"ULC_TRAINING_ACTOR_WRITE_BLOCKED"});
    await sql.unsafe("INSERT INTO ulc_linz_registration_calendar_rule(organization_id,group_id,weekdays_mask,weeks_ahead,deadline_days_before,deadline_local_time,late_mode) VALUES ('club','ulc-linz-irg',127,1,1,'18:00','block')");
    await expect(write("admin",2)).rejects.toMatchObject({code:"UL024"});
    await expect(repo.saveRegistration("club","missing","target","maybe",2,"admin",null)).rejects.toMatchObject({code:"ULC_TRAINING_SCOPE_WRITE_BLOCKED"});
    await sql.unsafe("INSERT INTO ulc_linz_registration_calendar_exception(organization_id,group_id,session_date,kind) VALUES ('club','ulc-linz-irg',$1,'cancelled')",[date]);
    expect(await intentions()).toEqual([]);
    await sql.unsafe(`
      DELETE FROM ulc_linz_registration_calendar_exception WHERE organization_id='club';
      DELETE FROM ulc_linz_registration_calendar_rule WHERE organization_id='club';
      INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES ('member','club','C','Test');
      INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on)
        VALUES ('club','member','ulc-linz-irg',current_date-30);
      INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES ('user','club','member','athlete');
      INSERT INTO ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES ('user','club','member','self');
      INSERT INTO appbasis_permission_principal(principal_id) VALUES ('user');
      INSERT INTO appbasis_permission_role(role_id) VALUES ('ulc-linz:athlete');
      INSERT INTO appbasis_permission_role_capability(role_id,capability_id) VALUES ('ulc-linz:athlete','ulc-linz:module:kindertraining:edit');
      INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES ('user','ulc-linz:athlete');
    `);
    const proxy = () => repo.saveRegistration("club",session.id,"target","attending",2,"user","member");
    expect(await proxy()).toMatchObject({updatedByIdentityId:"user",athleteId:"target",revision:3,note:"Später"});
    await expect(proxy()).rejects.toThrow();
    await sql.unsafe("UPDATE appbasis_athlete_group_membership SET started_on=current_date+2 WHERE athlete_id='target'");
    await expect(write("admin",3)).rejects.toMatchObject({code:"ULC_TRAINING_SCOPE_WRITE_BLOCKED"});
    await sql.unsafe("INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id) VALUES ('user','ulc-linz:module:kindertraining:edit')");
    await expect(repo.saveRegistration("club",session.id,"member","maybe",null,"user")).rejects.toMatchObject({code:"ULC_TRAINING_ACTOR_WRITE_BLOCKED"});
    expect(await sql.unsafe("SELECT * FROM ulc_linz_training_attendance")).toHaveLength(0);
  });
});
