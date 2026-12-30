/** Invoked ONLY by the existing isolated K2 PG18 rehearsal while its disposable
 * database exists. No production binding. Only the test's schema readiness
 * function is replaced, with the exact reference catalog and real non-owner
 * ACL predicate. All authorization, locks, DML and permission/audit writes
 * below use the actual application adapter and actual PostgreSQL.
 */
import {describe,expect,it,vi} from "vitest";
import {createPostgresDatabase} from "../../../packages/database/src/client.ts";
import {PostgresAthleteModuleDelegation,lockUnifiedModuleActor,resolveBoundUnifiedModuleAccess,assertBoundUnifiedTarget,readDelegatedAthleteSubjectIds,withDelegatedAthleteTarget,withDelegatedAthleteScope} from "../worker/athlete-module-delegation-postgres";
import {createUnifiedMasterdataRuntime} from "../worker/unified-masterdata-runtime";
import {createScopedAthleteYouthRuntime} from "../worker/athlete-youth-runtime";
import {createAthleteSharedModuleRuntime} from "../worker/athlete-shared-module-runtime";
import {PostgresAthleteSharedModuleHttp} from "../worker/athlete-shared-module-http";
import type {AthleteAccessSql} from "../worker/athlete-videolab-access";
import type {UlcLinzCurrentIdentity} from "../worker/authorization";
import {PostgresUlcT07EightOwnerInspector} from "../worker/t07-eight-owner-reconciliation";
import {ATHLETE_DELEGATION_MODULES} from "../worker/athlete-module-delegation";
import {can,capabilityId,principalId,PostgresPermissionStore,type PermissionPostgresClient} from "@appbasis/permissions";
import {PostgresUlcLinzScopePersistence} from "../worker/scope-persistence";
import {withActiveTrainerMembership} from "../worker/active-trainer-module-access";
import {createUlcLinzExerciseCatalogAccessService} from "../worker/exercise-catalog-access";
import {createUlcLinzTrainingBlocksAccessService} from "../worker/training-blocks-access";
import {createUlcLinzCountdownAccessService} from "../worker/countdown-access";
import {exportV28DelegationAccount,purgeExpiredV28DelegationMetadata} from "../worker/athlete-v28-protected-privacy";
import {V28_TABLE,V28_PROTECTED_ACL_SQL,ULC_V28_EXPECTED_FINGERPRINT,ulcV28FingerprintPinned} from "../worker/v28-schema-contract";

const testActivation=vi.hoisted(()=>({protected:false}));
vi.mock("../worker/v28-schema-contract",async importOriginal=>{
  const real=await importOriginal<typeof import("../worker/v28-schema-contract")>();
  return {...real,
    ulcV28FingerprintPinned:()=>testActivation.protected,
    ulcV28CatalogShapeSql:()=>testActivation.protected
      ? `(${real.V28_TENANT_FENCE_SQL}) AND COALESCE((SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9' FROM (${real.V28_CATALOG_SQL}) v),false)`
      : real.ulcV28CatalogShapeSql(),
    ulcV28RuntimeReadinessSql:()=>`SELECT
    current_database() ~ '^ulc_k2_integrity_[a-f0-9]{12}$'
    AND current_user='v28_func_'||right(current_database(),12)
    AND (${real.V28_TENANT_FENCE_SQL}) AND (${real.V28_RUNTIME_ACL_SQL})
    AND COALESCE((SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9'
      FROM (${real.V28_CATALOG_SQL}) v),false) AS ready`};
});

// Production requires neondb/canonical login and an independently reviewed
// seal. This test substitutes ONLY the binding with the verified disposable
// role; it never creates those canonical roles or uses production secrets.
vi.mock("../worker/protected-retention-binding",async importOriginal=>{
  const real=await importOriginal<typeof import("../worker/protected-retention-binding")>();
  return {...real,assertProtectedRetentionBinding:async(sql:Parameters<typeof real.assertProtectedRetentionBinding>[0],runtimeRole:string)=>{
    const rows=await sql.unsafe(`SELECT current_database() ~ '^ulc_k2_integrity_[a-f0-9]{12}$'
      AND current_user='v28_priv_'||right(current_database(),12) AND session_user='postgres'
      AND NOT pg_has_role(current_user,'postgres','MEMBER') AS ready`);
    if(!testActivation.protected||runtimeRole!=="ulc_linz_application"||rows.length!==1||rows[0]?.ready!==true)throw Error("isolated protected binding denied");
  }};
});

