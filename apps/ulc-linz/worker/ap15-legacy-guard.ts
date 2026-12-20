/** Preserve existing full edit access to unrelated records, but prevent a
 * trainer bypassing AP15 creation or anyone bypassing review via old routes.
 */
import { assertAp15Access, type Ap15ProposalSurface } from "./ap15-access";
import { Ap15ReviewConflict, type Ap15Sql, type Ap15Transaction } from "./ap15-review-postgres";
import { PostgresUlcExerciseOptionRepository, parseUlcExerciseOptionMutation } from "./exercise-catalog-options";
import { PostgresUlcVideoLabRepository, parseVideoLabCatalog, type VideoLabCatalogDraft } from "./videolab-postgres";
function scoped(tx:Ap15Transaction):Ap15Sql{return {unsafe:(q,p)=>tx.unsafe(q,p),begin:fn=>fn(tx)};}
async function isTrainer(tx:Ap15Transaction,identity:string,org:string):Promise<boolean>{
  // Called after the live existing-edit guard has locked that membership.
  const rows=await tx.unsafe("SELECT source_role FROM ulc_linz_membership WHERE identity_id=$1 AND organization_id=$2 AND active=true AND ended_at IS NULL FOR SHARE",[identity,org]);
  if(rows.length!==1)throw new Ap15ReviewConflict("AP15_ACTOR_CONFLICT");
  return rows[0]?.source_role==="trainer";
}
export async function saveAp15GuardedExistingOption(sql:Ap15Sql,identity:string,org:string,surface:Ap15ProposalSurface,raw:unknown){
  const body=parseUlcExerciseOptionMutation(raw);
  return sql.begin(async tx=>{
    await assertAp15Access(tx,identity,"existing-edit",surface,org);
    if(body.action==="create"&&await isTrainer(tx,identity,org))throw new Ap15ReviewConflict("AP15_PROPOSAL_REQUIRED");
    const repo=new PostgresUlcExerciseOptionRepository(scoped(tx));
    return repo.withWriteLock(org,async()=>{
      if(body.action!=="create"){
        // No row lock here: AP15 review locks the review row then T29
        // advisory lock. Reading committed status avoids opposing lock order.
        const rows=await tx.unsafe("SELECT status FROM public.ulc_linz_masterdata_review WHERE organization_id=$1 AND value_kind=$2 AND value_id=$3 AND status IN ('pending','merged','rejected')",[org,body.kind,body.key]);
        if(rows.length)throw new Ap15ReviewConflict("AP15_REVIEW_REQUIRED");
      }
      return repo.save(org,body);
    });
  });
}
function asMap(draft:VideoLabCatalogDraft){
  const map=new Map<string,unknown>();
  for(const [kind,items] of [["discipline",draft.disciplines],["interval",draft.schemas],["distance",draft.distanceSchemas??[]]] as const)
    for(const item of items)map.set(kind+":"+item.id,item);
  return map;
}
export async function saveAp15GuardedExistingVideo(sql:Ap15Sql,identity:string,org:string,expected:number,raw:unknown){
  const next=parseVideoLabCatalog(raw);
  return sql.begin(async tx=>{
    await assertAp15Access(tx,identity,"existing-edit","masterdata",org);
    const repo=new PostgresUlcVideoLabRepository(tx),current=await repo.listCatalog(org);
    if(current.revision!==expected)return null;
    const before=asMap(current),after=asMap(next);
    if(await isTrainer(tx,identity,org)){
      for(const key of after.keys())if(!before.has(key))throw new Ap15ReviewConflict("AP15_PROPOSAL_REQUIRED");
    }
    const rows=await tx.unsafe("SELECT value_kind,value_id FROM public.ulc_linz_masterdata_review WHERE organization_id=$1 AND value_kind IN ('discipline','interval','distance') AND status IN ('pending','merged','rejected')",[org]);
    for(const row of rows){
      const key=String(row.value_kind)+":"+String(row.value_id);
      if(JSON.stringify(before.get(key))!==JSON.stringify(after.get(key)))
        throw new Ap15ReviewConflict("AP15_REVIEW_REQUIRED");
    }
    // Existing revision CAS makes pending-review/current-catalog races abort.
    return repo.saveCatalog(org,expected,next);
  });
}
