import { assertAthleteVideoLabFlow } from "./athlete-videolab-flow";
import v27Contract from "../proposals/athlete-module-access/compatibility.json";
import { assertAthleteRoleChangeFlow } from "./athlete-role-change-flow";
import { assertV27PrivacyFlow } from "./athlete-v27-privacy-flow";
import { randomUUID } from "node:crypto";
import { PostgresUlcRoleProfileCatalog, initialRoleProfiles, activeRoleProfiles } from "../worker/role-profile-catalog";
import { ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL } from "../worker/role-profile-schema-readiness";
import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import {
  PostgresUlcVideoLabRepository,
  type VideoLabMeasurement,
} from "../worker/videolab-postgres";

/**
 * VL-DB-01: an actual fresh-install / v20 integration check in a disposable
 * local PostgreSQL DB. It does NOT connect to Stage or Production.
 */
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl) {
  const u = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(u.protocol) ||
      !["localhost", "127.0.0.1", "::1"].includes(u.hostname) ||
      u.port !== "5432" || u.username !== "postgres" ||
      u.pathname !== "/appbasis_identity_e2e") {
    throw new Error("VL-DB-01 refuses non-local or persistent PostgreSQL.");
  }
}

const suite = databaseUrl ? describe : describe.skip;
const ORGANIZATION = "vl-organization";
const OTHER_ORGANIZATION = "vl-other-organization";
const ATHLETE = "vl-athlete";
const OTHER_ATHLETE = "vl-other-athlete";
const TRAINING_MARKED = "vl-training-marked";
const REMAINING = "vl-remains";

function measurement(id: string, athleteId: string, revisionMs = 1765730000000): VideoLabMeasurement {
  return {
    id,
    athleteId,
    disciplineId: "d60",
    catalogRevision: 1,
    discipline: "60 m",
    schemaId: "vl-60",
    schemaName: "Sprint 60 m",
    recordedAt: "2026-12-14T17:00:00.000Z",
    recordedSource: "metadata",
    durationMs: 1800,
    revisionMs,
    note: "Techniktest",
    marks: [
      { id: "vl-start", type: "start", label: "Start", comment: "", videoMs: 1000, cumulativeMs: 0, segmentMs: 0 },
      { id: "vl-mid", type: "split", label: "10 m", comment: "", videoMs: 1700, cumulativeMs: 700, segmentMs: 700 },
      { id: "vl-finish", type: "finish", label: "Ziel", comment: "", videoMs: 2800, cumulativeMs: 1800, segmentMs: 1100 },
    ],
  };
}

