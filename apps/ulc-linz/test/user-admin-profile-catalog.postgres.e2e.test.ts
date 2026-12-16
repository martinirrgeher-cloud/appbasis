import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { beforeAll,afterAll,describe,expect,it } from "vitest";
import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { canonicalTestMigrations,canonicalTestTableCount } from "./canonical-test-schema";
import { PostgresUlcPermissionProfileCatalog } from "../worker/user-admin-profile-catalog";
import { ULC_USER_ACCESS_MODULES } from "../worker/user-admin-permission-profiles";
const url=process.env.DATABASE_URL;
if(url){const u=new URL(url);
  if(!["postgres:","postgresql:"].includes(u.protocol)||!["localhost","127.0.0.1","::1"].includes(u.hostname)||
    u.port!=="5432"||u.username!=="postgres"||u.pathname!=="/appbasis_identity_e2e")throw Error("AP5.1 refuses non-local PostgreSQL");}
const suite=url?describe:describe.skip;
suite("AP5.1 real PostgreSQL catalog revision and organization isolation",()=>{
  const root=url?createPostgresDatabase(url):null;
  const name="ulc_ap51_"+randomUUID().replaceAll("-","").slice(0,12);
  const target=url?new URL(url):null;if(target)target.pathname="/"+name;
  let database:ReturnType<typeof createPostgresDatabase>|null=null,created=false;
  function client(){if(!database)throw Error("No disposable database");return database.client;}
  function repo(){return new PostgresUlcPermissionProfileCatalog(client());}
  beforeAll(async()=>{
    if(!root||!target)throw Error("Missing local database");
    await root.client.unsafe("CREATE DATABASE "+name);created=true;database=createPostgresDatabase(target.toString());
    const manifest=JSON.parse(await readFile(new URL("../appbasis.database.json",import.meta.url),"utf8"));
    for(const path of await canonicalTestMigrations(manifest)){
      const ddl=await readFile(new URL("../../../"+path,import.meta.url),"utf8");
      for(const sql of ddl.split("--> statement-breakpoint"))if(sql.trim())await client().unsafe(sql);
    }
    const count=await client().unsafe("SELECT count(*)::int AS n FROM pg_catalog.pg_tables WHERE schemaname='public'");
    expect(count[0]?.n).toBe(await canonicalTestTableCount());
    await client().unsafe('INSERT INTO "user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',["ap51-actor","ap51@example.invalid"]);
  },60000);
  afterAll(async()=>{
    if(database)await database.client.end();
    if(created&&root)await root.client.unsafe("DROP DATABASE "+name+" WITH (FORCE)");
    if(root)await root.client.end();
  });
  const modules=ULC_USER_ACCESS_MODULES.map(m=>({key:m.key,level:"none"}));
  function draft(name:string){return {id:null,expectedRevision:0,name,description:"",active:true,sourceRole:"trainer",modules};}
  it("commits exactly one concurrent revision and isolates tenants",async()=>{
    expect((await repo().read("a")).revision).toBe(0);
    const results=await Promise.allSettled([repo().save("a","ap51-actor",draft("A")),repo().save("a","ap51-actor",draft("B"))]);
    expect(results.filter(x=>x.status==="fulfilled")).toHaveLength(1);
    expect(results.filter(x=>x.status==="rejected")).toHaveLength(1);
    const a=await repo().read("a");expect(a.revision).toBe(1);expect(a.profiles).toHaveLength(7);
    expect((await repo().read("b")).revision).toBe(0);
    const audit=await client().unsafe("SELECT actor_principal_id FROM ulc_linz_permission_profile_catalog WHERE organization_id='a'");
    expect(audit[0]?.actor_principal_id).toBe("ap51-actor");
    const grants=await client().unsafe("SELECT count(*)::int AS n FROM appbasis_permission_principal_grant");
    expect(grants[0]?.n).toBe(0);
  });
});
