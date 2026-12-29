import { createHash, randomUUID } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { PostgresUlcT07EightOwnerInspector } from "../worker/t07-eight-owner-reconciliation";
import { createPostgresIdentityApplicationRuntime } from "@appbasis/identity/postgres-runtime";

const ORIGIN = "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const BUNDLES = {
  historical: { gitSha: "fe4ba6c9dba0934ad387f336cdde403464a014b6", sha256: "a935bd57fd87ca517596ef62fb1d070b7ada86e222611d5a12aaac590b18428e" },
} as const;
type Bundle = "historical"|"candidate";
type LocalRuntime = { dispatchFetch(url:string,init?:RequestInit):Promise<Response>; dispose():Promise<void> };
type MatrixRow = { bundle:Bundle; schema:number; session:number; protectedRead:number; delegation?:number; noncanonicalDelegation?:503; canonicalDelegation?:{ initialRevision:number; revokedRevision:number; foreignDenied:true }; validSignIn?:number; restored?:true };
type Database = ReturnType<typeof createPostgresDatabase>;

function isolated(url:URL,role:string) {
  const parent=new URL(process.env.DATABASE_URL??"invalid");
  if(process.env.CI!=="true"||process.env.GITHUB_EVENT_NAME!=="pull_request"||
    process.env.GITHUB_REPOSITORY!=="martinirrgeher-cloud/appbasis"||
    parent.pathname!=="/appbasis_identity_e2e"||parent.username!=="postgres"||
    !["localhost","127.0.0.1"].includes(parent.hostname)||parent.port!=="5432"||
    !["postgres:","postgresql:"].includes(url.protocol)||url.hostname!==parent.hostname||
    url.port!==parent.port||url.pathname!=="/neondb"||url.username!==role||
    !url.password||url.search||url.hash) throw Error("AP24 refuses non-isolated binding");
  return url.toString();
}
function cookie(response:Response) {
  const value=response.headers.get("set-cookie")?.split(";")[0];
  if(!value||!/^(?:__Secure-|__Host-)?better-auth\.session_token=.+$/.test(value))
    throw Error("AP24 expected genuine signed session");
  return value;
}
export async function verifyAp24CompiledCompatibility(args:{
  dir:string; owner:Database; ownerUrl:URL; appUrl:URL; auditUrl:URL; applyV28:()=>Promise<void>; assertAccepted:()=>Promise<void>; assertRejected:()=>Promise<void>; recreateDatabase:()=>Promise<Database>;
}) {
  const {dir,owner,ownerUrl,appUrl,auditUrl,applyV28,assertAccepted,assertRejected,recreateDatabase}=args;
  const application=isolated(appUrl,"ulc_linz_application"),audit=isolated(auditUrl,"ulc_ap10_fixture_audit");
  const ownerConnection=isolated(ownerUrl,"postgres");
  let sql=owner.client;
  const count=async()=>Number((await sql.unsafe("SELECT count(*)::int AS n FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.n);
  expect(await count()).toBe(81);
  expect((await sql.unsafe("SELECT current_database() AS name"))[0]?.name).toBe("neondb");
  // Independently verify the original JS bytes immediately before local execution.
  const evidence=JSON.parse(await readFile(join(dir,"current-evidence.json"),"utf8"));
  const head=process.env.AP24_EXPECTED_HEAD;
  if(!head||!/^[a-f0-9]{40}$/.test(head)||evidence.result?.candidateSourceSha!==head||
    evidence.result?.historicalSourceSha!==BUNDLES.historical.gitSha||
    evidence.result?.historicalReceiptJsDigestMatched!==true||evidence.result?.allowsRelease!==false||
    evidence.result?.candidateSigned!==false)throw Error("AP24 current candidate evidence mismatch");
  const file=evidence.candidateFiles?.find((x:{path:string})=>x.path==="canonical-protected.js");
  if(!file||!(/^[a-f0-9]{64}$/).test(file.hash))throw Error("AP24 candidate JS missing");
  const bundles={historical:BUNDLES.historical,candidate:{gitSha:head,sha256:file.hash}};
  const paths={historical:join(dir,"historical","canonical-protected.js"),candidate:join(dir,"current-candidate","canonical-protected.js")};
  for(const name of ["historical","candidate"] as const){
    const digest=createHash("sha256").update(await readFile(paths[name])).digest("hex");
    expect(digest).toBe(bundles[name].sha256);
    // Canonical output is one JS module: verify the same manifest digest
    // used by the offline release proof, not merely a supplied file hash.
    expect(createHash("sha256").update(JSON.stringify([{path:"canonical-protected.js",hash:digest}])).digest("hex"))
      .toBe(name==="historical"?evidence.result.historicalRebuiltJsSha256:evidence.result.candidateJsSha256);
  }
  // Use Wrangler's already locked local runtime. No install or deployment, no
  // source transpilation, rebundling, replacing imports or injected Worker.
  const wrangler=await realpath(fileURLToPath(new URL("../../reference/node_modules/wrangler",import.meta.url)));
  const mfModule=createRequire(join(wrangler,"package.json"))("miniflare") as {
    Miniflare:new(options:Record<string,unknown>)=>LocalRuntime;
    convertV4MiniflareOptions:(options:Record<string,unknown>)=>Record<string,unknown>;
  };
  const secret="AP24-compiled-local-only-synthetic-secret-2026";
  const username="ap24.compiled.admin", temporary="AP24-Compiled-Temporary-2026!", password="AP24-Compiled-Final-2026!";
  const org="ap24-compiled-org",target="ap24-compiled-target",foreign="ap24-compiled-foreign";
  const identity=await createPostgresIdentityApplicationRuntime({connectionString:ownerConnection,baseURL:ORIGIN,secret});
  let id:string;
  try {
    id=(await identity.provisioningIdentity.createInitialUser({username,temporaryPassword:temporary,displayName:"Synthetic AP24 admin"},
      {provisioningOwner:"ulc-linz:trainer-user",actorPrincipalId:"ap24-compiled-provisioner",reason:"isolated compiled compatibility"})).identityId;
  }finally{await identity.close();}
  await sql.unsafe('UPDATE public."user" SET role=\'admin\' WHERE id=$1',[id]);
  for(const [targetId,tenant] of [[target,org],[foreign,"ap24-compiled-foreign-org"]] as const){
    await sql.unsafe("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','Compiled')",[targetId,tenant]);
    await sql.unsafe('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[targetId,targetId+"@example.invalid"]);
    await sql.unsafe("INSERT INTO public.appbasis_identity_security_state(identity_id,must_change_password) VALUES($1,false)",[targetId]);
  }
  for(const [principal,tenant,role] of [[id,org,"admin"],[target,org,"athlete"],[foreign,"ap24-compiled-foreign-org","athlete"]] as const){
    await sql.unsafe("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$1,$3)",[principal,tenant,role]);
    await sql.unsafe("INSERT INTO public.appbasis_permission_role(role_id) VALUES($1) ON CONFLICT DO NOTHING",["ulc-linz:"+role]);
    await sql.unsafe("INSERT INTO public.appbasis_permission_principal(principal_id) VALUES($1)",[principal]);
    await sql.unsafe("INSERT INTO public.appbasis_permission_principal_role(principal_id,role_id) VALUES($1,$2)",[principal,"ulc-linz:"+role]);
  }
  for(const cap of ["ulc-linz:module:athletes:edit","ulc-linz:module:training_planning:view","ulc-linz:module:training_planning:edit","ulc-linz:module:u12:view","ulc-linz:module:u12:edit"]){
    await sql.unsafe("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES($1) ON CONFLICT DO NOTHING",[cap]);
    if(!cap.includes(":u12:"))await sql.unsafe("INSERT INTO public.appbasis_permission_role_capability(role_id,capability_id) VALUES('ulc-linz:admin',$1) ON CONFLICT DO NOTHING",[cap]);
  }
  const route="/api/admin/users/"+target+"/module-delegation";
  const change={moduleKey:"u12",revision:0,roleRevision:0,level:"view",scope:{kind:"own"}};
  let signed="";
  let outbound=0;
  const matrix:MatrixRow[]=[];
  async function phase(bundle:Bundle,schema:81|82,first=false,signOut=false,restored=false) {
    expect(await count()).toBe(schema);
    const runtime=new mfModule.Miniflare(mfModule.convertV4MiniflareOptions({
      modules:true,scriptPath:paths[bundle],modulesRoot:dirname(paths[bundle]),
      compatibilityDate:"2026-08-21",compatibilityFlags:["nodejs_compat"],
      host:"127.0.0.1",port:0,
      bindings:{APPBASIS_BASE_URL:ORIGIN,APPBASIS_BUILD_SHA:bundles[bundle].gitSha,BETTER_AUTH_SECRET:secret},
      hyperdrives:{HYPERDRIVE:application,SECURITY_LOG_HYPERDRIVE:audit},
      outboundService:()=>{outbound++;throw Error("AP24 external HTTP denied");},
      unsafeRegisterWorker:false,
    }));
    try {
      const send=(path:string,method="GET",session?:string,data?:unknown)=>runtime.dispatchFetch(ORIGIN+path,{
        method,headers:{...(session?{cookie:session}:{}),...(data===undefined?{}:{"content-type":"application/json"})},
        ...(data===undefined?{}:{body:JSON.stringify(data)}),
      });
      const build=await send("/api/health/canonical-build");
      expect(build.status).toBe(200);
      expect(await build.json()).toMatchObject({kind:"ulc-linz-k04-canonical",gitSha:bundles[bundle].gitSha});
      if(first) {
        const login=await send("/api/auth/sign-in","POST",undefined,{username,password:temporary});
        expect(login.status).toBe(200);
        const initial=cookie(login);
        const changed=await send("/api/auth/change-required-password","POST",initial,{currentPassword:temporary,newPassword:password,idempotencyKey:randomUUID()});
        expect(changed.status).toBe(200);
        signed=cookie(changed);
        expect((await send("/api/auth/session","GET",initial)).status).toBe(401);
      }
      expect(signed).not.toBe("");
      const session=await send("/api/auth/session","GET",signed);
      const read=await send("/api/modules/training-plans","GET",signed);
      const row:MatrixRow={bundle,schema,session:session.status,protectedRead:read.status,...(restored?{restored:true as const}:{})};
      if(schema===81||bundle==="candidate"){
        expect(session.status).toBe(200);
        expect(read.status).toBe(200);
        expect(await read.json()).toMatchObject({module:{moduleId:"training_planning"},access:{view:true}});
        if(bundle==="candidate"){
          const foreignRoute="/api/admin/users/"+foreign+"/module-delegation";
          if(schema===81||!restored){
            const delegation=await send(route,"GET",signed);
            row.delegation=delegation.status;
            expect(delegation.status).toBe(503);
            if(schema===82)row.noncanonicalDelegation=503;
            expect((await send(route,"POST",signed,change)).status).toBe(503);
            expect((await send(foreignRoute,"POST",signed,change)).status).toBe(403);
          }
          if(schema===82){
            if(!restored){
              // Canonicalize the complete owner-equivalence group, not only
              // the V28 table. AP15/V27 require their tables and reservation
              // trigger function to match the profile-catalog owner.
              // The P4 fixture creates this NOLOGIN role only on its own DB.
              await sql.begin(async tx=>{
                for(const table of [
                  "ulc_linz_permission_profile_catalog",
                  "ulc_linz_masterdata_review","ulc_linz_person_created_event",
                  "ulc_linz_athlete_module_scope","ulc_linz_athlete_identity_reservation",
                  "ulc_linz_user_role_change","ulc_linz_athlete_module_delegation",
                ] as const){
                  await tx.unsafe("ALTER TABLE public."+table+" OWNER TO neondb_owner");
                }
                await tx.unsafe("ALTER FUNCTION public.ulc_linz_reserve_athlete_identity() OWNER TO neondb_owner");
              });
              await assertAccepted();
            }
            expect((await sql.unsafe("SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid=to_regclass('public.ulc_linz_athlete_module_delegation')"))[0]?.owner).toBe("neondb_owner");
            const configuration=async(response:Response,revision:number,level:"none"|"view")=>{
              expect(response.status).toBe(200);
              const result=await response.json() as {status:string;roleRevision:number;modules:unknown[]};
              expect(result).toMatchObject({status:"module-configuration",roleRevision:0});
              expect(result.modules).toEqual(expect.arrayContaining([expect.objectContaining({
                moduleKey:"u12",revision,roleRevision:0,level,scope:level==="view"?{kind:"own"}:null,
                activationAvailable:true,effectiveLevel:level,
              })]));
            };
            const revision=restored?2:0;
            const initial=await send(route,"GET",signed);
            row.delegation=initial.status;
            await configuration(initial,revision,"none");
            const grant={...change,revision};
            await configuration(await send(route,"POST",signed,grant),revision+1,"view");
            await configuration(await send(route,"GET",signed),revision+1,"view");
            expect((await send(foreignRoute,"GET",signed)).status).toBe(403);
            expect((await send(foreignRoute,"POST",signed,grant)).status).toBe(403);
            expect((await send(route,"POST",signed,grant)).status).toBe(409);
            await configuration(await send(route,"POST",signed,{...grant,revision:revision+1,level:"none",scope:null}),revision+2,"none");
            await configuration(await send(route,"GET",signed),revision+2,"none");
            const history=await sql.unsafe("SELECT revision,level,state FROM public.ulc_linz_athlete_module_delegation WHERE identity_id=$1 AND module_key='u12' ORDER BY revision",[target]);
            expect(history.map(r=>({...r}))).toEqual(Array.from({length:revision+2},(_,i)=>({revision:i+1,level:i%2===0?"view":"none",state:"active"})));
            expect((await sql.unsafe("SELECT count(*)::int AS n FROM public.ulc_linz_athlete_module_delegation WHERE identity_id=$1",[foreign]))[0]?.n).toBe(0);
            row.canonicalDelegation={initialRevision:revision,revokedRevision:revision+2,foreignDenied:true};

            // Fresh sign-in as well as an existing signed session must work.
            const login=await send("/api/auth/sign-in","POST",undefined,{username,password});
            row.validSignIn=login.status;
            expect(login.status).toBe(200);
            signed=cookie(login);
          }
        }
      }else{
        // The historical build must still reject the successor schema. A
        // build canary alone is never a compatibility or rollback proof.
        for(const response of [session,read]){
          expect(response.status).toBe(500);
          expect(await response.json()).toMatchObject({error:{code:"INTERNAL_ERROR"}});
        }
        const login=await send("/api/auth/sign-in","POST",undefined,{username,password});
        row.validSignIn=login.status;
        expect(login.status).toBe(500);
        expect(await login.json()).toMatchObject({error:{code:"INTERNAL_ERROR"}});
      }
      if(signOut){
        expect((await send("/api/auth/sign-out","POST",signed)).status).toBe(204);
        expect((await send("/api/auth/session","GET",signed)).status).toBe(401);
      }
      matrix.push(row);
      expect(outbound).toBe(0);
    }finally{await runtime.dispose();}
  }
  // Reuse the running PG18 CI service and its matching dump/restore tools.
  // Never guess a container or run against an external database: bind the
  // unique published port to the exact cluster and disposable database OID.
  const docker=(args:string[],input?:Buffer)=>execFileSync("docker",args,{
    ...(input?{input}:{}),maxBuffer:32*1024*1024,timeout:60_000
  });
  const containers=docker(["ps","--no-trunc","--filter","publish=5432","--format","{{.ID}}"]).toString().trim().split(/\s+/);
  if(containers.length!==1||!/^[a-f0-9]{64}$/.test(containers[0]!))throw Error("AP24 requires one local PG service");
  const container=containers[0]!;
  const bindingQuery="SELECT system_identifier::text||':'||(SELECT oid::text FROM pg_database WHERE datname=current_database()) AS binding FROM pg_control_system()";
  const binding=async()=>String((await sql.unsafe(bindingQuery))[0]?.binding);
  const dockerBinding=()=>docker(["exec",container,"psql","-X","-U","postgres","-d","neondb","-tA","-v","ON_ERROR_STOP=1","-c",bindingQuery]).toString().trim();
  const originalBinding=await binding();
  expect(originalBinding).toMatch(/^\d+:\d+$/);
  expect(dockerBinding()).toBe(originalBinding);
  // A digest of every row in each public table, not exported records.
  // Reuse the same source and restore query; no synthetic session re-seeding.
  const snapshot=async()=>{
    const names=await sql.unsafe("SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    const result=[];
    for(const item of names){
      const name=String(item.name);
      const rows=await sql.unsafe("SELECT count(*)::text AS n, encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,'[]'),'UTF8')),'hex') AS digest FROM public."+name+" t");
      result.push({name,n:rows[0]?.n,digest:rows[0]?.digest});
    }
    return result;
  };
  // Compare effective object ACLs and owners by stable names, not OIDs or
  // array order. The same cluster retains role membership; no grants are
  // reconstructed by the test after pg_restore.
  // PostgreSQL represents an empty ACL as a zero-dimensional array.
  // aclexplode rejects that shape; NULL means no entries, not default grants.
  const aclEntries=(expression:string)=>`aclexplode(CASE WHEN cardinality(${expression})>0 THEN ${expression} ELSE NULL::aclitem[] END)`;
  const aclSnapshot=async()=>{
    return (await sql.unsafe(`
      WITH objects AS (
        SELECT 'relation' AS kind,c.relname AS object,c.relowner AS owner,
          coalesce(c.relacl,acldefault((CASE WHEN c.relkind='S' THEN 'S' ELSE 'r' END)::"char",c.relowner)) AS acl
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')
        UNION ALL
        SELECT 'column',c.relname||'.'||a.attname,c.relowner,coalesce(a.attacl,ARRAY[]::aclitem[])
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid
        WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') AND a.attnum>0 AND NOT a.attisdropped
        UNION ALL
        SELECT 'function',p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',p.proowner,
          coalesce(p.proacl,acldefault('f',p.proowner))
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
        UNION ALL
        SELECT 'schema',nspname,nspowner,coalesce(nspacl,acldefault('n',nspowner)) FROM pg_namespace WHERE nspname='public'
        UNION ALL
        SELECT 'default',coalesce(n.nspname,'global')||':'||d.defaclobjtype::text||':'||pg_get_userbyid(d.defaclrole),
          d.defaclrole,d.defaclacl FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
          WHERE d.defaclnamespace=0 OR n.nspname='public'
      )
      SELECT kind,object,pg_get_userbyid(owner) AS owner_name,
        coalesce((SELECT jsonb_agg(jsonb_build_array(pg_get_userbyid(a.grantor),
          CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type,a.is_grantable)
          ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM ${aclEntries('objects.acl')} a),'[]'::jsonb) AS acl
      FROM objects ORDER BY kind COLLATE "C",object COLLATE "C"
    `)).map(row=>({...row}));
  };
  const completedAt=new Date();
  const inspectOwners=()=>sql.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    const inspector=new PostgresUlcT07EightOwnerInspector(tx as unknown as ConstructorParameters<typeof PostgresUlcT07EightOwnerInspector>[0]);
    const linked=await inspector.inspect(org,target,completedAt);
    const foreignLink=await inspector.inspect("ap24-compiled-foreign-org",target,completedAt);
    expect(linked.owners).toHaveLength(8);
    expect(linked.linkedIdentityCount).toBe(1);
    expect(linked.allEightOwnersProvenComplete).toBe(false);
    expect(linked.privacyReady).toBe(false);
    expect(linked.olderRestorePromotionAllowed).toBe(false);
    expect(foreignLink.linkedIdentityCount).toBe(0);
    expect(foreignLink.allEightOwnersProvenComplete).toBe(false);
    return linked;
  });
  let sourceAcl:Awaited<ReturnType<typeof aclSnapshot>>|undefined;
  let ownerReview:Awaited<ReturnType<typeof inspectOwners>>|undefined;
  let archive:Buffer|undefined,sourceRows:Awaited<ReturnType<typeof snapshot>>|undefined;
  await phase("historical",81,true);
  await phase("candidate",81);
  // Only the P4-created localhost database; exact proposed SQL is supplied by
  // the existing fixture. Neither credentials nor actual provider are used.
  await applyV28();
  try{
    await assertRejected(); // exact DDL without minimum grants is not safe
    await sql.unsafe("GRANT SELECT, INSERT ON public.ulc_linz_athlete_module_delegation TO ulc_linz_application");
    await assertAccepted();
    await sql.unsafe("GRANT UPDATE ON public.ulc_linz_athlete_module_delegation TO ulc_linz_application");
    await assertRejected();
    await sql.unsafe("REVOKE UPDATE ON public.ulc_linz_athlete_module_delegation FROM ulc_linz_application");
    await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation ADD COLUMN ap24_drift text");
    await assertRejected();
    await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation DROP COLUMN ap24_drift");
    await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation DISABLE TRIGGER ALL");
    await assertRejected();
    await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation ENABLE TRIGGER ALL");
    await assertAccepted();
    await phase("historical",82);
    await phase("candidate",82);
    expect((await sql.unsafe("SELECT count(*)::int AS n FROM public.ulc_linz_athlete_module_delegation"))[0]?.n).toBe(2);
    await sql.unsafe("INSERT INTO public.ulc_linz_lifecycle_deletion(identity_id,organization_id,subject_id,source_role,completed_at,purge_after) VALUES($1,$2,$3,\'athlete\',$4::timestamptz,$4::timestamptz+interval \'35 days\')",[target,org,target,completedAt.toISOString()]);
    ownerReview=await inspectOwners();
    // Exercise both catalog representations of no explicit column grants.
    const emptyAcl=await sql.unsafe(`SELECT count(*)::int AS n FROM (VALUES (NULL::aclitem[]),(ARRAY[]::aclitem[])) v(acl) CROSS JOIN LATERAL ${aclEntries('v.acl')} a`);
    expect(emptyAcl[0]?.n).toBe(0);
    sourceAcl=await aclSnapshot();
    expect(sourceAcl.filter(r=>r.kind==="relation").length).toBeGreaterThanOrEqual(82);
    sourceRows=await snapshot();
    expect(sourceRows).toHaveLength(82);
    expect(dockerBinding()).toBe(originalBinding);
    archive=docker(["exec",container,"pg_dump","-U","postgres","--format=custom","neondb"]);
    expect(archive.length).toBeGreaterThan(100);
  }finally{
    await sql.begin(async tx=>{
      await tx.unsafe("DROP TABLE public.ulc_linz_athlete_module_delegation");
      await tx.unsafe("DROP INDEX public.ulc_linz_membership_identity_org_v28_uidx");
    });
  }
  await phase("candidate",81);
  if(!archive||!sourceRows||!sourceAcl||!ownerReview)throw Error("AP24 missing V28 recovery archive");
  const archiveSha256=createHash("sha256").update(archive).digest("hex");
  // The protected runtime requires the actual database name neondb. The
  // owning P4 fixture closes all pools and recreates ONLY its own database.
  sql=(await recreateDatabase()).client;
  const restoredBinding=await binding();
  expect(restoredBinding.split(":")[0]).toBe(originalBinding.split(":")[0]);
  expect(restoredBinding).not.toBe(originalBinding);
  expect(dockerBinding()).toBe(restoredBinding);
  expect(await count()).toBe(0);
  // Deliberately retain archive ownership and ACLs; no replay grants.
  docker(["exec","-i",container,"pg_restore","-U","postgres","--exit-on-error","--single-transaction","-d","neondb"],archive);
  expect(await snapshot()).toEqual(sourceRows);
  expect(await aclSnapshot()).toEqual(sourceAcl);
  expect(await inspectOwners()).toEqual(ownerReview);
  await assertAccepted();
  // Mutation sensitivity after the actual restore; restore the precise
  // archive state and re-check before dispatching the compiled JS.
  await sql.unsafe("GRANT UPDATE ON public.ulc_linz_athlete_module_delegation TO ulc_linz_application");
  try{
    expect(await aclSnapshot()).not.toEqual(sourceAcl);
    await assertRejected();
  }finally{await sql.unsafe("REVOKE UPDATE ON public.ulc_linz_athlete_module_delegation FROM ulc_linz_application");}
  await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation DISABLE TRIGGER ALL");
  try{await assertRejected();}finally{await sql.unsafe("ALTER TABLE public.ulc_linz_athlete_module_delegation ENABLE TRIGGER ALL");}
  expect(await aclSnapshot()).toEqual(sourceAcl);
  await assertAccepted();
  await phase("candidate",82,false,true,true);
  expect(matrix).toHaveLength(6);
  console.log("AP24 COMPILED HTTP MATRIX "+JSON.stringify({
    matrix,candidateSourceSha:head,candidateJsSha256:bundles.candidate.sha256,exactHistoricJs:true,exactCandidateJs:true,isolatedPostgres:true,syntheticSignedSession:true,
    old82Compatible:false,candidate82Compatible:true,canonicalBuildCanaryOnlyOn82:false,
    isolatedRestore:{archiveSha256,sourceDatabaseOid:originalBinding.split(":")[1],restoredDatabaseOid:restoredBinding.split(":")[1],rowParityTables:sourceRows.length,aclParity:{sha256:createHash("sha256").update(JSON.stringify(sourceAcl)).digest("hex"),tableCount:sourceRows.length,tenantFenceVerified:true,driftDenied:true},ownerReview:{owners:ownerReview.owners.length,sourceAndRestoredDiagnosticMatch:true,fullErasureVerified:false,humanReviewRequired:true}},
    candidateSigned:false,currentProviderReceiptVerified:false,allowsLegacyRollback:false,allowsRelease:false,allowsMigration:false,outboundRequests:outbound,
  }));
}
