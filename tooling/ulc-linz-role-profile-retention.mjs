/**
 * AP5.1 owner-only manual privacy maintenance. No scheduled execution,
 * workflow inputs, new role, grants or production activation. Inputs and
 * review digests belong exclusively in a restricted private controller file.
 */
import {createHash} from "node:crypto";
import {lstatSync,readFileSync,realpathSync} from "node:fs";
import {resolve,relative,isAbsolute} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyT41ExactProductionUrls} from "./ulc-linz-t41-production-evidence.mjs";
import {V24_PROFILE_READY_SQL} from "./ulc-linz-production-only-additive.mjs";
import {ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL} from "../apps/ulc-linz/worker/role-profile-schema-readiness.ts";

const TABLE="public.ulc_linz_permission_profile_catalog";
const MASK="system:retention-redacted";
const SYSTEM=new Set([MASK,"system:ap5.1-initial"]);
const MAX_HISTORY=10000;
const HEX=/^[a-f0-9]{64}$/;
const CONTROL=/[\u0000-\u001f\u007f]/;
const stop=reason=>{throw Error("AP5.1 RETENTION STOP: "+reason);};
const must=(v,s)=>{if(!v)stop(s);};
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,keys)=>object(x)&&Object.keys(x).sort().join(",")===[...keys].sort().join(",");
const identifier=x=>typeof x==="string"&&x.length>=1&&x.length<=200&&x===x.trim()&&!CONTROL.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0&&x<=2147483647;
const label=(s,max,empty=false)=>typeof s==="string"&&!CONTROL.test(s)&&s===s.trim().normalize("NFC")&&s.length<=max&&(empty||s.length>0);
const sortedUnique=(xs,cmp)=>[...new Set(xs)].sort(cmp);
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");

