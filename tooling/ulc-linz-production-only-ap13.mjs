import {loadUlcSchemaCatalog} from "./ulc-linz-production-only-schema-catalog.mjs";
import {createHash} from "node:crypto";

export const AP13_MODE="reviewed-ap13-migration-first";
export const AP13_BASE=Object.freeze({
  sourceSha:"0ad3e466306450d7d4bdc803e92f3695a72afcbb",
  productionVersion:"18aaded4-754c-4d95-9611-14d4c9210176",
  deploymentReceiptId:8688989772,runId:50501637982,
  environment:"ulc-linz-production-only-evidence",
});
const must=(ok,why)=>{if(!ok)throw Error("ULC RELEASE V2 STOP: AP13 "+why);};
const hash=text=>createHash("sha256").update(text).digest("hex");
const inventory=`M\tapps/ulc-linz/package.json
A\tapps/ulc-linz/proposals/ap13/README.md
A\tapps/ulc-linz/proposals/ap13/compatibility.json
A\tapps/ulc-linz/proposals/ap13/training-blocks-v8.sql
A\tapps/ulc-linz/proposals/ap13/training-plans-v4.sql
A\tapps/ulc-linz/test/ap13.postgres.e2e.test.ts
M\tapps/ulc-linz/test/attendance-overlay-navigation.test.ts
M\tapps/ulc-linz/test/b07-controller-source-parity.test.ts
M\tapps/ulc-linz/test/irrgeher-attendance-self-registration-nav.test.ts
M\tapps/ulc-linz/test/proxy-registration-service.test.ts
M\tapps/ulc-linz/test/self-registration-access.test.ts
M\tapps/ulc-linz/test/training-documentation-service.test.ts
M\tapps/ulc-linz/test/training-plans-service.test.ts
M\tapps/ulc-linz/test/training-plans-v3-recovery.test.ts
M\tapps/ulc-linz/test/ui-disclosures.test.ts
M\tapps/ulc-linz/test/worker.test.ts
M\tapps/ulc-linz/worker/index.ts
M\tapps/ulc-linz/worker/postgres.ts
M\tapps/ulc-linz/worker/self-registration-access.ts
M\tapps/ulc-linz/worker/self-registration-controller-script.ts
M\tapps/ulc-linz/worker/self-registration-service.ts
M\tapps/ulc-linz/worker/training-blocks-service.ts
M\tapps/ulc-linz/worker/training-blocks-ui.ts
M\tapps/ulc-linz/worker/training-documentation-http.ts
M\tapps/ulc-linz/worker/training-documentation-service.ts
M\tapps/ulc-linz/worker/training-documentation-ui.ts
M\tapps/ulc-linz/worker/training-plan-editor-controller-script.ts
M\tapps/ulc-linz/worker/training-plan-model-controller-script.ts
M\tapps/ulc-linz/worker/training-plan-overview-controller-script.ts
M\tapps/ulc-linz/worker/training-plan-persistence-controller-script.ts
M\tapps/ulc-linz/worker/training-plan-picker-controller-script.ts
M\tapps/ulc-linz/worker/training-plans-http.ts
M\tapps/ulc-linz/worker/training-plans-service.ts
M\tapps/ulc-linz/worker/training-plans-ui.ts
M\tapps/ulc-linz/worker/training-session-domain.ts
M\tapps/ulc-linz/worker/training-session-postgres.ts
M\tapps/ulc-linz/worker/training-session-write-actor.ts
M\tapps/ulc-linz/worker/training-session-write-scope.ts
M\tapps/ulc-linz/worker/ui.ts
M\tmodules/training-blocks/src/postgres-repository.ts
M\tmodules/training-blocks/src/repository.ts
M\tmodules/training-blocks/src/service.ts
M\tmodules/training-blocks/src/training-block.ts
A\tmodules/training-blocks/test/ap13.test.ts
M\tmodules/training-documentation/src/service.ts
M\tmodules/training-documentation/src/training-documentation.ts
M\tmodules/training-plans/src/index.ts
M\tmodules/training-plans/src/postgres-repository.ts
M\tmodules/training-plans/src/repository.ts
M\tmodules/training-plans/src/service.ts
M\tmodules/training-plans/src/training-plan.ts
A\tmodules/training-plans/test/ap13.test.ts
A\ttooling/ulc-linz-production-only-ap13.mjs
M\ttooling/ulc-linz-production-only-release.mjs
M\ttooling/ulc-linz-release-v2-admission.mjs
M\ttooling/ulc-linz-release-v2-admission.test.mjs`;
export const ap13Changes=()=>inventory.split("\n").map(line=>({status:line[0],path:line.slice(2)}));

