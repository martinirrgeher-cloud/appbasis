import {test} from "node:test";
import assert from "node:assert/strict";
import {runV27ProductionPreflight} from "./ulc-linz-v27-production-preflight.mjs";

const host="ep-crimson-boat-b1aqfjwf.c-5.eu-central-1.aws.neon.tech";
const roles=["ulc_linz_application","ulc_linz_security_log_ingest","ulc_linz_protected_retention"];
const url=role=>"postgresql://"+role+":synthetic@"+host+"/neondb?sslmode=require";
const version="cc3c30f9-39e3-4c1b-a1bd-dfd091011d33";
const names=["appbasis-ulc-linz-production-db","appbasis-ulc-linz-production-security-log","appbasis-ulc-linz-production-retention"];
function fixture(drift){
  const calls=[],closed=[];
  const env={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"synthetic",
    ULC_LINZ_PRODUCTION_DATABASE_URL:url(roles[0]),
    ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL:url(roles[1]),
    ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL:url(roles[2])};
  if(drift==="url")env.ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL+="&host=other";
  const configs=names.map((name,i)=>({name,id:"id"+i,origin:{scheme:"postgres",host,port:5432,database:"neondb",user:roles[i]},caching:{disabled:true}}));
  if(drift==="origin")configs[2].origin.host="other.example";
  if(drift==="collision")configs[2].id=configs[1].id;
  if(drift==="absent")configs.pop();
  let trafficReads=0;
  const fetchImpl=async (url,options)=>{
    assert.equal(options.method,"GET");assert.equal(options.redirect,"error");assert.equal(options.body,undefined);
    const path=new URL(url).pathname;
    calls.push(path);
    let result;
    if(path.endsWith("/deployments"))result={deployments:[{versions:[{percentage:100,version_id:(++trafficReads===2&&drift==="version")?"changed":version}]}]};
    else if(path.endsWith("/versions/"+version))result={bindings:[
      {name:"HYPERDRIVE",type:"hyperdrive",id:drift==="binding"?"other":"id0"},
      {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"id1"},
      {name:"BUILD",type:"plain_text",text:"test"},{name:"SECRET",type:"secret_text"}]};
    else if(path.endsWith("/hyperdrive/configs"))result=configs;
    else assert.fail("unexpected provider path");
    return Response.json({success:true,result});
  };
  const createDb=connection=>{
    const role=new URL(connection).username;
    let readOnly=false;
    const tx={unsafe:async query=>{
      if(query==="SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"){readOnly=true;return [];}
      assert.ok(readOnly);
      if(query==="SHOW transaction_read_only")return [{transaction_read_only:drift==="write"?"off":"on"}];
      if(query.startsWith("SELECT current_database()"))return [{database:"neondb",role,login:drift==="login"?"wrong":role}];
      assert.fail("unexpected query");
    }};
    return {client:{begin:async fn=>fn(tx),end:async()=>closed.push(role)}};
  };
  const verifyDatabase=async (tx,phase)=>{
    assert.equal(phase,"pre");
    assert.equal((await tx.unsafe("SHOW transaction_read_only"))[0].transaction_read_only,"on");
    if(drift==="acl")throw Error("synthetic private detail");
    return {status:"pre-migration-read-only-pass",tables:drift==="schema"?81:78,allowsRelease:false};
  };
  return {env,fetchImpl,createDb,verifyDatabase,calls,closed};
}
test("read-only operator verifies 3 distinct logins and bindings, returns non-authorizing proof",async()=>{
  const f=fixture();
  const result=await runV27ProductionPreflight(f);
  assert.deepEqual(result,{status:"PASS",tables:78,distinctLogins:3,distinctHyperdrives:3,providerWrites:0,databaseWrites:0,allowsRelease:false,allowsMigration:false});
  assert.deepEqual(f.closed.sort(),roles.slice().sort());
  assert.equal(f.calls.filter(x=>x.endsWith("/deployments")).length,2);
});
for(const drift of ["url","origin","collision","absent","binding","write","login","acl","schema","version"]){
  test("fails closed: "+drift,async()=>{
    const f=fixture(drift);
    await assert.rejects(runV27ProductionPreflight(f),e=>e.message.startsWith("V27 production preflight STOP: ")&&!e.message.includes("synthetic"));
    if(drift==="url")assert.equal(f.calls.length,0);
    if(["origin","collision","absent","binding"].includes(drift))assert.equal(f.closed.length,0);
  });
}