export function normalizeRoleProfileRetentionPlan(p){
  must(exact(p,["organizationId","expectedRevision","privateDecisionRef","expireHistory","expireActors","deleteRevisions","eraseActorIds","redactions"]),
    "invalid private plan fields");
  must(identifier(p.organizationId)&&positive(p.expectedRevision)&&
    typeof p.privateDecisionRef==="string"&&/^[A-Za-z0-9._:-]{8,100}$/.test(p.privateDecisionRef)&&
    typeof p.expireHistory==="boolean"&&typeof p.expireActors==="boolean","invalid scope, revision or decision");
  must(Array.isArray(p.deleteRevisions)&&p.deleteRevisions.length<=MAX_HISTORY&&
    p.deleteRevisions.every(n=>positive(n)&&n<p.expectedRevision)&&
    new Set(p.deleteRevisions).size===p.deleteRevisions.length,"only exact earlier revisions may be selected for erasure");
  must(Array.isArray(p.eraseActorIds)&&p.eraseActorIds.length<=500&&
    p.eraseActorIds.every(x=>identifier(x)&&!SYSTEM.has(x))&&new Set(p.eraseActorIds).size===p.eraseActorIds.length,
    "invalid actor selection");
  must(Array.isArray(p.redactions)&&p.redactions.length<=500&&p.redactions.every(x=>
    exact(x,["id","name","description"])&&identifier(x.id)&&label(x.name,100)&&label(x.description,240,true))&&
    new Set(p.redactions.map(x=>x.id)).size===p.redactions.length,"invalid explicit text replacement");
  return {organizationId:p.organizationId,expectedRevision:p.expectedRevision,privateDecisionRef:p.privateDecisionRef,
    expireHistory:p.expireHistory,expireActors:p.expireActors,deleteRevisions:sortedUnique(p.deleteRevisions,(a,b)=>a-b),
    eraseActorIds:sortedUnique(p.eraseActorIds),redactions:[...p.redactions].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
}

function redactCurrent(profiles,redactions){
  must(Array.isArray(profiles)&&profiles.length>=6&&profiles.length<=500&&profiles.every(x=>
    object(x)&&identifier(x.id)&&label(x.name,100)&&label(x.description,240,true))&&
    new Set(profiles.map(x=>x.id)).size===profiles.length,"current profile snapshot invalid");
  const byId=new Map(redactions.map(x=>[x.id,x]));
  for(const x of redactions){
    const old=profiles.find(p=>p.id===x.id);
    must(old&&(old.name!==x.name||old.description!==x.description),"unknown or unchanged text replacement");
  }
  // No role, permission level, active flag, profile ID, order or other field
  // is accepted from a maintenance input or changed by text redaction.
  const next=profiles.map(p=>byId.has(p.id)?{...p,name:byId.get(p.id).name,description:byId.get(p.id).description}:p);
  must(new Set(next.map(x=>x.name.normalize("NFC").trim().toLocaleLowerCase("de-AT"))).size===next.length,
    "duplicate normalized profile name");
  return next;
}

async function guardTarget(tx,disposableTest){
  const rows=await tx.unsafe("SELECT current_database() AS database,current_user AS role");
  const x=rows?.[0];
  must(rows.length===1,"database target not proven");
  if(disposableTest){
    must(/^ulc_k2_integrity_[0-9a-f]{12}$/.test(x.database)&&x.role==="postgres","test target must be disposable CI");
    const shape=await tx.unsafe("SELECT ("+ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL+") IS TRUE AS ready");
    must(shape.length===1&&shape[0].ready===true,"test V24 schema drift");
  }else{
    must(x.database==="neondb"&&x.role==="neondb_owner","exact production owner required");
    // Same exact V24 metadata/ACL predicate, explicitly bound to application
    // privileges instead of the owner session's inherently broader privileges.
    const appProof=V24_PROFILE_READY_SQL.replaceAll("current_user","'ulc_linz_application'");
    const shape=await tx.unsafe(appProof);
    const count=await tx.unsafe("SELECT count(*)::int AS tables FROM pg_catalog.pg_tables WHERE schemaname='public'");
    must(shape.length===1&&shape[0].ready===true&&count.length===1&&count[0].tables===76,"exact V24 production shape or ACL drift");
  }
}

/**
 * Preview = REPEATABLE READ READ ONLY. Apply = separately approved exact
 * preview digest, one transaction, lock against concurrent INSERTs, recheck
 * all candidates and latest revision, then bounded organization-only writes.
 * Result contains counts and a digest only, never actor IDs/profile texts.
 * The caller must keep both plan and result private.
 */
export async function runUlcRoleProfileMaintenance(client,input,{mode="preview",approvedDigest,confirmation,disposableTest=false}={}){
  const p=normalizeRoleProfileRetentionPlan(input);
  const apply=mode==="apply";
  must(mode==="preview"||apply,"unsupported mode");
  must(apply?(HEX.test(approvedDigest||"")&&confirmation==="AP5.1 RETENTION APPLY GO"):
    (approvedDigest===undefined&&confirmation===undefined),"separate exact apply approval required");
  return client.begin(async tx=>{
    if(!apply)await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    await tx.unsafe("SET LOCAL lock_timeout='3s'");
    await tx.unsafe("SET LOCAL statement_timeout='30s'");
    await tx.unsafe("SET LOCAL TIME ZONE 'UTC'");
    await guardTarget(tx,disposableTest);
    if(apply){
      await tx.unsafe("LOCK TABLE "+TABLE+" IN SHARE ROW EXCLUSIVE MODE");
      await guardTarget(tx,disposableTest);
    }
    const rows=await tx.unsafe(
      "SELECT revision,actor_principal_id,created_at::text AS created_at,"+
      "created_at<=transaction_timestamp()-interval '12 months' AS expired,"+
      "encode(sha256(convert_to(profiles::text,'UTF8')),'hex') AS profile_digest FROM "+TABLE+
      " WHERE organization_id=$1 ORDER BY revision LIMIT "+(MAX_HISTORY+1),[p.organizationId]);
    must(Array.isArray(rows)&&rows.length>0&&rows.length<=MAX_HISTORY&&
      rows.every(x=>positive(x.revision)&&identifier(x.actor_principal_id)&&typeof x.created_at==="string"&&
        typeof x.expired==="boolean"&&HEX.test(x.profile_digest)),"history absent, excessive or invalid");
    const latest=rows.at(-1);
    must(latest.revision===p.expectedRevision,"stale current revision");
    const byRevision=new Map(rows.map(x=>[x.revision,x]));
    must(p.deleteRevisions.every(n=>byRevision.has(n)),"selected revision no longer exists");
    const deletion=new Set(p.deleteRevisions);
    // Conservative maximum: age from original event, not next surviving
    // revision. Earlier manual erasure cannot silently extend the deadline.
    if(p.expireHistory)for(const x of rows)if(x.revision!==latest.revision&&x.expired)deletion.add(x.revision);
    let next=null;
    if(p.redactions.length){
      must(latest.revision<2147483647,"revision exhausted");
      const current=await tx.unsafe("SELECT profiles FROM "+TABLE+" WHERE organization_id=$1 AND revision=$2",[p.organizationId,latest.revision]);
      must(current.length===1,"current snapshot missing");
      next=redactCurrent(current[0].profiles,p.redactions);
      // A replacement is a NEW revision so stale app clients cannot reinsert
      // the old text via the old revision number. Erase the old current row.
      deletion.add(latest.revision);
    }
    const actors=new Set(p.eraseActorIds);
    const masks=rows.filter(x=>!deletion.has(x.revision)&&!SYSTEM.has(x.actor_principal_id)&&
      ((p.expireActors&&x.expired)||actors.has(x.actor_principal_id))).map(x=>x.revision);
    const remove=[...deletion].sort((a,b)=>a-b);
    const proof=digest({version:1,plan:p,rows,remove,masks,next});
    const result={previewDigest:proof,historyRowsToDelete:remove.length,actorRowsToMask:masks.length,
      createsRedactedRevision:next!==null,currentRevision:latest.revision,applied:false,permitsRestorePromotion:false};
    if(!apply)return result;
    must(proof===approvedDigest,"preview drift; new private preview and approval required");
    if(next){
      const inserted=await tx.unsafe("INSERT INTO "+TABLE+" (organization_id,revision,profiles,actor_principal_id) VALUES ($1,$2,$3::jsonb,$4) RETURNING revision",
        [p.organizationId,latest.revision+1,JSON.stringify(next),MASK]);
      must(inserted.length===1&&inserted[0].revision===latest.revision+1,"redacted replacement insert failed");
    }
    if(masks.length){
      const updated=await tx.unsafe("UPDATE "+TABLE+" SET actor_principal_id=$3 WHERE organization_id=$1 AND revision IN (SELECT value::integer FROM jsonb_array_elements_text($2::jsonb)) RETURNING revision",
        [p.organizationId,JSON.stringify(masks),MASK]);
      must(updated.length===masks.length,"actor masking count differs");
    }
    if(remove.length){
      const erased=await tx.unsafe("DELETE FROM "+TABLE+" WHERE organization_id=$1 AND revision IN (SELECT value::integer FROM jsonb_array_elements_text($2::jsonb)) RETURNING revision",
        [p.organizationId,JSON.stringify(remove)]);
      must(erased.length===remove.length,"revision erasure count differs");
    }
    const final=await tx.unsafe("SELECT revision,actor_principal_id,encode(sha256(convert_to(profiles::text,'UTF8')),'hex') AS profile_digest FROM "+TABLE+
      " WHERE organization_id=$1 ORDER BY revision",[p.organizationId]);
    const kept=rows.filter(x=>!deletion.has(x.revision));
    must(final.length===kept.length+(next?1:0)&&kept.every((x,i)=>final[i]?.revision===x.revision&&
      final[i].profile_digest===x.profile_digest&&final[i].actor_principal_id===(masks.includes(x.revision)?MASK:x.actor_principal_id)),
      "post-maintenance history or retained profile drift");
    if(next){
      const last=final.at(-1);
      const verify=await tx.unsafe("SELECT profiles=$3::jsonb AS ready FROM "+TABLE+" WHERE organization_id=$1 AND revision=$2",
        [p.organizationId,latest.revision+1,JSON.stringify(next)]);
      must(last.revision===latest.revision+1&&last.actor_principal_id===MASK&&verify.length===1&&verify[0].ready===true,"redacted current revision differs");
    }else must(final.at(-1).revision===latest.revision,"current revision lost");
    return {...result,applied:true,currentRevision:final.at(-1).revision};
  });
}

/** Explicit, private POSIX operator entrypoint. No provider workflow or secret
 * reads from GitHub. Refuse repo-local, symlinked or group/world-readable
 * plans. Only exact approved production origin and owner login are allowed. */
async function cli(){
  const [mode,filename]=process.argv.slice(2);
  must(process.argv.length===4&&["preview","apply"].includes(mode)&&typeof filename==="string","usage: preview|apply PRIVATE_PLAN_FILE");
  const st=lstatSync(filename);
  must(st.isFile()&&typeof process.getuid==="function"&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size<=1024*1024,"private owner-only plan file required");
  const root=fileURLToPath(new URL("../",import.meta.url));
  const abs=realpathSync(filename),rel=relative(root,abs);
  must(isAbsolute(rel)||rel===".."||rel.startsWith("../"),"plan must be outside repository");
  const envelope=JSON.parse(readFileSync(abs,"utf8"));
  must(exact(envelope,mode==="apply"?["plan","approvedDigest","confirmation"]:["plan"]),"invalid private envelope");
  const applicationUrl=process.env.ULC_LINZ_PRODUCTION_DATABASE_URL;
  const migrationUrl=process.env.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL;
  const securityLogUrl=process.env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL;
  must(verifyT41ExactProductionUrls({applicationUrl,migrationUrl,securityLogUrl}).exactProductionOriginVerified===true,"production origin not proven");
  const db=createPostgresDatabase(migrationUrl);
  try{
    const result=await runUlcRoleProfileMaintenance(db.client,envelope.plan,{mode,approvedDigest:envelope.approvedDigest,confirmation:envelope.confirmation});
    process.stdout.write(JSON.stringify(result)+"\n");
  }finally{await db.client.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{await cli();}catch{console.error("AP5.1 RETENTION STOP: private operator verification or transaction failed; no completion claim.");process.exitCode=1;}
}