const fixtureUrl=process.env.ULC_V28_FUNCTIONAL_DATABASE_URL;
const current=(id:string):UlcLinzCurrentIdentity=>({
  identity:{identityId:id,username:id,displayName:"Synthetic",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(0),updatedAt:new Date(0),passwordChangedAt:new Date(0),disabledAt:null,accountStatus:"active"},
  access:"full",sessionToken:"synthetic-no-session"
});
function checkedFixtureUrl(){
  if(!fixtureUrl)throw Error("isolated functional fixture missing");
  const u=new URL(fixtureUrl), parent=new URL(process.env.DATABASE_URL??"invalid");
  if(!["localhost","127.0.0.1","::1"].includes(u.hostname)||u.port!=="5432"||
    u.username!=="postgres"||!/^\/ulc_k2_integrity_[a-f0-9]{12}$/.test(u.pathname)||
    parent.hostname!==u.hostname||parent.port!==u.port||parent.username!==u.username||
    parent.password!==u.password||parent.pathname!=="/appbasis_identity_e2e")throw Error("isolated functional DB fence denied");
  return {url:fixtureUrl,u};
}
function signal(){
  let resolve!:()=>void;
  const promise=new Promise<void>(done=>{resolve=done;});
  return {promise,resolve};
}
const suite=fixtureUrl?describe:describe.skip;
suite("AP24 V28 real isolated functional adapter",()=>{
  it("binds grants, scopes, targets, revocation, stale epoch and failed-write rollback in real transactions",async()=>{
    const {url,u}=checkedFixtureUrl();
    expect(ULC_V28_EXPECTED_FINGERPRINT).toBe("f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9");
    expect(ulcV28FingerprintPinned()).toBe(false);
    const db=createPostgresDatabase(url);
    const role="v28_func_"+u.pathname.slice(-12),org="v28-func-org",other="v28-func-other",
      admin="v28-func-admin",athlete="v28-func-athlete",guest="v28-func-guest",
      self="v28-func-self",team="v28-func-team",outside="v28-func-outside",foreign="v28-func-foreign",group="v28-func-group";
    const rollback=new Error("rollback isolated functional fixture");
    try{
      expect((await db.client.unsafe("SELECT current_database() AS name"))[0]?.name).toBe(u.pathname.slice(1));
      await expect(db.client.begin(async outer=>{
        const q=(s:string,p:(string|number|boolean|null)[]=[])=>outer.unsafe(s,p);
        await q("CREATE ROLE "+role+" NOLOGIN NOINHERIT");
        for(const [id,tenant] of [[self,org],[team,org],[outside,org],[foreign,other]] as const)
          await q("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','Fixture')",[id,tenant]);
        for(const [id,tenant,subject,source] of [[admin,org,admin,"admin"],[athlete,org,self,"athlete"],[guest,other,foreign,"athlete"]] as const){
          await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[id,id+"@example.invalid"]);
          await q("INSERT INTO public.appbasis_identity_security_state(identity_id,must_change_password) VALUES($1,false)",[id]);
          await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$3,$4)",[id,tenant,subject,source]);
          await q("INSERT INTO public.appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+source]);
          await q("INSERT INTO public.appbasis_permission_principal(principal_id) VALUES($1)",[id]);
          await q("INSERT INTO public.appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[id,"ulc-linz:"+source]);
        }
        for(const cap of ["athletes:edit","u12:view","u12:edit","countdown:view","training_planning:view","training_blocks:view","training_blocks:edit"])
          await q("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:module:"+cap]);
        await q("INSERT INTO public.appbasis_permission_role_capability(role_id,capability_id) VALUES('ulc-linz:admin','ulc-linz:module:athletes:edit') ON CONFLICT DO NOTHING");
        await q("INSERT INTO public.appbasis_permission_principal_grant(principal_id,capability_id) VALUES($1,'ulc-linz:module:training_planning:view')",[athlete]);
        await q("INSERT INTO public.ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES($1,$2,$3,'self')",[athlete,org,self]);
        await q("INSERT INTO public.appbasis_training_group(id,organization_id,name) VALUES($1,$2,'Synthetic')",[group,org]);
        await q("INSERT INTO public.ulc_linz_training_module_group(organization_id,module_id,group_id) VALUES($1,'u12',$2)",[org,group]);
        for(const id of [self,team])await q("INSERT INTO public.appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES($1,$2,$3,'2020-01-01')",[org,id,group]);

        await q("GRANT USAGE ON SCHEMA public TO "+role);
        await q('GRANT SELECT ON public."user",public.appbasis_identity_security_state,public.ulc_linz_membership,public.appbasis_permission_principal,public.appbasis_permission_role,public.appbasis_permission_role_capability,public.appbasis_permission_capability,public.appbasis_permission_principal_role,public.appbasis_permission_principal_grant,public.appbasis_permission_principal_revoke,public.ulc_linz_user_role_change,public.appbasis_athlete,public.appbasis_training_group,public.appbasis_athlete_group_membership,public.ulc_linz_subject_scope,public.ulc_linz_training_module_group TO '+role);
        for(const [table,column] of [['"user"','name'],['appbasis_identity_security_state','updated_at'],['ulc_linz_membership','updated_at'],['appbasis_permission_principal','principal_id'],['appbasis_permission_role','description'],['appbasis_athlete','first_name'],['appbasis_training_group','name'],['appbasis_athlete_group_membership','started_on'],['ulc_linz_subject_scope','created_at'],['ulc_linz_training_module_group','group_id']])
          await q("GRANT UPDATE ("+column+") ON public."+table+" TO "+role);
        await q("GRANT SELECT,INSERT ON public."+V28_TABLE+" TO "+role);
        await q("GRANT INSERT,DELETE ON public.appbasis_permission_principal_grant,public.appbasis_permission_principal_revoke TO "+role);
        await q("GRANT INSERT ON public.appbasis_permission_administration_audit TO "+role);
        await q("GRANT USAGE ON SEQUENCE public.appbasis_permission_administration_audit_event_id_seq TO "+role);
        // Each call is a real PostgreSQL subtransaction with a real non-owner.
        // On failure PostgreSQL rolls back both preceding DML and role changes.
        const begin=async <T>(run:(tx:PermissionPostgresClient)=>Promise<T>):Promise<T>=>outer.savepoint(async sp=>{
          await sp.unsafe("SET LOCAL ROLE "+role);
          const result=await run(sp as unknown as PermissionPostgresClient);
          await sp.unsafe("RESET ROLE");return result;
        }) as unknown as Promise<T>;
        const sql={begin} as unknown as AthleteAccessSql;
        const service=new PostgresAthleteModuleDelegation(sql,["u12","countdown","training_blocks"]);
        const caller=current(athlete);
        const config={moduleKey:"u12",revision:0,roleRevision:0,level:"edit",scope:{kind:"groups",groupIds:[group]}};
        const read=()=>begin(tx=>readDelegatedAthleteSubjectIds(tx,caller,org,"u12"));
        const denied={code:"DENIED"};
        await expect(read()).rejects.toMatchObject(denied);
        await expect(service.adminConfiguration(org,admin,guest,config)).rejects.toMatchObject(denied);
        await service.adminConfiguration(org,admin,athlete,config);
        expect(await read()).toEqual([self,team].sort());
        const input={organizationId:org,moduleKey:"u12" as const,action:"edit" as const};
        const op=vi.fn(async()=>true);
        await expect(withDelegatedAthleteTarget(sql,caller,input,async()=>({kind:"subject",subjectId:team}),op)).resolves.toBe(true);
        await expect(withDelegatedAthleteTarget(sql,caller,input,async()=>({kind:"subject",subjectId:outside}),op)).rejects.toMatchObject(denied);
        await expect(withDelegatedAthleteTarget(sql,caller,input,async()=>({kind:"subject",subjectId:foreign}),op)).rejects.toMatchObject(denied);
        expect(op).toHaveBeenCalledTimes(1);

        // Permission administration reaches the real audit INSERT after replacing
        // grants. Revoking just that INSERT proves a DB error rolls back all
        // earlier permission changes and does not append a delegation revision.
        await q("REVOKE INSERT ON public.appbasis_permission_administration_audit FROM "+role);
        await expect(service.adminConfiguration(org,admin,athlete,{...config,revision:1,level:"none",scope:null})).rejects.toMatchObject({code:"42501"});
        expect(await read()).toEqual([self,team].sort());
        expect((await q("SELECT count(*)::int AS n FROM public."+V28_TABLE+" WHERE identity_id=$1 AND module_key='u12'",[athlete]))[0]?.n).toBe(1);
        await q("GRANT INSERT ON public.appbasis_permission_administration_audit TO "+role);
        await service.adminConfiguration(org,admin,athlete,{...config,revision:1,level:"none",scope:null});
        await expect(read()).rejects.toMatchObject(denied);
        expect((await q("SELECT count(*)::int AS n FROM public.appbasis_permission_principal_grant WHERE principal_id=$1 AND capability_id='ulc-linz:module:training_planning:view'",[athlete]))[0]?.n).toBe(1);
        await service.adminConfiguration(org,admin,athlete,{...config,revision:2});
        expect(await read()).toEqual([self,team].sort());
        await q("INSERT INTO public.ulc_linz_user_role_change(identity_id,revision,organization_id,previous_role,next_role,actor_principal_id) VALUES($1,1,$2,'trainer','athlete',$3)",[athlete,org,admin]);
        await expect(read()).rejects.toMatchObject(denied);
        await expect(service.adminConfiguration(org,admin,athlete,{...config,revision:3})).rejects.toMatchObject({code:"STALE"});
        await service.adminConfiguration(org,admin,athlete,{...config,revision:3,roleRevision:1});
        expect(await read()).toEqual([self,team].sort());
        expect((await q("SELECT count(*)::int AS n FROM public.appbasis_permission_administration_audit WHERE actor_principal_id=$1 AND target_id=$2",[admin,athlete]))[0]?.n).toBe(4);
        // Protected helper functions, with actual SQL and isolated non-owner
        // rights. Only the canonical production binding/role labels are
        // translated in the test. No signed production session is simulated.
        const privacyRole="v28_priv_"+u.pathname.slice(-12);
        await q("CREATE ROLE "+privacyRole+" NOLOGIN NOINHERIT");
        await q("GRANT USAGE ON SCHEMA public TO "+privacyRole);
        await q('GRANT SELECT ON public."user",public.appbasis_identity_security_state,public.ulc_linz_membership,public.appbasis_permission_principal,public.appbasis_permission_role,public.appbasis_permission_role_capability,public.appbasis_permission_capability,public.appbasis_permission_principal_role,public.appbasis_permission_principal_grant,public.appbasis_permission_principal_revoke TO '+privacyRole);
        for(const [table,column] of [['"user"','name'],['appbasis_identity_security_state','updated_at'],['ulc_linz_membership','updated_at'],['appbasis_permission_principal','principal_id'],['appbasis_permission_role','description']])
          await q("GRANT UPDATE ("+column+") ON public."+table+" TO "+privacyRole);
        await q("GRANT SELECT,DELETE ON public."+V28_TABLE+" TO "+privacyRole);
        await q("GRANT UPDATE (actor_principal_id) ON public."+V28_TABLE+" TO "+privacyRole);
        await q("GRANT INSERT ON public.ulc_linz_lifecycle_audit TO "+privacyRole);
        await q("GRANT USAGE ON SEQUENCE public.ulc_linz_lifecycle_audit_event_id_seq TO "+privacyRole);
        const privacySql={begin:async <T>(run:(tx:PermissionPostgresClient)=>Promise<T>):Promise<T>=>outer.savepoint(async sp=>{
          await sp.unsafe("SET LOCAL ROLE "+privacyRole);
          const delegate={unsafe:(query:string,parameters?:(string|number|boolean|null)[])=>{
            if(query.includes(V28_PROTECTED_ACL_SQL)){
              expect(parameters).toEqual(["public."+V28_TABLE,"ulc_linz_application","neondb_owner"]);
              return sp.unsafe(query,["public."+V28_TABLE,role,"postgres"]);
            }
            return sp.unsafe(query,parameters??[]);
          }} as unknown as PermissionPostgresClient;
          const result=await run(delegate);
          await sp.unsafe("RESET ROLE");return result;
        }) as unknown as Promise<T>} as unknown as AthleteAccessSql;
        const exportRequest={confirmation:"EXPORT-ULC-V28-ONE-ACCOUNT",organizationId:org,identityId:athlete};
        const retentionRequest={confirmation:"PURGE-ULC-V28-ORG-METADATA",organizationId:org};
        testActivation.protected=true;
        try{
          const data=await exportV28DelegationAccount(privacySql,"ulc_linz_application",current(admin),exportRequest);
          expect(data.delegationHistory.map(row=>row.revision)).toEqual([1,2,3,4]);
          expect(data.delegationHistory.every(row=>!Object.hasOwn(row,"actor_principal_id")&&!Object.hasOwn(row,"actorPrincipalId"))).toBe(true);
          await expect(exportV28DelegationAccount(privacySql,"ulc_linz_application",current(admin),{...exportRequest,identityId:guest})).rejects.toThrow("EXPORT_DENIED");
          await expect(exportV28DelegationAccount(privacySql,"ulc_linz_application",current(athlete),exportRequest)).rejects.toMatchObject(denied);
          await q("REVOKE INSERT ON public.ulc_linz_lifecycle_audit FROM "+privacyRole);
          await expect(exportV28DelegationAccount(privacySql,"ulc_linz_application",current(admin),exportRequest)).rejects.toMatchObject({code:"42501"});
          await q("GRANT INSERT ON public.ulc_linz_lifecycle_audit TO "+privacyRole);
          expect((await q("SELECT count(*)::int AS n FROM public.ulc_linz_lifecycle_audit WHERE actor_principal_id=$1 AND target_identity_id=$2 AND reason='v28-delegation-account'",[admin,athlete]))[0]?.n).toBe(1);
          await q("UPDATE public."+V28_TABLE+" SET created_at='2024-01-01' WHERE identity_id=$1",[athlete]);
          await q("INSERT INTO public."+V28_TABLE+"(identity_id,organization_id,module_key,revision,role_revision,state,level,scope,actor_principal_id,created_at) VALUES($1,$2,'u12',1,0,'active','view',$4::jsonb,$3,'2024-01-01')",[guest,other,admin,JSON.stringify({kind:"own"})]);
          const cutoff=new Date("2026-12-26T00:00:00Z");
          await expect(purgeExpiredV28DelegationMetadata(privacySql,"ulc_linz_application",current(admin),retentionRequest,cutoff)).resolves.toBe(4);
          await expect(purgeExpiredV28DelegationMetadata(privacySql,"ulc_linz_application",current(admin),retentionRequest,cutoff)).resolves.toBe(0);
          const after=await q("SELECT revision,actor_principal_id FROM public."+V28_TABLE+" WHERE identity_id=$1",[athlete]);
          expect(after.map(row=>({...row}))).toEqual([{revision:4,actor_principal_id:null}]);
          expect((await q("SELECT actor_principal_id FROM public."+V28_TABLE+" WHERE identity_id=$1",[guest]))[0]?.actor_principal_id).toBe(admin);
        }finally{testActivation.protected=false;}
        expect(ULC_V28_EXPECTED_FINGERPRINT).toBe("f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9");
        const countdown={moduleKey:"countdown",revision:0,roleRevision:1,level:"view",scope:{kind:"personal"}};
        await service.adminConfiguration(org,admin,athlete,countdown);
        await expect(service.authorizePersonalCountdown(caller)).resolves.toBe(true);
        await service.adminConfiguration(org,admin,athlete,{...countdown,revision:1,level:"none",scope:null});
        await expect(service.authorizePersonalCountdown(caller)).resolves.toBe(false);
        // A real delegated block mutation uses the outer authorization
        // transaction for its catalog reference reads and all writes.
        // Old plain listItems attempted a forbidden SET TRANSACTION here.
        const exercise="v28-func-exercise";
        await q("INSERT INTO public.appbasis_exercise_catalog_item(id,organization_id,name,category_key) VALUES($1,$2,'Synthetic sprint','speed')",[exercise,org]);
        await q("GRANT SELECT ON public.ulc_linz_exercise_option,public.appbasis_exercise_catalog_item,public.appbasis_exercise_catalog_parameter,public.appbasis_exercise_catalog_audience,public.appbasis_exercise_catalog_video,public.appbasis_exercise_catalog_similarity TO "+role);
        await q("GRANT SELECT,INSERT ON public.appbasis_training_block,public.appbasis_training_block_revision,public.appbasis_training_block_revision_item,public.appbasis_training_block_revision_item_parameter TO "+role);
        await q("GRANT UPDATE ON public.appbasis_training_block TO "+role);
        const blockConfig={moduleKey:"training_blocks",revision:0,roleRevision:1,level:"edit",scope:{kind:"shared"}};
        await service.adminConfiguration(org,admin,athlete,blockConfig);
        const blockAccess={organizationId:org,moduleKey:"training_blocks" as const,action:"edit" as const};
        const block=await withDelegatedAthleteTarget(sql,caller,blockAccess,async()=>({kind:"shared"}),async tx=>{
          const runtime=await createAthleteSharedModuleRuntime(tx,org,"standard-module-protected-production");
          return runtime.trainingBlocks.create(org,{name:"AP24 synthetic block",audienceId:group,exercises:[{exerciseId:exercise}]});
        });
        expect(block.revision.exercises.map(item=>item.exerciseId)).toEqual([exercise]);
        expect((await q("SELECT count(*)::int AS n FROM public.appbasis_training_block_revision_item WHERE organization_id=$1 AND block_id=$2 AND exercise_id=$3",[org,block.id,exercise]))[0]?.n).toBe(1);
        await expect(withDelegatedAthleteTarget(sql,caller,blockAccess,async()=>({kind:"shared"}),async tx=>{
          const runtime=await createAthleteSharedModuleRuntime(tx,org,"standard-module-protected-production");
          return runtime.trainingBlocks.create(org,{name:"AP24 invalid block",audienceId:group,exercises:[{exerciseId:"missing-exercise"}]});
        })).rejects.toMatchObject({code:"ULC_TRAINING_BLOCK_REFERENCE_INVALID"});
        expect((await q("SELECT count(*)::int AS n FROM public.appbasis_training_block WHERE organization_id=$1",[org]))[0]?.n).toBe(1);
        // AP24.1 runs the full unified store on the same disposable real
        // non-owner connection. No separate migration or database is needed.
        const trainer="v28-func-trainer";
        await q("INSERT INTO public.appbasis_trainer(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','Trainer')",[trainer,org]);
        await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[trainer,trainer+"@example.invalid"]);
        await q("INSERT INTO public.appbasis_identity_security_state(identity_id,must_change_password) VALUES($1,false)",[trainer]);
        await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$1,'trainer')",[trainer,org]);
        await q("INSERT INTO public.appbasis_permission_role(role_id) VALUES('ulc-linz:trainer') ON CONFLICT DO NOTHING");
        await q("INSERT INTO public.appbasis_permission_principal(principal_id) VALUES($1)",[trainer]);
        await q("INSERT INTO public.appbasis_permission_principal_role(principal_id,role_id) VALUES($1,'ulc-linz:trainer')",[trainer]);
        for(const key of [...ATHLETE_DELEGATION_MODULES,"videolab","videolab_statistics"]){
          for(const action of (key==="videolab"?["view"]:["view","edit"]))
            await q("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:module:"+key+":"+action]);
        }
        await q("GRANT SELECT, INSERT ON public.ulc_linz_athlete_module_scope TO "+role);
        await q('GRANT SELECT, DELETE ON public."session",public.ulc_linz_video_sync_grant TO '+role);
        await q("INSERT INTO public.appbasis_trainer_group_membership(organization_id,trainer_id,group_id) VALUES($1,$2,$3)",[org,trainer,group]);
        await q("GRANT SELECT ON public.appbasis_trainer,public.appbasis_trainer_group_membership,public.appbasis_athlete_contact TO "+role);
        await q("GRANT UPDATE (first_name) ON public.appbasis_trainer TO "+role); // row-lock privilege only in disposable fixture
        const unified=new PostgresAthleteModuleDelegation(sql,ATHLETE_DELEGATION_MODULES);
        for(const [target,targetRole] of [[athlete,"athlete"],[trainer,"trainer"]] as const){
          const before=await unified.unifiedAdminConfiguration(org,admin,target);
          expect(before?.sourceRole).toBe(targetRole);
          expect(before?.modules).toHaveLength(10);
          const change={roleRevision:before!.roleRevision,modules:before!.modules.map(m=>({
            moduleKey:m.key,revision:m.revision,level:m.key==="athletes"?"edit":m.key==="u12"?(targetRole==="trainer"?"edit":"view"):
              targetRole==="trainer"&&(m.key==="exercise_catalog"||m.key==="training_blocks")?"edit":
              targetRole==="trainer"&&m.key==="countdown"?"view":"none",
            scope:m.key==="athletes"?{kind:"groups",groupIds:[group]}:null
          })),videoLab:{revision:before!.videoLab.revision,connection:targetRole==="athlete"?{kind:"own"}:{kind:"groups",groupIds:[group]},
            statistics:{level:"view",scope:{kind:"groups",groupIds:[group]}}}};
          const next=await unified.unifiedAdminConfiguration(org,admin,target,change);
          expect(next?.modules.find(m=>m.key==="athletes")).toMatchObject({level:"edit",scope:{kind:"groups",groupIds:[group]}});
          expect(next?.videoLab.statistics).toMatchObject({level:"view",scope:{kind:"groups",groupIds:[group]}});
          await expect(unified.unifiedAdminConfiguration(org,admin,target,change)).rejects.toMatchObject({code:"STALE"});
          const access={organizationId:org,moduleKey:"athletes" as const,action:"edit" as const};
          await expect(withDelegatedAthleteTarget(sql,current(target),access,async()=>({kind:"subject",subjectId:team}),async()=>true)).resolves.toBe(true);
          await expect(withDelegatedAthleteTarget(sql,current(target),access,async()=>({kind:"subject",subjectId:outside}),async()=>true)).rejects.toMatchObject(denied);
          await withDelegatedAthleteTarget(sql,current(target),access,async()=>({kind:"group",groupId:group}),async(tx)=>{
            const assignment=await resolveBoundUnifiedModuleAccess(tx,current(target),org,"athletes","edit");
            const bound=await createUnifiedMasterdataRuntime(tx,assignment,t=>assertBoundUnifiedTarget(tx,assignment,t),true,false,current(target));
            const snapshot=await bound.athleteMasterdata.readOrganizationSnapshot(org);
            expect(snapshot.athletes.map(a=>a.id).sort()).toEqual([self,team].sort());
            expect(snapshot.trainingGroups.map(g=>g.id)).toEqual([group]);
            expect(snapshot.trainers.map(t=>t.id)).toEqual([trainer]);
            await expect(bound.athleteMasterdata.createTrainingGroup(org,{name:"Forbidden"})).rejects.toThrow("access denied");
            await expect(bound.athleteMasterdata.readOrganizationSnapshot(other)).rejects.toThrow("access denied");
            expect(bound.groupMasterdata).toBeDefined();
          });
          await withDelegatedAthleteTarget(sql,current(target),{organizationId:org,moduleKey:"u12",action:"view"},async()=>({kind:"group",groupId:group}),async(tx)=>{
            const assignment=await resolveBoundUnifiedModuleAccess(tx,current(target),org,"u12","view");
            const bound=await createScopedAthleteYouthRuntime(tx,assignment,t=>assertBoundUnifiedTarget(tx,assignment,t),false,false);
            const snapshot=await bound.masterdata.readOrganizationSnapshot(org);
            expect(snapshot.trainingGroups.map(g=>g.id)).toEqual([group]);
            expect(snapshot.athletes.map(a=>a.id).sort()).toEqual([self,team].sort());
            expect(snapshot.trainers.map(t=>t.id)).toEqual([trainer]);
            expect(snapshot.athleteContacts).toEqual([]);
            if(targetRole==="trainer")await expect(resolveBoundUnifiedModuleAccess(tx,current(target),org,"u12","edit")).resolves.toMatchObject({moduleKey:"u12"});
            else await expect(resolveBoundUnifiedModuleAccess(tx,current(target),org,"u12","edit")).rejects.toThrow();
          });
          if(targetRole==="trainer"){
            // A real existing session and explicit grants survive masterdata-only
            // deactivation. Reuse its resolved current identity; the shared
            // authorization must reject both read and write before the callback.
            const sessionToken="v28-func-existing-trainer-token";
            await q('INSERT INTO public."session"(id,user_id,token,expires_at,updated_at) VALUES($1,$2,$3,now()+interval \'1 hour\',now())',[trainer+"-session",trainer,sessionToken]);
            const existingSession={...current(trainer),sessionToken};
            const attendance=(action:"view"|"edit")=>withDelegatedAthleteTarget(sql,existingSession,{organizationId:org,moduleKey:"u12",action},
              async()=>({kind:"group",groupId:group}),async()=>true);
            const shared=(module:"exercise_catalog"|"training_blocks"|"countdown",action:"view"|"edit")=>begin(async tx=>{
              const permissions=new PostgresPermissionStore(tx);
              const scopes=new PostgresUlcLinzScopePersistence(tx);
              const memberships=withActiveTrainerMembership(tx,scopes);
              // Prove the canonical capability survives independently of the
              // activity check, using the same real non-owner connection.
              expect(await can(permissions,{principalId:principalId(trainer),capability:capabilityId("ulc-linz:module:"+module+":"+action)})).toBe(true);
              if(module==="countdown")return createUlcLinzCountdownAccessService({sql:tx,permissions}).assertViewAccess(existingSession);
              const deps={sql:tx,permissions,memberships,subjectScopes:scopes};
              const access=module==="exercise_catalog"?createUlcLinzExerciseCatalogAccessService(deps):createUlcLinzTrainingBlocksAccessService(deps);
              return action==="view"?access.assertViewAccess(existingSession):access.assertEditAccess(existingSession);
            });
            const sharedRoutes=[["exercise_catalog","view"],["exercise_catalog","edit"],["training_blocks","view"],["training_blocks","edit"],["countdown","view"]] as const;
            for(const [module,action] of sharedRoutes)await expect(shared(module,action)).resolves.toMatchObject({organizationId:org});
            await expect(attendance("view")).resolves.toBe(true);
            await expect(attendance("edit")).resolves.toBe(true);
            await expect(begin(tx=>lockUnifiedModuleActor(tx,trainer,"trainer",org))).resolves.toBe(org);
            await q("UPDATE public.appbasis_trainer SET is_active=false WHERE id=$1 AND organization_id=$2",[trainer,org]);
            expect((await q('SELECT count(*)::int AS n FROM public."session" WHERE token=$1 AND user_id=$2',[sessionToken,trainer]))[0]?.n).toBe(1);
            expect((await q("SELECT count(*)::int AS n FROM public.ulc_linz_membership WHERE identity_id=$1 AND active AND ended_at IS NULL",[trainer]))[0]?.n).toBe(1);
            expect((await q("SELECT count(*)::int AS n FROM public.ulc_linz_athlete_module_delegation WHERE identity_id=$1 AND module_key='u12' AND level='edit' AND state='active'",[trainer]))[0]?.n).toBe(1);
            for(const [module,action] of sharedRoutes)await expect(shared(module,action)).rejects.toMatchObject({code:module==="countdown"?"ULC_LINZ_COUNTDOWN_ACCESS_DENIED":"ULC_LINZ_ACCESS_DENIED"});
            await expect(attendance("view")).rejects.toMatchObject(denied);
            await expect(attendance("edit")).rejects.toMatchObject(denied);
            await expect(begin(tx=>lockUnifiedModuleActor(tx,trainer,"trainer",org))).rejects.toMatchObject(denied);
            await q("UPDATE public.appbasis_trainer SET is_active=true WHERE id=$1 AND organization_id=$2",[trainer,org]);
            await expect(attendance("edit")).resolves.toBe(true);
            for(const [module,action] of sharedRoutes)await expect(shared(module,action)).resolves.toMatchObject({organizationId:org});
            console.log("AP24.1 INACTIVE TRAINER EXISTING SESSION READ WRITE AND VIDEOLAB DENIED PASS");
          }
          const revoke={roleRevision:next!.roleRevision,modules:next!.modules.map(m=>({moduleKey:m.key,revision:m.revision,level:"none",scope:null})),
            videoLab:{revision:next!.videoLab.revision,connection:null,statistics:{level:"none",scope:null}}};
          // Force a late SQL failure after the principal and module revisions,
          // without modifying the schema or the actual production privileges.
          await q("REVOKE DELETE ON public.ulc_linz_video_sync_grant FROM "+role);
          await expect(unified.unifiedAdminConfiguration(org,admin,target,revoke)).rejects.toMatchObject({code:"42501"});
          await q("GRANT DELETE ON public.ulc_linz_video_sync_grant TO "+role);
          expect(await unified.unifiedAdminConfiguration(org,admin,target)).toEqual(next);
          const revoked=await unified.unifiedAdminConfiguration(org,admin,target,revoke);
          expect(revoked?.modules.every(m=>m.level==="none")).toBe(true);
          expect(revoked?.videoLab.connection).toBeNull();
          await expect(withDelegatedAthleteTarget(sql,current(target),access,async()=>({kind:"subject",subjectId:team}),async()=>true)).rejects.toMatchObject(denied);
        }
        await expect(unified.unifiedAdminConfiguration(org,admin,guest)).rejects.toMatchObject(denied);
        console.log("AP24.1 UNIFIED RIGHTS REAL PG EVIDENCE "+JSON.stringify({bothRoles:true,atomicRollback:true,scopedTarget:true,staleRejected:true,revocation:true,foreignDenied:true,masterdataReadScope:true,attendanceRoster:true,inactiveTrainerSharedAndDelegated:true}));
        // Re-run the unchanged historical eight-owner inspector on the same
        // synthetic V28 schema. Its report remains explicitly non-final.
        const completed=new Date();
        await q("INSERT INTO public.ulc_linz_lifecycle_deletion(identity_id,organization_id,subject_id,source_role,completed_at,purge_after) VALUES($1,$2,$3,'athlete',$4::timestamptz,$4::timestamptz+interval '35 days')",[athlete,org,self,completed.toISOString()]);
        const historical=await new PostgresUlcT07EightOwnerInspector(outer as unknown as ConstructorParameters<typeof PostgresUlcT07EightOwnerInspector>[0]).inspect(org,self,completed);
        expect(historical.owners).toHaveLength(8);
        expect(historical.linkedIdentityCount).toBe(1);
        expect(historical.allEightOwnersProvenComplete).toBe(false);
        expect(historical.privacyReady).toBe(false);
        expect(historical.olderRestorePromotionAllowed).toBe(false);
        throw rollback;
      })).rejects.toBe(rollback);
      expect((await db.client.unsafe("SELECT count(*)::int AS n FROM public.ulc_linz_membership WHERE organization_id=$1",[org]))[0]?.n).toBe(0);
      console.log("AP24 V28 FUNCTIONAL ADAPTER EVIDENCE "+JSON.stringify({realAdapter:true,realNonOwner:true,groupScope:true,personalCountdown:true,foreignDenied:true,unrelatedGrantPreserved:true,atomicAuditFailureRollback:true,revoke:true,staleRoleEpoch:true,canonicalAudit:true,fixtureRolledBack:true,historicalEightOwnerInspectorOnV28:true,protectedExportRealSql:true,exportAuditAtomic:true,protectedRetentionRealSql:true,retentionTenantIsolation:true,productionSessionVerified:false,fullErasureVerified:false,productionSeal:false,fullWorkerCompatibilityVerified:false}));
    }finally{await db.client.end();}
  },30000);

  it("fails closed on two-connection scope narrowing and shared-module revocation",async()=>{
    const {url,u}=checkedFixtureUrl(),db=createPostgresDatabase(url);
    const role="v28_func_"+u.pathname.slice(-12),org="v28-race-org",
      admin="v28-race-admin",athlete="v28-race-athlete",self="v28-race-self",team="v28-race-team";
    const insertedRoles:string[]=[],insertedCaps:string[]=[];
    let seeded=false;
    const ownerQuery=(query:string,parameters:(string|number|boolean|null)[]=[])=>db.client.unsafe(query,parameters);
    // This test must commit its synthetic fixture so independent connections
    // see it. Cleanup is explicit and the same disposable database fence applies.
    try{
      expect((await ownerQuery("SELECT current_database() AS name"))[0]?.name).toBe(u.pathname.slice(1));
      await db.client.begin(async tx=>{
        const q=(query:string,parameters:(string|number|boolean|null)[]=[])=>tx.unsafe(query,parameters);
        await q("CREATE ROLE "+role+" NOLOGIN NOINHERIT");
        for(const id of [self,team])await q("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','Race')",[id,org]);
        for(const [id,subject,source] of [[admin,admin,"admin"],[athlete,self,"athlete"]] as const){
          await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[id,id+"@example.invalid"]);
          await q("INSERT INTO public.appbasis_identity_security_state(identity_id,must_change_password) VALUES($1,false)",[id]);
          await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$3,$4)",[id,org,subject,source]);
          const roleId="ulc-linz:"+source;
          if((await q("INSERT INTO public.appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING role_id",[roleId])).length)insertedRoles.push(roleId);
          await q("INSERT INTO public.appbasis_permission_principal(principal_id) VALUES($1)",[id]);
          await q("INSERT INTO public.appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[id,roleId]);
        }
        for(const key of ["athletes:edit","training_planning:view","training_blocks:view"]){
          const cap="ulc-linz:module:"+key;
          if((await q("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING capability_id",[cap])).length)insertedCaps.push(cap);
        }
        await q("INSERT INTO public.appbasis_permission_principal_grant(principal_id,capability_id) VALUES($1,'ulc-linz:module:athletes:edit')",[admin]);
        await q("INSERT INTO public.ulc_linz_subject_scope(identity_id,organization_id,subject_id,relation_type) VALUES($1,$2,$3,'self')",[athlete,org,self]);
        await q("INSERT INTO public.appbasis_training_group(id,organization_id,name) VALUES('ulc-linz-irg',$1,'Synthetic Irrgeher')",[org]);
        for(const id of [self,team])await q("INSERT INTO public.appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES($1,$2,'ulc-linz-irg','2020-01-01')",[org,id]);
        await q("GRANT USAGE ON SCHEMA public TO "+role);
        await q('GRANT SELECT ON public."user",public.appbasis_identity_security_state,public.ulc_linz_membership,public.appbasis_permission_principal,public.appbasis_permission_role,public.appbasis_permission_role_capability,public.appbasis_permission_capability,public.appbasis_permission_principal_role,public.appbasis_permission_principal_grant,public.appbasis_permission_principal_revoke,public.ulc_linz_user_role_change,public.appbasis_athlete,public.appbasis_training_group,public.appbasis_athlete_group_membership,public.ulc_linz_subject_scope TO '+role);
        for(const [table,column] of [['"user"','name'],['appbasis_identity_security_state','updated_at'],['ulc_linz_membership','updated_at'],['appbasis_permission_principal','principal_id'],['appbasis_permission_role','description'],['appbasis_athlete','first_name'],['appbasis_training_group','name'],['appbasis_athlete_group_membership','started_on'],['ulc_linz_subject_scope','created_at']])
          await q("GRANT UPDATE ("+column+") ON public."+table+" TO "+role);
        await q("GRANT SELECT,INSERT ON public."+V28_TABLE+" TO "+role);
        await q("GRANT INSERT,DELETE ON public.appbasis_permission_principal_grant,public.appbasis_permission_principal_revoke TO "+role);
        await q("GRANT INSERT ON public.appbasis_permission_administration_audit TO "+role);
        await q("GRANT USAGE ON SEQUENCE public.appbasis_permission_administration_audit_event_id_seq TO "+role);
      });
      seeded=true;
      const unsafe:PermissionPostgresClient["unsafe"]=(query,parameters)=>ownerQuery(query,parameters);
      const sql:AthleteAccessSql={unsafe,begin:<T>(run:(tx:PermissionPostgresClient)=>Promise<T>)=>db.client.begin(async tx=>{
        await tx.unsafe("SET LOCAL ROLE "+role);
        return run(tx as unknown as PermissionPostgresClient);
      }) as unknown as Promise<T>};
      const admitted=["training_planning","training_blocks"] as const;
      const service=new PostgresAthleteModuleDelegation(sql,admitted);
      const caller=current(athlete);
      const broad={moduleKey:"training_planning",revision:0,roleRevision:0,level:"view",scope:{kind:"groups",groupIds:["ulc-linz-irg"]}};
      const shared={moduleKey:"training_blocks",revision:0,roleRevision:0,level:"view",scope:{kind:"shared"}};
      await service.adminConfiguration(org,admin,athlete,broad);
      await service.adminConfiguration(org,admin,athlete,shared);

      // The writer holds the actual actor/principal locks. The separate
      // request takes its old MVCC snapshot before the writer commits.
      // Delay its first actor-lock statement until that commit: without the
      // version update it can then lock unchanged rows and read stale children.
      const race=async<T>(configuration:unknown,request:(reader:AthleteAccessSql)=>Promise<T>):Promise<T>=>{
        const staged=signal(),commit=signal();
        const writer:AthleteAccessSql={unsafe,begin:<R>(run:(tx:PermissionPostgresClient)=>Promise<R>)=>sql.begin(async tx=>{
          const value=await run(tx);staged.resolve();await commit.promise;return value;
        })};
        const changed=new PostgresAthleteModuleDelegation(writer,admitted).adminConfiguration(org,admin,athlete,configuration);
        try{
          await Promise.race([staged.promise,changed.then(()=>{throw Error("writer committed before request snapshot");})]);
          const reader:AthleteAccessSql={unsafe,begin:<R>(run:(tx:PermissionPostgresClient)=>Promise<R>)=>sql.begin(async tx=>{
            let captured=false;
            return run({unsafe:async(query,parameters)=>{
              if(!captured&&query.includes("FOR UPDATE OF m,u,s")){
                captured=true;
                const rows=await tx.unsafe("SELECT principal_id FROM appbasis_permission_principal WHERE principal_id=$1",[athlete]);
                expect(rows[0]?.principal_id).toBe(athlete);
                commit.resolve();await changed;
              }
              return tx.unsafe(query,parameters);
            }});
          })};
          return await request(reader);
        }finally{commit.resolve();await changed;}
      };
      const access={organizationId:org,moduleKey:"training_planning" as const,action:"view" as const};
      const readSubject=(reader:AthleteAccessSql,subjectId:string,operation:()=>void)=>withDelegatedAthleteScope(reader,caller,access,async(_tx,_assignment,assertTarget)=>{
        await assertTarget({kind:"subject",subjectId});operation();return true;
      });
      const performed=vi.fn();
      await expect(readSubject(sql,team,performed)).resolves.toBe(true);
      performed.mockClear();
      await expect(race({...broad,revision:1,scope:{kind:"own"}},reader=>readSubject(reader,team,performed))).rejects.toMatchObject({code:"STALE"});
      expect(performed).not.toHaveBeenCalled();
      await expect(readSubject(sql,team,performed)).rejects.toMatchObject({code:"DENIED"});
      await expect(readSubject(sql,self,performed)).resolves.toBe(true);

      const dispatch=vi.fn(async()=>Response.json({ok:true}));
      const request=async(reader:AthleteAccessSql)=>{
        const url=new URL("https://isolated.invalid/api/modules/training-blocks");
        return new PostgresAthleteSharedModuleHttp(reader,["training_blocks"]).handle(new Request(url),url,caller,dispatch);
      };
      expect((await request(sql))?.status).toBe(200);
      dispatch.mockClear();
      expect((await race({...shared,revision:1,level:"none",scope:null},request))?.status).toBe(409);
      expect(dispatch).not.toHaveBeenCalled();
      expect((await request(sql))?.status).toBe(403);
      expect(dispatch).not.toHaveBeenCalled();
    }finally{
      try{
        if(seeded)await db.client.begin(async tx=>{
          const q=(query:string,parameters:(string|number|boolean|null)[]=[])=>tx.unsafe(query,parameters);
          await q("DELETE FROM public."+V28_TABLE+" WHERE organization_id=$1",[org]);
          await q("DELETE FROM public.appbasis_permission_administration_audit WHERE actor_principal_id=$1 AND target_id=$2",[admin,athlete]);
          await q("DELETE FROM public.ulc_linz_subject_scope WHERE organization_id=$1",[org]);
          await q("DELETE FROM public.ulc_linz_membership WHERE organization_id=$1",[org]);
          for(const id of [admin,athlete]){
            await q("DELETE FROM public.appbasis_permission_principal WHERE principal_id=$1",[id]);
            await q("DELETE FROM public.appbasis_identity_security_state WHERE identity_id=$1",[id]);
            await q('DELETE FROM public."user" WHERE id=$1',[id]);
          }
          await q("DELETE FROM public.appbasis_athlete_group_membership WHERE organization_id=$1",[org]);
          await q("DELETE FROM public.appbasis_training_group WHERE organization_id=$1",[org]);
          await q("DELETE FROM public.appbasis_athlete WHERE organization_id=$1",[org]);
          for(const id of insertedRoles)await q("DELETE FROM public.appbasis_permission_role WHERE role_id=$1",[id]);
          for(const id of insertedCaps)await q("DELETE FROM public.appbasis_permission_capability WHERE capability_id=$1",[id]);
          await q("DROP OWNED BY "+role);await q("DROP ROLE "+role);
        });
      }finally{await db.client.end();}
    }
  },30000);
});
