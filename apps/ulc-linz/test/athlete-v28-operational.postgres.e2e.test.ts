import {randomUUID} from "node:crypto";
import {createPostgresDatabase} from "@appbasis/database/postgres-provisioning";
import {createPostgresIdentityApplicationRuntime} from "@appbasis/identity/postgres-runtime";
import {describe,expect,it} from "vitest";
import {createGeneratedWorker} from "../worker/index";
import {V28_TABLE,V28_MEMBERSHIP_INDEX,ULC_V28_EXPECTED_FINGERPRINT} from "../worker/v28-schema-contract";

// Runs solely at the end of the existing disposable restore rehearsal, after
// its archive and reconciliation checks. No deployed bundle, production URL,
// canonical login, or real account. The caller destroys this DB in finally.
const input=process.env.ULC_V28_OPERATION_DATABASE_URL;
const suite=input?describe:describe.skip;
suite("AP24 V28 actual candidate HTTP / signed synthetic session",()=>{
  it("denies delegation to the noncanonical owner on both exact schema versions and denies foreign target and revoked administrator",async()=>{
    if(!input)throw Error("missing V28 isolated restore binding");
    const u=new URL(input),parent=new URL(process.env.DATABASE_URL??"invalid"),source=process.env.ULC_V28_OPERATION_SOURCE_DATABASE_NAME;
    if(!["postgres:","postgresql:"].includes(u.protocol)||!["localhost","127.0.0.1","::1"].includes(u.hostname)||
       u.port!=="5432"||u.username!=="postgres"||!/^\/ulc_k2_integrity_[a-f0-9]{12}$/.test(u.pathname)||
       parent.hostname!==u.hostname||parent.port!==u.port||parent.username!==u.username||parent.password!==u.password||
       parent.pathname!=="/appbasis_identity_e2e"||!source||!/^ulc_k2_integrity_[a-f0-9]{12}$/.test(source)||source===u.pathname.slice(1))throw Error("V28 HTTP isolated binding denied");
    expect(ULC_V28_EXPECTED_FINGERPRINT).toBe("f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9");
    const db=createPostgresDatabase(input),logging=new URL(u);logging.searchParams.set("application_name","v28-http-isolated-security");
    const BASE="https://v28-synthetic-ulc.example.test",SECRET="AP24-V28-synthetic-only-Better-Auth-session-secret-2026";
    const password="Synthetic-V28-Temporary-2026!",nextPassword="Synthetic-V28-Changed-2026!";
    const org="v28-http-org",foreignOrg="v28-http-other",target="v28-http-target",foreign="v28-http-foreign";
    const worker=createGeneratedWorker(),env={HYPERDRIVE:{connectionString:input},SECURITY_LOG_HYPERDRIVE:{connectionString:logging.toString()},APPBASIS_BASE_URL:BASE,BETTER_AUTH_SECRET:SECRET};
    const q=(s:string,p:(string|number|boolean|null)[]=[])=>db.client.unsafe(s,p);
    const send=(path:string,method="GET",cookie?:string,data?:unknown)=>worker.fetch(new Request(BASE+path,{method,headers:{...(cookie?{cookie}:{}),...(data===undefined?{}:{"content-type":"application/json"})},...(data===undefined?{}:{body:JSON.stringify(data)})}),env);
    const cookie=(r:Response)=>{const first=r.headers.get("set-cookie")?.split(";")[0];if(!first||!first.includes("better-auth.session_token="))throw Error("synthetic signed session missing");return first;};
    const oldPath=(id:string)=>"/api/admin/users/"+id+"/module-delegation";
    const path=(id:string)=>"/api/admin/users/"+id+"/access";
    const change={moduleKey:"u12",revision:0,roleRevision:0,level:"view",scope:{kind:"own"}};
    const count=async()=>Number((await q("SELECT count(*)::int AS n FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.n);
    try{
      expect((await q("SELECT current_database() AS name"))[0]?.name).toBe(u.pathname.slice(1));expect(await count()).toBe(82);
      // Prove this is the already-tested restored copy after its destructive
      // synthetic cascade checks, not the untouched source fixture.
      expect((await q("SELECT count(*)::int AS n FROM public.ulc_linz_membership WHERE identity_id='v28-test-a'"))[0]?.n).toBe(0);
      expect((await q("SELECT count(*)::int AS n FROM public."+V28_TABLE+" WHERE identity_id='v28-test-b'"))[0]?.n).toBe(1);
      expect((await q('SELECT count(*)::int AS n FROM public."user" WHERE id=\'v28-test-actor\''))[0]?.n).toBe(0);
      const runtime=await createPostgresIdentityApplicationRuntime({connectionString:input,baseURL:BASE,secret:SECRET});
      let admin:string;
      try{admin=(await runtime.provisioningIdentity.createInitialUser({username:"v28.http.admin",temporaryPassword:password,displayName:"Synthetic administrator"},{provisioningOwner:"ulc-linz:trainer-user",actorPrincipalId:"v28-test-provisioner",reason:"disposable HTTP test only"})).identityId;}finally{await runtime.close();}
      // Synthetic identity rows; only the administrator uses a genuine signed session.
      await q('UPDATE public."user" SET role=\'admin\' WHERE id=$1',[admin]);
      for(const [id,tenant] of [[target,org],[foreign,foreignOrg]] as const){
        await q("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','HTTP Fixture')",[id,tenant]);
        await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[id,id+"@example.invalid"]);
        await q("INSERT INTO public.appbasis_identity_security_state(identity_id,must_change_password) VALUES($1,false)",[id]);
      }
      for(const [id,tenant,role] of [[admin,org,"admin"],[target,org,"athlete"],[foreign,foreignOrg,"athlete"]] as const){
        await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$1,$3)",[id,tenant,role]);
        await q("INSERT INTO public.appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+role]);
        await q("INSERT INTO public.appbasis_permission_principal(principal_id) VALUES($1)",[id]);
        await q("INSERT INTO public.appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[id,"ulc-linz:"+role]);
      }
      const cap="ulc-linz:module:athletes:edit";
      await q("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",[cap]);
      await q("INSERT INTO public.appbasis_permission_role_capability(role_id,capability_id) VALUES('ulc-linz:admin',$1) ON CONFLICT DO NOTHING",[cap]);
      expect((await send(path(target))).status).toBe(401);
      const login=await send("/api/auth/sign-in","POST",undefined,{username:"v28.http.admin",password});expect(login.status).toBe(200);
      const initial=cookie(login);
      const changed=await send("/api/auth/change-required-password","POST",initial,{currentPassword:password,newPassword:nextPassword,idempotencyKey:randomUUID()});expect(changed.status).toBe(200);
      const signed=cookie(changed);
      expect((await send("/api/auth/session","GET",signed)).status).toBe(200);
      expect((await send("/api/auth/session","GET",initial)).status).toBe(401);
      const tampered=signed.slice(0,signed.indexOf("=")+1)+"invalid-synthetic-signature";
      expect((await send(path(target),"GET",tampered)).status).toBe(401);
      expect((await send(oldPath(target),"GET",signed)).status).toBe(409);
      expect((await send(oldPath(target),"POST",signed,change)).status).toBe(409);
      expect((await send(path(target),"GET",signed)).status).toBe(503);
      expect((await send(path(target),"POST",signed,change)).status).toBe(503);
      expect((await send(path(foreign),"POST",signed,change)).status).toBe(403);
      expect((await q("SELECT count(*)::int AS n FROM public."+V28_TABLE+" WHERE identity_id IN ($1,$2)",[target,foreign]))[0]?.n).toBe(0);
      // Test the same actual Worker and cookie on the predecessor schema.
      // Only this disposable restored copy is modified, after K2 checks.
      await q("DROP TABLE public."+V28_TABLE);await q("DROP INDEX public."+V28_MEMBERSHIP_INDEX);
      expect(await count()).toBe(81);
      expect((await send("/api/auth/session","GET",signed)).status).toBe(200);
      expect((await send(oldPath(target),"POST",signed,change)).status).toBe(503);
      await q("INSERT INTO public.appbasis_permission_principal_revoke(principal_id,capability_id) VALUES($1,$2)",[admin,cap]);
      expect((await send(path(target),"GET",signed)).status).toBe(403);
      expect((await send("/api/auth/sign-out","POST",signed)).status).toBe(204);
      expect((await send("/api/auth/session","GET",signed)).status).toBe(401);
      console.log("AP24 V28 OPERATIONAL HTTP EVIDENCE "+JSON.stringify({candidateActualWorkerSource:true,syntheticSignedSession:true,predecessor81:true,restored82:true,unsealedReadsAndWritesDenied:true,foreignDenied:true,revocationDenied:true,signOutVerified:true,exactSignedOldBundle:false,exactSignedCandidateBundle:false,productionSessionVerified:false,allowsLegacyRollback:false,allowsRelease:false}));
    }finally{await db.client.end();}
  },60000);
});