suite("VL-DB-01 VideoLab isolation / deletion / grants on disposable PostgreSQL", () => {
  const root = databaseUrl ? createPostgresDatabase(databaseUrl) : null;
  const name = "ulc_vl_v20_" + randomUUID().replaceAll("-", "").slice(0, 12);
  const target = databaseUrl ? new URL(databaseUrl) : null;
  if (target) target.pathname = "/" + name;
  let database: ReturnType<typeof createPostgresDatabase> | null = null;
  let created = false;

  function client() {
    if (!database) throw new Error("VideoLab disposable DB not ready.");
    return database.client;
  }
  function repository() {
    return new PostgresUlcVideoLabRepository(client());
  }
  async function count(id: string) {
    const rows = await client().unsafe(
      "SELECT count(*)::int AS count FROM ulc_linz_video_measurement WHERE id=$1", [id],
    );
    return Number(rows[0]?.count);
  }

  beforeAll(async () => {
    if (!root || !target) throw new Error("Missing local PostgreSQL.");
    const existing = await root.client.unsafe("SELECT 1 FROM pg_database WHERE datname=$1", [name]);
    if (existing.length) throw new Error("VL-DB-01 refuses a reused database.");
    await root.client.unsafe("CREATE DATABASE " + name);
    created = true;
    database = createPostgresDatabase(target.toString());

    const manifest = JSON.parse(await readFile(
      new URL("../appbasis.database.json", import.meta.url), "utf8",
    )) as { owners: { id: string; schemaVersion: number; migrations: string[] }[] };
    const paths = manifest.owners.flatMap(owner => owner.migrations);
    const lifecycle = manifest.owners.find(owner => owner.id === "ulc-linz-lifecycle");
    if (paths.length !== 53 || new Set(paths).size !== 53 ||
        lifecycle?.schemaVersion !== 24 || lifecycle.migrations.length !== 24 ||
        paths.at(-2) !== "apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql" ||
        paths.at(-1) !== "apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql")
      throw new Error("VL-DB-01 refuses unexpected v20 source manifest.");
    for (const path of paths) {
      // Rehearse the upgrade with real pre-existing role grants and revokes,
      // not merely a fresh database whose permission tables are empty.
      if(path.endsWith("0021_ulc_linz_videolab_statistics_permission.sql")) await seedLegacyStatisticsRights();
      const ddl = await readFile(new URL("../../../" + path, import.meta.url), "utf8");
      for (const statement of ddl.split("--> statement-breakpoint")) {
        if (statement.trim()) await client().unsafe(statement);
      }
    }
    const tables = await client().unsafe(
      "SELECT count(*)::int AS n FROM pg_catalog.pg_tables WHERE schemaname='public'",
    );
    expect(Number(tables[0]?.n)).toBe(75);
    // Emit only schema metadata on a mismatch, never a measurement or credentials.
    const definitions=await client().unsafe("SELECT conname,pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE conname IN ('ulc_video_distance_shape','ulc_video_distance_catalog_shape') ORDER BY conname");
    expect(await repository().distanceAvailable(),JSON.stringify(definitions)).toBe(true);
    expect(await repository().listCatalog(ORGANIZATION)).toEqual({revision:0,disciplines:[],schemas:[]});
    const catalog={disciplines:[{id:"d60",name:"60 m",active:true}],schemas:[{id:"vl-60",name:"Sprint 60 m",active:true,disciplineIds:["d60"],labels:["10 m","Ziel"]}]};
    expect((await repository().saveCatalog(ORGANIZATION,0,catalog))?.revision).toBe(1);
    expect((await repository().saveCatalog(OTHER_ORGANIZATION,0,catalog))?.revision).toBe(1);
    for (const [id, org] of [
      [ATHLETE, ORGANIZATION], [OTHER_ATHLETE, OTHER_ORGANIZATION],
      [TRAINING_MARKED, ORGANIZATION], [REMAINING, ORGANIZATION],
    ] as const) {
      await client().unsafe(
        "INSERT INTO appbasis_athlete(id, organization_id, first_name, last_name) VALUES($1,$2,'VideoLab','Test')",
        [id, org],
      );
    }
    expect(await repository().listAthletes(ORGANIZATION)).toEqual([]);
    for(const id of [ATHLETE,TRAINING_MARKED,REMAINING]){
      expect(await repository().setAthleteSelection(ORGANIZATION,id,true,false)).toBe(true);
    }
    expect(await repository().setAthleteSelection(OTHER_ORGANIZATION,OTHER_ATHLETE,true,false)).toBe(true);
    await client().unsafe(
      `INSERT INTO "user"(id,name,email,username,banned) VALUES('vl-test-trainer','VideoLab Test','vl-test@example.invalid','vl-test-trainer',false)`,
    );
    await client().unsafe(
      `INSERT INTO appbasis_identity_security_state(identity_id,must_change_password,password_changed_at) VALUES('vl-test-trainer',false,now())`,
    );
    await client().unsafe(
      "INSERT INTO ulc_linz_membership(identity_id, organization_id, subject_id, source_role) VALUES($1,$2,$3,'trainer')",
      ["vl-test-trainer", ORGANIZATION, "vl-test-subject"],
    );
  }, 60_000);

  afterAll(async () => {
    if (database) { await database.client.end(); database = null; }
    if (created && root) await root.client.unsafe("DROP DATABASE " + name + " WITH (FORCE)");
    if (root) await root.client.end();
  });

  async function seedLegacyStatisticsRights() {
    for(const role of ["admin","trainer","functionary","athlete","parent"]){
      await client().unsafe("INSERT INTO appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+role]);
    }
    for(const action of ["view","edit"]){
      const cap="ulc-linz:module:athletes:"+action;
      await client().unsafe("INSERT INTO appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",[cap]);
      await client().unsafe("INSERT INTO appbasis_permission_role_capability(role_id,capability_id) VALUES('ulc-linz:admin',$1) ON CONFLICT DO NOTHING",[cap]);
    }
    for(const [suffix,role,active,grants,revokes] of [
      ["admin","admin",true,[],["edit"]],
      ["trainer","trainer",true,["view","edit"],[]],
      ["viewer","functionary",true,["view","edit"],["edit"]],
      ["denied","trainer",true,[],[]],
      ["inactive","trainer",false,["view","edit"],[]],
      ["athlete","athlete",true,["view","edit"],[]],
      ["parent","parent",true,["view","edit"],[]],
    ] as const){
      const id="vl-legacy-"+suffix;
      await client().unsafe('INSERT INTO "user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[id,id+"@example.invalid"]);
      await client().unsafe("INSERT INTO appbasis_permission_principal(principal_id) VALUES($1)",[id]);
      await client().unsafe("INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[id,"ulc-linz:"+role]);
      await client().unsafe("INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role,active,ended_at) VALUES($1,$2,$1,$3,$4,CASE WHEN $4::boolean THEN NULL ELSE now() END)",[id,ORGANIZATION,role,active]);
      for(const action of grants) await client().unsafe("INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id) VALUES($1,$2)",[id,"ulc-linz:module:athletes:"+action]);
      for(const action of revokes) await client().unsafe("INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id) VALUES($1,$2)",[id,"ulc-linz:module:athletes:"+action]);
    }
  }

  it("preserves effective legacy organization rights without granting statistics to athlete, parent or inactive members",async()=>{
    const grants=await client().unsafe("SELECT principal_id,capability_id FROM appbasis_permission_principal_grant WHERE principal_id LIKE 'vl-legacy-%' AND capability_id LIKE 'ulc-linz:module:videolab_statistics:%' ORDER BY principal_id,capability_id");
    expect(grants).toEqual([
      {principal_id:"vl-legacy-trainer",capability_id:"ulc-linz:module:videolab_statistics:edit"},
      {principal_id:"vl-legacy-trainer",capability_id:"ulc-linz:module:videolab_statistics:view"},
      {principal_id:"vl-legacy-viewer",capability_id:"ulc-linz:module:videolab_statistics:view"},
    ]);
    const admin=await client().unsafe("SELECT capability_id FROM appbasis_permission_role_capability WHERE role_id='ulc-linz:admin' AND capability_id LIKE 'ulc-linz:module:videolab_statistics:%' ORDER BY capability_id");
    expect(admin.map(x=>x.capability_id)).toEqual(["ulc-linz:module:videolab_statistics:edit","ulc-linz:module:videolab_statistics:view"]);
    const revoked=await client().unsafe("SELECT capability_id FROM appbasis_permission_principal_revoke WHERE principal_id='vl-legacy-admin' AND capability_id LIKE 'ulc-linz:module:videolab_statistics:%'");
    expect(revoked.map(x=>x.capability_id)).toEqual(["ulc-linz:module:videolab_statistics:edit"]);
  });

  it("AP5.1 seeds exact defaults and serializes concurrent profile saves without changing principal rights",async()=>{
    const structure=await client().unsafe("SELECT ("+ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL+") AS ready");
    // Metadata-only diagnostics for this isolated fixture. Never print data rows.
    const constraints=await client().unsafe("SELECT conname,contype,convalidated,pg_get_constraintdef(oid,true) AS definition FROM pg_catalog.pg_constraint WHERE conrelid='public.ulc_linz_permission_profile_catalog'::regclass ORDER BY conname");
    expect(structure[0]?.ready,JSON.stringify(constraints)).toBe(true);
    // Disposable PostgreSQL only. A similarly named but altered constraint
    // must not be accepted as the reviewed v24 relation.
    await client().begin(async tx=>{
      await tx.unsafe("ALTER TABLE ulc_linz_permission_profile_catalog DROP CONSTRAINT ulc_role_profile_revision_check");
      await tx.unsafe("ALTER TABLE ulc_linz_permission_profile_catalog ADD CONSTRAINT ulc_role_profile_revision_check CHECK (revision >= 0)");
      expect((await tx.unsafe("SELECT ("+ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL+") AS ready"))[0]?.ready).toBe(false);
      await tx.unsafe("ALTER TABLE ulc_linz_permission_profile_catalog DROP CONSTRAINT ulc_role_profile_revision_check");
      await tx.unsafe("ALTER TABLE ulc_linz_permission_profile_catalog ADD CONSTRAINT ulc_role_profile_revision_check CHECK (revision > 0)");
    });
    const service=new PostgresUlcRoleProfileCatalog(client());
    const initial=await service.read(ORGANIZATION);
    expect(initial).toEqual({available:true,revision:1,profiles:initialRoleProfiles()});
    const rights=async()=>Promise.all([
      client().unsafe("SELECT principal_id,role_id FROM appbasis_permission_principal_role ORDER BY principal_id,role_id"),
      client().unsafe("SELECT principal_id,capability_id FROM appbasis_permission_principal_grant ORDER BY principal_id,capability_id"),
      client().unsafe("SELECT principal_id,capability_id FROM appbasis_permission_principal_revoke ORDER BY principal_id,capability_id"),
    ]);
    const before=await rights();
    const template=initial.profiles.find(p=>p.id==="kindertrainer")!;
    const custom={...template,id:randomUUID(),name:"AP5.1 Testvorlage"};
    const concurrent=await Promise.allSettled([
      service.save(ORGANIZATION,"vl-legacy-admin",{expectedRevision:1,profile:custom}),
      service.save(ORGANIZATION,"vl-legacy-admin",{expectedRevision:1,profile:{...custom,id:randomUUID(),name:"AP5.1 Zweite Testvorlage"}}),
    ]);
    expect(concurrent.filter(x=>x.status==="fulfilled")).toHaveLength(1);
    const rejected=concurrent.find(x=>x.status==="rejected");
    expect(rejected).toMatchObject({status:"rejected",reason:{code:"STALE"}});
    const current=await service.read(ORGANIZATION);
    expect(current.revision).toBe(2);
    expect(current.profiles).toHaveLength(7);
    const added=current.profiles.find(p=>p.name.startsWith("AP5.1"))!;
    const inactive=await service.save(ORGANIZATION,"vl-legacy-admin",{expectedRevision:2,profile:{...added,active:false}});
    expect(activeRoleProfiles(inactive,"trainer").map(p=>p.id)).not.toContain(added.id);
    expect((await service.read(OTHER_ORGANIZATION)).profiles).toEqual(initialRoleProfiles());
    expect(await rights()).toEqual(before);
    const history=await client().unsafe("SELECT revision,actor_principal_id FROM ulc_linz_permission_profile_catalog WHERE organization_id=$1 ORDER BY revision",[ORGANIZATION]);
    expect(history).toEqual([{revision:1,actor_principal_id:"system:ap5.1-initial"},{revision:2,actor_principal_id:"vl-legacy-admin"},{revision:3,actor_principal_id:"vl-legacy-admin"}]);
  });

  it("writes a current scoped run, supports replay and rejects older revisions", async () => {
    const repo = repository();
    const run = measurement("vl-current", ATHLETE);
    expect(await repo.save(ORGANIZATION, run)).toBe(true);
    expect(await repo.save(ORGANIZATION, run)).toBe(true);
    expect(await count(run.id)).toBe(1);
    expect(await repo.save(ORGANIZATION, measurement(run.id, ATHLETE, run.revisionMs - 1))).toBe(false);
    const listed = await repo.list(ORGANIZATION, "2026-12-14", "2026-12-14");
    expect(listed.map(item => item.id)).toContain(run.id);
    expect(listed[0]?.marks).toEqual(run.marks);
  });

  it("filters athlete collections inside PostgreSQL for own, selected group and organization scopes", async () => {
    const repo = repository();
    const identity = "vl-scoped-actor", group = "vl-scoped-group";
    await client().unsafe("INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$3,'athlete')", [identity,ORGANIZATION,ATHLETE]);
    await client().unsafe("INSERT INTO ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES($1,$2,$3,'self')", [identity,ORGANIZATION,ATHLETE]);
    await client().unsafe("INSERT INTO appbasis_training_group(id,organization_id,name) VALUES($1,$2,'Scoped group')", [group,ORGANIZATION]);
    await client().unsafe("INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES($1,$2,$3,current_date-1)", [ORGANIZATION,REMAINING,group]);
    await client().unsafe("INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES($1,$2,$3,current_date+2)", [ORGANIZATION,TRAINING_MARKED,group]);
    try {
      const assignment = {organizationId:ORGANIZATION,identityId:identity,moduleKey:"videolab" as const,scope:{kind:"own" as const}};
      expect((await repo.listAthletesScoped(ORGANIZATION,assignment)).map(x=>x.id)).toEqual([ATHLETE]);
      const groupAssignment = {...assignment,scope:{kind:"groups" as const,groupIds:[group]}};
      expect((await repo.listAthletesScoped(ORGANIZATION,groupAssignment)).map(x=>x.id)).toEqual([REMAINING]);
      const clubAssignment = {...assignment,scope:{kind:"organization" as const}};
      expect((await repo.listAthletesScoped(ORGANIZATION,clubAssignment)).map(x=>x.id).sort()).toEqual([ATHLETE,REMAINING,TRAINING_MARKED].sort());
      await expect(repo.listAthletesScoped(OTHER_ORGANIZATION,clubAssignment)).rejects.toThrow();
      expect(await repo.save(ORGANIZATION,measurement("vl-scoped-own",ATHLETE))).toBe(true);
      expect(await repo.save(ORGANIZATION,measurement("vl-scoped-group",REMAINING))).toBe(true);
      const stats = async (value: typeof assignment | typeof groupAssignment | typeof clubAssignment) => (await repo.listStatisticsScoped(ORGANIZATION,"2026-12-14","2026-12-14",{...value,moduleKey:"videolab_statistics"})).map(x=>x.id);
      expect(await stats(assignment)).toContain("vl-scoped-own");
      expect(await stats(assignment)).not.toContain("vl-scoped-group");
      expect(await stats(groupAssignment)).toContain("vl-scoped-group");
      expect(await stats(groupAssignment)).not.toContain("vl-scoped-own");
      expect(await repo.setAthleteSelection(ORGANIZATION,REMAINING,false,true)).toBe(true);
      expect(await stats(groupAssignment)).toEqual([]);
      expect(await repo.listAthletesScoped(ORGANIZATION,groupAssignment)).toEqual([]);
      expect(await repo.setAthleteSelection(ORGANIZATION,REMAINING,true,false)).toBe(true);
      await client().unsafe("UPDATE appbasis_training_group SET is_active=false WHERE id=$1",[group]);
      expect(await repo.listAthletesScoped(ORGANIZATION,groupAssignment)).toEqual([]);
      expect(await stats(groupAssignment)).toEqual([]);
      await client().unsafe("UPDATE ulc_linz_membership SET active=false,ended_at=now() WHERE identity_id=$1",[identity]);
      expect(await repo.listAthletesScoped(ORGANIZATION,clubAssignment)).toEqual([]);
      expect(await stats(clubAssignment)).toEqual([]);
    } finally {
      await repo.remove(ORGANIZATION,"vl-scoped-own");
      await repo.remove(ORGANIZATION,"vl-scoped-group");
      await client().unsafe("DELETE FROM appbasis_athlete_group_membership WHERE organization_id=$1 AND group_id=$2",[ORGANIZATION,group]);
      await client().unsafe("DELETE FROM appbasis_training_group WHERE organization_id=$1 AND id=$2",[ORGANIZATION,group]);
      await client().unsafe("DELETE FROM ulc_linz_subject_scope WHERE identity_id=$1",[identity]);
      await client().unsafe("DELETE FROM ulc_linz_membership WHERE identity_id=$1",[identity]);
    }
  });

  it("permanently deletes only a scoped result and blocks all later revisions including concurrent replay", async () => {
    const repo = repository();
    const run = measurement("vl-permanent-delete", ATHLETE);
    expect(await repo.save(ORGANIZATION, run)).toBe(true);
    await repo.removePermanently(OTHER_ORGANIZATION, run.id);
    expect(await count(run.id)).toBe(1);
    const [replay, deletion] = await Promise.allSettled([
      repo.save(ORGANIZATION, { ...run, revisionMs: run.revisionMs + 1 }),
      repo.removePermanently(ORGANIZATION, run.id),
    ]);
    expect(deletion.status).toBe("fulfilled");
    expect(["fulfilled","rejected"]).toContain(replay.status);
    await repo.removePermanently(ORGANIZATION, run.id);
    expect(await count(run.id)).toBe(0);
    await expect(repo.save(ORGANIZATION, { ...run, revisionMs: run.revisionMs + 2 }))
      .rejects.toThrow("VideoLab measurement permanently deleted.");
    expect((await repo.list(ORGANIZATION,"2026-12-14","2026-12-14")).map(x=>x.id)).not.toContain(run.id);
    expect(await repo.save(ORGANIZATION, measurement("vl-new-after-delete", ATHLETE))).toBe(true);
  });

  it("defaults to opt-in, denies cross-organization and stale checkbox changes, retains history when disabled",async()=>{
    const repo=repository();
    const id="vl-opt-in-test";
    await client().unsafe("INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Opt','In')",[id,ORGANIZATION]);
    expect(await repo.athleteSelection(ORGANIZATION,id)).toBe(false);
    expect(await repo.athleteSelection(OTHER_ORGANIZATION,id)).toBeNull();
    expect((await repo.listAthletes(ORGANIZATION)).map(x=>x.id)).not.toContain(id);
    expect(await repo.save(ORGANIZATION,measurement("vl-not-enabled",id))).toBe(false);
    expect(await repo.setAthleteSelection(OTHER_ORGANIZATION,id,true,false)).toBe(false);
    expect(await repo.setAthleteSelection(ORGANIZATION,id,true,false)).toBe(true);
    expect(await repo.setAthleteSelection(ORGANIZATION,id,true,false)).toBe(false);
    expect((await repo.listAthletes(ORGANIZATION)).map(x=>x.id)).toContain(id);
    expect(await repo.save(ORGANIZATION,measurement("vl-enabled",id))).toBe(true);
    expect(await repo.setAthleteSelection(ORGANIZATION,id,false,true)).toBe(true);
    expect(await repo.athleteSelection(ORGANIZATION,id)).toBe(false);
    await expect(client().unsafe("INSERT INTO ulc_linz_video_athlete_selection(organization_id,athlete_id,enabled) VALUES($1,$2,true)",[OTHER_ORGANIZATION,id])).rejects.toThrow();
    expect((await repo.listAthletes(ORGANIZATION)).map(x=>x.id)).not.toContain(id);
    expect(await repo.save(ORGANIZATION,measurement("vl-disabled",id))).toBe(false);
    expect(await count("vl-enabled")).toBe(1);
  });

  it("does not allow cross-organization writes, reads, deletes or athlete reassignment", async () => {
    const repo = repository();
    expect(await repo.save(ORGANIZATION, measurement("vl-wrong-org", OTHER_ATHLETE))).toBe(false);
    expect(await repo.save(OTHER_ORGANIZATION, measurement("vl-other", OTHER_ATHLETE))).toBe(true);
    expect((await repo.list(ORGANIZATION, "2026-12-14", "2026-12-14")).map(r => r.id))
      .not.toContain("vl-other");
    await repo.remove(ORGANIZATION, "vl-other");
    expect(await count("vl-other")).toBe(1);
    await expect(repo.save(ORGANIZATION, measurement("vl-current", REMAINING, 1765730000001)))
      .rejects.toThrow();
    expect(await count("vl-current")).toBe(1);
  });

  it("uses immutable central catalog revisions, rejects mismatches and concurrent stale edits",async()=>{
    const repo=repository();
    const catalog=await repo.listCatalog(ORGANIZATION);
    const changed={disciplines:catalog.disciplines.map(x=>({...x,name:"Sprint 60"})),schemas:catalog.schemas};
    const [a,b]=await Promise.all([repo.saveCatalog(ORGANIZATION,1,changed),repo.saveCatalog(ORGANIZATION,1,changed)]);
    expect([a,b].filter(Boolean)).toHaveLength(1);
    expect((await repo.listCatalog(ORGANIZATION)).revision).toBe(2);
    expect((await repo.listCatalog(OTHER_ORGANIZATION)).revision).toBe(1);
    expect(await repo.save(ORGANIZATION,measurement("vl-offline-old",REMAINING))).toBe(true);
    expect(await repo.save(ORGANIZATION,{...measurement("vl-wrong-definition",REMAINING),discipline:"Invented"})).toBe(false);
    expect(await repo.save(ORGANIZATION,{...measurement("vl-new-revision",REMAINING),discipline:"Sprint 60",catalogRevision:2})).toBe(true);
    expect(await repo.save(OTHER_ORGANIZATION,{...measurement("vl-foreign-revision",OTHER_ATHLETE),catalogRevision:2})).toBe(false);
    expect((await repo.list(ORGANIZATION,"2026-12-14","2026-12-14")).find(x=>x.id==="vl-offline-old")?.discipline).toBe("60 m");
  });

  it("stores, validates, preserves on legacy writes and explicitly removes one distance",async()=>{
    const repo=repository(),catalog=await repo.listCatalog(ORGANIZATION);
    // Reuse the exact current revision later only via old snapshot; no global test revision change.
    const ds={id:"step3",name:"3. Schritt",active:true,disciplineIds:["d60"]};
    const updated=await repo.saveCatalog(ORGANIZATION,catalog.revision,{disciplines:catalog.disciplines,schemas:catalog.schemas,distanceSchemas:[ds]});
    expect(updated?.distanceSchemas).toEqual([ds]);
    const legacyCatalog=await repo.saveCatalog(ORGANIZATION,updated!.revision,{disciplines:updated!.disciplines,schemas:updated!.schemas});
    expect(legacyCatalog?.distanceSchemas).toEqual([ds]);
    // Legacy edits must not create an invalid catalog by orphaning preserved distance associations.
    await expect(repo.saveCatalog(ORGANIZATION,legacyCatalog!.revision,{disciplines:[],schemas:[]})).rejects.toThrow("INVALID_DISTANCE_SCHEMA");
    expect(await repo.listCatalog(ORGANIZATION)).toEqual(legacyCatalog);
    await client().unsafe("ALTER TABLE public.ulc_linz_video_measurement DISABLE TRIGGER ulc_video_distance_fence");
    try{expect(await repo.distanceAvailable()).toBe(false);}finally{await client().unsafe("ALTER TABLE public.ulc_linz_video_measurement ENABLE TRIGGER ulc_video_distance_fence");}
    expect(await repo.distanceAvailable()).toBe(true);
    // Same-name, validated constraints with the same tokens but weaker semantics must fail.
    const checkRows=await client().unsafe("SELECT c.conname,pg_get_constraintdef(c.oid,true) AS definition FROM pg_constraint c WHERE c.conrelid IN ('public.ulc_linz_video_measurement'::regclass,'public.ulc_linz_video_catalog'::regclass) AND c.conname IN ('ulc_video_distance_shape','ulc_video_distance_catalog_shape')");
    for(const [table,name,from,to] of [
      ["ulc_linz_video_measurement","ulc_video_distance_shape"," > 0::numeric"," >= 0::numeric"],
      ["ulc_linz_video_catalog","ulc_video_distance_catalog_shape"," <= 250"," <= 250 OR true"],
    ] as const){
      const definition=String(checkRows.find(row=>row.conname===name)?.definition);
      const weakened=definition.replace(from,to);
      expect(weakened).not.toBe(definition);
      await client().unsafe("ALTER TABLE public."+table+" DROP CONSTRAINT "+name);
      try{
        await client().unsafe("ALTER TABLE public."+table+" ADD CONSTRAINT "+name+" "+weakened);
        expect(await repo.distanceAvailable()).toBe(false);
      }finally{
        await client().unsafe("ALTER TABLE public."+table+" DROP CONSTRAINT IF EXISTS "+name);
        await client().unsafe("ALTER TABLE public."+table+" ADD CONSTRAINT "+name+" "+definition);
      }
      expect(await repo.distanceAvailable()).toBe(true);
    }
    const run={...measurement("vl-distance-one",ATHLETE),catalogRevision:updated!.revision,discipline:updated!.disciplines[0]!.name,distancePolicy:"single-distance-m-v1" as const,distance:{schemaId:ds.id,schemaName:ds.name,meters:1.86}};
    expect(await repo.save(ORGANIZATION,run)).toBe(true);
    const get=async()=>(await repo.list(ORGANIZATION,"2026-12-14","2026-12-14")).find(x=>x.id===run.id)?.distance;
    expect(await get()).toEqual(run.distance);
    expect(await repo.save(ORGANIZATION,{...run,distance:{...run.distance,schemaId:"unknown"},revisionMs:run.revisionMs+1})).toBe(false);
    const {distance,distancePolicy,...legacy}=run;
    expect(await repo.save(ORGANIZATION,{...legacy,revisionMs:run.revisionMs+2})).toBe(true);
    expect(await get()).toEqual(distance);
    expect(await repo.save(ORGANIZATION,{...run,distance:null,revisionMs:run.revisionMs+3})).toBe(true);
    expect(await get()).toBeNull();
    await expect(client().unsafe("UPDATE ulc_linz_video_measurement SET distance_result=$2::jsonb WHERE id=$1",[run.id,JSON.stringify({...distance,schemaName:"wrong"})])).rejects.toThrow();
    await repo.remove(ORGANIZATION,run.id);
  });

  it("authorizes only active membership and supports explicit grant revocation", async () => {
    const repo = repository();
    const first = await repo.issueGrant(ORGANIZATION, "vl-test-trainer");
    if (!first) throw new Error("Eligible account grant was refused");
    expect(first.token).toMatch(/^[a-f0-9]{64}$/);
    expect(await repo.authorize(first.token)).toEqual({
      identityId: "vl-test-trainer", organizationId: ORGANIZATION,
    });
    await repo.revoke(first.token, ORGANIZATION);
    expect(await repo.authorize(first.token)).toBe(null);
    const second = await repo.issueGrant(ORGANIZATION, "vl-test-trainer");
    if (!second) throw new Error("Eligible account grant was refused");
    await client().unsafe(
      "UPDATE ulc_linz_membership SET active=false, ended_at=now() WHERE identity_id=$1",
      ["vl-test-trainer"],
    );
    expect(await repo.authorize(second.token)).toBe(null);
    await client().unsafe("UPDATE ulc_linz_membership SET active=true, ended_at=NULL, updated_at=clock_timestamp() WHERE identity_id=$1",["vl-test-trainer"]);
    expect(await repo.authorize(second.token)).toBe(null);
  });

  it("invalidates old grants on block, unblock, password recovery and disabled security state", async()=>{
    const repo=repository(),id="vl-test-trainer";
    const grant=await repo.issueGrant(ORGANIZATION,id);
    if(!grant)throw new Error("Expected eligible account");
    expect(await repo.authorize(grant.token)).not.toBeNull();
    await client().unsafe(`UPDATE "user" SET banned=true,updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE id=$1`,[id]);
    expect(await repo.authorize(grant.token)).toBeNull();
    expect(await repo.issueGrant(ORGANIZATION,id)).toBeNull();
    await client().unsafe(`UPDATE "user" SET banned=false,updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE id=$1`,[id]);
    expect(await repo.authorize(grant.token)).toBeNull();
    const recovery=await repo.issueGrant(ORGANIZATION,id);
    if(!recovery)throw new Error("Expected recovered account");
    await client().unsafe("UPDATE appbasis_identity_security_state SET must_change_password=true,password_changed_at=NULL,updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE identity_id=$1",[id]);
    expect(await repo.authorize(recovery.token)).toBeNull();
    expect(await repo.issueGrant(ORGANIZATION,id)).toBeNull();
    await client().unsafe("UPDATE appbasis_identity_security_state SET must_change_password=false,password_changed_at=clock_timestamp() AT TIME ZONE 'UTC',updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE identity_id=$1",[id]);
    expect(await repo.authorize(recovery.token)).toBeNull();
    const next=await repo.issueGrant(ORGANIZATION,id);
    if(!next)throw new Error("Expected new grant after password change");
    expect(await repo.authorize(next.token)).not.toBeNull();
    await client().unsafe("UPDATE appbasis_identity_security_state SET disabled_at=clock_timestamp() AT TIME ZONE 'UTC',updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE identity_id=$1",[id]);
    expect(await repo.authorize(next.token)).toBeNull();
    expect(await repo.issueGrant(ORGANIZATION,id)).toBeNull();
    await client().unsafe("UPDATE appbasis_identity_security_state SET disabled_at=NULL,updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE identity_id=$1",[id]);
    expect(await repo.authorize(next.token)).toBeNull();
  });

  it("upgrades the V26 physical projection to V27 and exercises VideoLab and role changes", async()=>{
    for(const role of ["admin","trainer"])await client().unsafe("INSERT INTO appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+role]);
    for(const action of ["view","edit"])await client().unsafe("INSERT INTO appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:module:kindertraining:"+action]);
    for(const entry of v27Contract.predecessorOverlays){
      let source=await readFile(new URL("../../../"+entry.path,import.meta.url),"utf8");
      if(entry.path.includes("t29-exercise-options"))source=source.slice(source.indexOf("CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option"),source.indexOf("WITH orgs AS"));
      await client().begin(async tx=>{for(const statement of source.split("--> statement-breakpoint"))if(statement.trim())await tx.unsafe(statement);});
    }
    const tableCount=async()=>Number((await client().unsafe("SELECT count(*) AS n FROM pg_tables WHERE schemaname='public'"))[0]?.n);
    expect(await tableCount()).toBe(v27Contract.predecessorTableCount);
    const ddl=await readFile(new URL("../proposals/athlete-module-access/migrations/0026_ulc_linz_athlete_module_scope.sql",import.meta.url),"utf8");
    await client().begin(async tx=>{for(const statement of ddl.split("--> statement-breakpoint"))if(statement.trim())await tx.unsafe(statement);});
    expect(await tableCount()).toBe(v27Contract.targetTableCount);
    await assertAthleteVideoLabFlow({unsafe:(query,parameters)=>client().unsafe(query,parameters),begin:run=>client().begin(tx=>run({unsafe:(query,parameters)=>tx.unsafe(query,parameters)}))});
    await assertAthleteRoleChangeFlow({unsafe:(query,parameters)=>client().unsafe(query,parameters),begin:run=>client().begin(tx=>run({unsafe:(query,parameters)=>tx.unsafe(query,parameters)}))});
    await assertV27PrivacyFlow({unsafe:(query,parameters)=>client().unsafe(query,parameters),begin:run=>client().begin(tx=>run({unsafe:(query,parameters)=>tx.unsafe(query,parameters)}))});
  },60_000);

  it("erases runs immediately on both independent athlete deletion markers", async () => {
    const repo = repository();
    expect(await repo.save(ORGANIZATION, measurement("vl-delete-master", ATHLETE))).toBe(true);
    expect(await repo.save(ORGANIZATION, measurement("vl-delete-training", TRAINING_MARKED))).toBe(true);
    expect(await repo.save(ORGANIZATION, measurement("vl-keep-neighbor", REMAINING))).toBe(true);
    await client().unsafe(
      "INSERT INTO appbasis_athletes_deletion(entity_type,entity_id,organization_id,completed_at,purge_after) VALUES('athlete',$1,$2,now(),now()+interval '35 days')",
      [ATHLETE, ORGANIZATION],
    );
    expect(await count("vl-delete-master")).toBe(0);
    // The app-level master-data filter refuses this write before the SQL fence.
    expect(await repo.save(ORGANIZATION, measurement("vl-after-master-marker", ATHLETE)))
      .toBe(false);
    await client().unsafe(
      "INSERT INTO ulc_linz_training_subject_deletion(organization_id,athlete_id,completed_at,purge_after) VALUES($1,$2,now(),now()+interval '840 hours')",
      [ORGANIZATION, TRAINING_MARKED],
    );
    expect(await count("vl-delete-training")).toBe(0);
    expect(await repo.save(ORGANIZATION, measurement("vl-after-training-marker", TRAINING_MARKED))).toBe(false);
    expect(await repo.setAthleteSelection(ORGANIZATION,TRAINING_MARKED,true,false)).toBe(false);
    expect(await repo.setAthleteSelection(ORGANIZATION,ATHLETE,true,false)).toBe(false);
    expect(await client().unsafe("SELECT athlete_id FROM ulc_linz_video_athlete_selection WHERE athlete_id IN ($1,$2)",[ATHLETE,TRAINING_MARKED])).toHaveLength(0);
    expect(await count("vl-keep-neighbor")).toBe(1);
    expect(await count("vl-other")).toBe(1);
  });
});
