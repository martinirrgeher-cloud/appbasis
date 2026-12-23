import { expect } from "vitest";
import { PostgresAthleteVideoLabAccess, type AthleteAccessSql } from "../worker/athlete-videolab-access";
import { AthleteVideoLabHttp } from "../worker/athlete-videolab-http";
import { PostgresUlcVideoLabRepository, type VideoLabMeasurement } from "../worker/videolab-postgres";
import type { UlcLinzCurrentIdentity } from "../worker/authorization";

/** Executed by the isolated real PostgreSQL suite after applying the candidate
 * migration. All IDs are synthetic and disjoint from existing fixtures. */
export async function assertAthleteVideoLabFlow(sql:AthleteAccessSql){
  const org="ath-vl-club",otherOrg="ath-vl-other",actor="ath-vl-admin",id="ath-vl-user",own="ath-vl-own",team="ath-vl-team",outside="ath-vl-outside",group="ath-vl-group";
  await sql.unsafe("INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,$1,'Test')",[own,org]);
  for(const name of [actor,id]){
    await sql.unsafe('INSERT INTO "user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[name,name+"@example.invalid"]);
    await sql.unsafe("INSERT INTO appbasis_identity_security_state(identity_id,must_change_password,password_changed_at) VALUES($1,false,now())",[name]);
    await sql.unsafe(`UPDATE "user" SET updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE id=$1`,[name]);
    await sql.unsafe("UPDATE appbasis_identity_security_state SET updated_at=clock_timestamp() AT TIME ZONE 'UTC' WHERE identity_id=$1",[name]);
    await sql.unsafe("INSERT INTO appbasis_permission_principal(principal_id) VALUES($1)",[name]);
    const role=name===actor?"admin":"athlete";
    await sql.unsafe("INSERT INTO appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+role]);
    await sql.unsafe("INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[name,"ulc-linz:"+role]);
    await sql.unsafe("INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$3,$4)",[name,org,name===actor?"ath-vl-admin-subject":own,role]);
  }
  for(const cap of ["athletes:edit","videolab_statistics:view","videolab_statistics:edit"]){
    await sql.unsafe("INSERT INTO appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:module:"+cap]);
  }
  await sql.unsafe("INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id) VALUES($1,'ulc-linz:module:athletes:edit')",[actor]);
  // Deliberately pre-existing hidden grant: it must not enable an unconfigured athlete.
  await sql.unsafe("INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id) VALUES($1,'ulc-linz:module:videolab_statistics:view')",[id]);
  await sql.unsafe("INSERT INTO ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES($1,$2,$3,'self')",[id,org,own]);
  const repo=new PostgresUlcVideoLabRepository(sql);
  for(const [a,o] of [[own,org],[team,org],[outside,org],["ath-vl-foreign",otherOrg]] as const){
    if(a!==own)await sql.unsafe("INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,$1,'Test')",[a,o]);
    expect(await repo.setAthleteSelection(o,a,true,false)).toBe(true);
  }
  await sql.unsafe("INSERT INTO appbasis_training_group(id,organization_id,name) VALUES($1,$2,'Test group')",[group,org]);
  await sql.unsafe("INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES($1,$2,$3,current_date-2)",[org,team,group]);
  expect(await repo.saveCatalog(org,0,{disciplines:[{id:"d60",name:"60 m",active:true}],schemas:[{id:"vl-60",name:"Sprint",active:true,disciplineIds:["d60"],labels:["10 m","Ziel"]}]})).not.toBeNull();
  const service=new PostgresAthleteVideoLabAccess(sql),http=new AthleteVideoLabHttp(sql);
  const current:UlcLinzCurrentIdentity={identity:{identityId:id,username:id,displayName:id,contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(),updatedAt:new Date(),passwordChangedAt:new Date(),disabledAt:null,accountStatus:"active"},access:"full",sessionToken:"test"};
  async function call(path:string,method="GET",body?:unknown,token?:string){
    const url=new URL("https://club.example/api/modules/videolab"+path);
    const headers=new Headers();if(token){headers.set("Authorization","Bearer "+token);headers.set("Origin","https://holy-base-908c.martin-irrgeher.workers.dev");}
    const request=new Request(url,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
    const result=await http.handle(request,url,async()=>current);if(!result)throw new Error("athlete request fell through");return result;
  }
  expect((await call("/statistics/access")).status).toBe(403);
  expect((await call("/link","POST")).status).toBe(403);
  expect((await service.admin(org,actor,id)).config.revision).toBe(0);
  await expect(service.admin(otherOrg,actor,id)).rejects.toMatchObject({code:"DENIED"});
  await expect(service.admin(org,id,actor)).rejects.toMatchObject({code:"DENIED"});
  const ownScope={kind:"own"};const config={revision:0,connection:ownScope,statistics:{level:"edit",scope:ownScope}};
  await expect(service.admin(org,actor,id,{...config,connection:{kind:"groups",groupIds:["foreign-group"]}})).rejects.toMatchObject({code:"INVALID"});
  const saved=await service.admin(org,actor,id,config);expect(saved.config.revision).toBe(1);
  await expect(service.admin(org,actor,id,config)).rejects.toMatchObject({code:"STALE"});
  const link=await call("/link","POST");expect(link.status).toBe(200);
  const token=new URLSearchParams(new URL((await link.json() as {url:string}).url).hash.slice(1)).get("ulcSyncToken")!;
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect((await call("/catalog")).status).toBe(403);
  const data=await call("/athletes","GET",undefined,token);expect(data.status).toBe(200);expect((await data.json() as {athletes:{id:string}[]}).athletes.map(a=>a.id)).toEqual([own]);
  function measurement(run:string,athleteId:string):VideoLabMeasurement & {includeInStatistics:true}{return {id:run,athleteId,disciplineId:"d60",catalogRevision:1,discipline:"60 m",schemaId:"vl-60",schemaName:"Sprint",recordedAt:"2026-12-14T17:00:00.000Z",recordedSource:"manual",durationMs:1800,revisionMs:1765730000000,note:"Test",marks:[{id:"start",type:"start",label:"Start",comment:"",videoMs:1000,cumulativeMs:0,segmentMs:0},{id:"mid",type:"split",label:"10 m",comment:"",videoMs:1700,cumulativeMs:700,segmentMs:700},{id:"finish",type:"finish",label:"Ziel",comment:"",videoMs:2800,cumulativeMs:1800,segmentMs:1100}],includeInStatistics:true};}
  expect((await call("/measurements","POST",measurement("ath-vl-foreign-run",outside),token)).status).toBe(403);
  expect((await call("/measurements","POST",measurement("ath-vl-own-run",own),token)).status).toBe(200);
  expect(await repo.save(org,measurement("ath-vl-outside-run",outside))).toBe(true);
  expect((await call("/measurements","POST",measurement("ath-vl-outside-run",own),token)).status).toBe(403);
  const stats=await call("/statistics?from=2026-12-01&to=2026-12-31");expect(stats.status).toBe(200);expect((await stats.json() as {results:{id:string}[]}).results.map(r=>r.id)).toEqual(["ath-vl-own-run"]);
  expect((await call("/statistics/ath-vl-outside-run","DELETE",{removeFromStatistics:true})).status).toBe(403);
  expect((await call("/measurements/ath-vl-outside-run","DELETE",{removeFromStatistics:true},token)).status).toBe(403);
  expect((await call("/measurements/ath-vl-own-run","DELETE",{removeFromStatistics:true},token)).status).toBe(200);
  const change=await service.admin(org,actor,id,{revision:1,connection:{kind:"groups",groupIds:[group]},statistics:{level:"view",scope:{kind:"organization"}}});expect(change.config.revision).toBe(2);
  expect(await repo.authorize(token)).toBeNull();
  const next=await call("/link","POST");expect(next.status).toBe(200);
  const token2=new URLSearchParams(new URL((await next.json() as {url:string}).url).hash.slice(1)).get("ulcSyncToken")!;
  expect((await (await call("/athletes","GET",undefined,token2)).json() as {athletes:{id:string}[]}).athletes.map(a=>a.id)).toEqual([team]);
  expect((await call("/measurements","POST",measurement("ath-vl-denied-write",team),token2)).status).toBe(403);
  await sql.unsafe("UPDATE appbasis_athlete_group_membership SET ended_on=current_date-1 WHERE organization_id=$1 AND athlete_id=$2 AND group_id=$3",[org,team,group]);
  expect((await (await call("/athletes","GET",undefined,token2)).json() as {athletes:unknown[]}).athletes).toEqual([]);
  await service.admin(org,actor,id,{revision:2,connection:null,statistics:{level:"none",scope:null}});
  expect(await repo.authorize(token2)).toBeNull();expect((await call("/statistics/access")).status).toBe(403);expect((await call("/link","POST")).status).toBe(403);
  const history=await sql.unsafe("SELECT revision,actor_principal_id FROM ulc_linz_athlete_module_scope WHERE identity_id=$1 ORDER BY revision",[id]);expect(history).toEqual([1,2,3].map(revision=>({revision,actor_principal_id:actor})));
}