export function verifyAp13Admission({baseline,mainSha,pr,compare,changes,confirmation,evidence}){
  must(Object.entries(AP13_BASE).every(([k,v])=>baseline?.[k]===v)&&
    pr.number===1021&&pr.head?.ref==="codex/ap13"&&
    compare?.status==="ahead"&&compare.total_commits===1&&compare.commits?.length===1&&
    compare.commits[0].sha===mainSha&&compare.commits[0].parents?.length===1&&
    compare.commits[0].parents[0].sha===AP13_BASE.sourceSha&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&
    evidence?.verifiedFinalPRGates===true&&evidence.verifiedFinalSourceTree===true&&
    evidence.verifiedOwnerContract===true,"receipt, parent, PR, source, migration or GO drift");
  must(changes.map(x=>x.status+"\t"+x.path).join("\n")===inventory,"unexpected squash diff");
}

export const AP13_SQUASH="631bb57c699d68b5875856056dbeb0a39beb6235";
export const AP13_RECOVERY_BRANCH="codex/ap13-readiness-recovery";
const reviewedHead="3035cd81e28a918bde6a04bcbaa6ed87169a5848";
const reviewedTree="4fe9ba09472b8ab7b658a844593e1c5a96117820";
const recoveryPaths=[
  "tooling/ulc-linz-production-only-ap13.mjs",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
];

// Only the second diff is M-only. The cumulative diff must still be exactly
// #1021 (including the A status of this file), with no other paths.
export function verifyAp13Recovery({baseline,mainSha,pr,compare,changes,confirmation,evidence}){
  const first=evidence.segments?.[0],prior=first?.pr;
  const [a,b]=compare?.commits??[];
  must(Object.entries(AP13_BASE).every(([k,v])=>baseline?.[k]===v)&&
    compare?.status==="ahead"&&compare.total_commits===2&&compare.commits?.length===2&&
    a?.sha===AP13_SQUASH&&a.parents?.length===1&&a.parents[0].sha===baseline.sourceSha&&
    b?.sha===mainSha&&mainSha!==AP13_SQUASH&&b.parents?.length===1&&b.parents[0].sha===AP13_SQUASH&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha,"recovery receipt, ancestry or GO drift");
  must(Array.isArray(evidence.segments)&&evidence.segments.length===1&&first?.previousSha===baseline.sourceSha&&
    prior?.number===1021&&prior.merged===true&&typeof prior.merged_at==="string"&&prior.base?.ref==="main"&&
    prior.user?.login==="martinirrgeher-cloud"&&prior.merge_commit_sha===AP13_SQUASH&&
    prior.head?.ref==="codex/ap13"&&prior.head.sha===reviewedHead&&first.tree===reviewedTree&&
    first.verifiedReview===true&&first.verifiedMainCI===true&&first.verifiedPRGates===true&&
    first.policyRequired===true&&first.verifiedSourceTree===true,"missing exact reviewed #1021");
  must(pr.head?.ref===AP13_RECOVERY_BRANCH&&pr.number>1021&&pr.number===evidence.recoveryPr&&
    pr.head.sha===evidence.reviewHead&&pr.head.sha!==reviewedHead&&pr.head.sha!==mainSha&&
    evidence.reviewParent===AP13_SQUASH&&
    evidence.finalPolicyRequired===true&&evidence.verifiedFinalPRGates===true&&
    evidence.verifiedFinalSourceTree===true&&evidence.verifiedOwnerContract===true,
    "recovery PR, policy, source tree or owner contract drift");
  must([first.changes,changes].every(diff=>Array.isArray(diff)&&
    diff.map(x=>x.status+"\t"+x.path).join("\n")===inventory)&&
    Array.isArray(evidence.finalChanges)&&evidence.finalChanges.length===recoveryPaths.length&&
    evidence.finalChanges.every((x,i)=>x.status==="M"&&x.path===recoveryPaths[i]),"unexpected recovery diff");
}

// ULC-only overlay. The shared v2/v7 manifests remain the immutable reconstruction
// base. T52 is part of the restore history, never part of the production delta.
export function ap13OwnerContract(read,throughVersion=24){
  function pinned(path,digest){
    const text=read(path);
    must(hash(text)===digest,"digest mismatch "+path);
    return text;
  }
  const manifest=JSON.parse(pinned("apps/ulc-linz/appbasis.database.json",
    "385934ff1b33ff12131ec4033b8460827254a56f527e4d31937be9d0e4b58480"));
  const privacy=JSON.parse(pinned("apps/ulc-linz/privacy/m5-data-inventory.json",
    "1407ce3169bfce4c7b94567611a98e7019c5c58eb5ebd729e9fdbb6c67dbee37"));
  const contract=JSON.parse(pinned("apps/ulc-linz/proposals/ap13/compatibility.json",
    "3cde448a2531f211c568ea6fdb7e87cd3ba48da181c5bc1e101007cc970e1064"));
  const exports=JSON.parse(read("apps/ulc-linz/privacy/m5-export-contract.json"));
  for(const suffix of ["plan_revision","plan_revision_item","block_revision_item","documentation_revision"]){
    const table=prefix+suffix;
    const item=privacy.persistentTables.find(t=>t.id===table);
    must(item&&exports.excludedTables.some(t=>t.table===table&&t.owner===item.owner&&
      t.privacyClass===item.privacyClass),"privacy exclusion drift "+table);
  }
  const bodies=[];
  for(const entry of [contract.physicalPredecessor,...contract.migrations]){
    const sql=pinned(entry.path,entry.sha256);
    for(const owners of [manifest.owners,privacy.persistentOwners]){
      const owner=owners.find(o=>o.id===entry.owner);
      must(owner?.schemaVersion===entry.version-1&&owner.migrations.length===owner.schemaVersion,
        "non-contiguous owner history");
      owner.migrations.push(entry.path);
      owner.schemaVersion=entry.version;
    }
    if(entry!==contract.physicalPredecessor)bodies.push(sql.split("$guard$")[1]);
  }
  // Keep the historical review metadata intact. This is a candidate projection only.
  const projectedMigrationCount=privacy.repositorySchemaReview.declaredMigrationCount+3;
  must(manifest.owners.flatMap(o=>o.migrations).length===projectedMigrationCount,"restore history");
  const catalog=loadUlcSchemaCatalog(read,throughVersion);
  const tables=catalog[24].tables;
  return {manifest,privacy,tables,bodies,contract,projectedMigrationCount,catalog};
}

// Separate DB handoff, no executor. Never offer either migration on partial state.
export async function planAp13Migration(tx,read){
  const model=ap13OwnerContract(read);
  await verifyAp13Ready(tx,model,{predecessor:true});
  return model.contract.migrations;

}

// Pretty deparse stabilizes nested AND after logical restore. Pin the exact
// UTF-8 output for each CHECK, including all operators and limits.
const columns=[
  ["plan_revision_item","set_details","appbasis_training_plan_set_details_valid",
    "7239855dea595d2b80c1bc9d27237e09c87134dce5b1a6eb56de796fcad4dce9"],
  ["plan_revision","focuses","training_plan_focuses_shape",
    "eeb0f46224c2367550655652d9eafb9bdbd4560bc7dc1139b6dd55fd2e191e72"],
  ["block_revision_item","prescription","training_block_prescription_shape",
    "c1b30e3eeb1161609951466766c7bdb56a97cd0d9a09a6395b325e2cee803e19"],
];
const prefix="appbasis_training_";
export async function verifyAp13Ready(tx,{tables,bodies,catalog},{predecessor=false,ap18V26=false,v27=false,v28=false}={}){
  must(!ap18V26||!predecessor,"V26 cannot be a migration predecessor");
  must(!v27||ap18V26,"V27 must inherit V26");
  const version=v27?27:ap18V26?26:24;
  must(!v28||v27,"V28 requires V27");
  const expected=v28?[...catalog[27].tables,"ulc_linz_athlete_module_delegation"].sort():catalog?.[version]?.tables;
  must(Array.isArray(expected)&&Array.isArray(tables)&&JSON.stringify(tables)===JSON.stringify(catalog[24].tables)&&
    expected.length===catalog[version].tableCount+(v28?1:0)&&new Set(expected).size===expected.length,"owner inventory input");
  const rows=await tx.unsafe(`SELECT c.relname,
    pg_get_userbyid(c.relowner)='neondb_owner' AND c.relkind='r'
    AND has_table_privilege('ulc_linz_backup',c.oid,'SELECT') AS ready
    FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p')
    AND current_user='ulc_linz_application' AND current_setting('session_replication_role')='origin' ORDER BY c.relname COLLATE "C"`);
  must(rows.length===expected.length&&rows.every((r,i)=>r.ready===true&&r.relname===expected[i]),"owner/backup inventory");
  for(const [suffix,column,check,digest] of columns){
    if(predecessor&&column!=="set_details")continue;
    const result=await tx.unsafe(`SELECT encode(sha256(convert_to(pg_get_constraintdef(k.oid,true),'UTF8')),'hex') AS digest
      FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
      JOIN pg_constraint k ON k.conrelid=c.oid AND a.attnum=ANY(k.conkey)
      WHERE c.relnamespace='public'::regnamespace AND c.relname=$1 AND a.attname=$2
      AND a.atttypid='jsonb'::regtype AND NOT a.attnotnull AND NOT a.atthasdef
      AND NOT a.attisdropped AND a.attacl IS NULL
      AND k.conname=$3 AND k.contype='c' AND k.convalidated AND NOT k.connoinherit`,
      [prefix+suffix,column,check]);
    must(result.length===1&&result[0].digest===digest,"column or CHECK "+column);
  }
  for(const suffix of ["plan_revision","plan_revision_item","block_revision","block_revision_item"]){
    const acl=await tx.unsafe(`SELECT r.rolname, a.privilege_type, a.grantor=c.relowner AND NOT a.is_grantable AS valid
      FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
      LEFT JOIN pg_roles r ON r.oid=a.grantee
      WHERE c.relnamespace='public'::regnamespace AND c.relname=$1 AND a.grantee<>c.relowner`,[prefix+suffix]);
    const rights=acl.map(r=>r.rolname+":"+r.privilege_type).sort();
    must(acl.every(r=>r.valid===true)&&rights.join(",")==="ulc_linz_application:DELETE,ulc_linz_application:INSERT,ulc_linz_application:SELECT,ulc_linz_application:UPDATE,ulc_linz_backup:SELECT",
      "revision ACL "+suffix);
  }
  for(const [i,kind] of ["plan","block"].entries()){
    const name=prefix+kind;
    const guards=await tx.unsafe(`SELECT p.prosrc, t.tgtype=7 AND t.tgenabled='O'
      AND t.tgqual IS NULL AND t.tgnargs=0 AND NOT t.tgisinternal AND t.tgconstraint=0
      AND p.pronamespace='public'::regnamespace AND p.proname=$3
      AND pg_get_userbyid(p.proowner)='neondb_owner' AND p.prorettype='trigger'::regtype
      AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql')
      AND NOT p.prosecdef AND p.provolatile='v' AND p.pronargs=0
      AND p.proconfig=ARRAY['search_path=pg_catalog, public']
      AND NOT EXISTS (SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        WHERE a.grantee<>p.proowner) AS ready
      FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid=$1::regclass AND t.tgname=$2`,
      ["public."+name+"_revision",name+"_writer_guard",name+"_require_v"+(i===0?4:8)]);
    if(predecessor)must(!guards.length,"existing writer fence");
    else must(guards.length===1&&guards[0].ready===true&&guards[0].prosrc===bodies[i],"writer fence "+kind);
  }
  if(predecessor){
    const drift=await tx.unsafe(`SELECT FROM pg_attribute WHERE
      (attrelid='public.appbasis_training_plan_revision'::regclass AND attname='focuses') OR
      (attrelid='public.appbasis_training_block_revision_item'::regclass AND attname='prescription')
      UNION ALL SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace AND
      proname IN ('appbasis_training_plan_require_v4','appbasis_training_block_require_v8')`);
    must(!drift.length,"partial or repeated migration");
  }
  return true;
}
