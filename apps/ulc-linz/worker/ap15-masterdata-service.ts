/** AP15 canonical catalog adapters. No HTTP handler is enabled by this source.
 * Authorization callbacks must verify the live authenticated actor/tenant in tx,
 * including the trainer/admin distinction. Never accept these from the browser.
 */
import {
  PostgresAp15Review, Ap15ReviewConflict,
  type Ap15Actor, type Ap15Sql, type Ap15Transaction, type Ap15DecisionStatus,
} from "./ap15-review-postgres";
import {
  proposeAp15VideoItem, parseAp15VideoDecision, decideAp15VideoItem,
  type Ap15VideoKind,
} from "./ap15-videolab-catalog";
import { PostgresUlcVideoLabRepository } from "./videolab-postgres";
import { mergeAp15CurrentOptionReferences } from "./ap15-option-merge";
import {
  PostgresUlcExerciseOptionRepository, parseUlcExerciseOptionMutation,
  type UlcExerciseOptionKind,
} from "./exercise-catalog-options";

export interface Ap15MutationAuthorization {
  propose(tx: Ap15Transaction, actor: Ap15Actor): Promise<void>;
  review(tx: Ap15Transaction, actor: Ap15Actor): Promise<void>;
}
function conflict(): never { throw new Ap15ReviewConflict("AP15_CATALOG_REVISION_CONFLICT"); }
function revision(raw: number, allowZero = false): number {
  if (!Number.isSafeInteger(raw) || raw < (allowZero ? 0 : 1) || raw >= 2147483647)
    throw new Ap15ReviewConflict("AP15_INVALID_REVISION");
  return raw;
}
function statusOf(action: "confirm" | "rename" | "merge" | "reject"): Ap15DecisionStatus {
  switch(action) {
    case "confirm": return "confirmed";
    case "rename": return "renamed";
    case "merge": return "merged";
    case "reject": return "rejected";
  }
}
/** Existing option repository uses its own begin() for advisory locks. Bind that
 * callback to the already active transaction so both writes commit together,
 * without another connection or nested independent transaction.
 */
function optionsIn(tx: Ap15Transaction): PostgresUlcExerciseOptionRepository {
  return new PostgresUlcExerciseOptionRepository({
    unsafe: (query, params) => tx.unsafe(query, params),
    begin: fn => fn(tx),
  });
}

export class Ap15MasterdataService {
  private readonly reviews: PostgresAp15Review;
  constructor(sql: Ap15Sql, private readonly auth: Ap15MutationAuthorization) {
    this.reviews = new PostgresAp15Review(sql);
  }
  proposeVideo(actor: Ap15Actor, raw: unknown, expectedRevision: number) {
    const expected = revision(expectedRevision,true);
    return this.reviews.propose(actor,async tx=>{
      await this.auth.propose(tx,actor);
      const repo=new PostgresUlcVideoLabRepository(tx);
      const current=await repo.listCatalog(actor.organizationId);
      if (current.revision!==expected) return conflict();
      const result=proposeAp15VideoItem(current,raw,crypto.randomUUID());
      const saved=await repo.saveCatalog(actor.organizationId,current.revision,result.draft);
      if (!saved) return conflict();
      return { ref:{kind:result.kind,id:result.id,revision:saved.revision},value:saved };
    });
  }
  decideVideo(actor: Ap15Actor, ref: {kind:Ap15VideoKind; id:string; createdRevision:number}, raw:unknown, expectedRevision:number) {
    const decision=parseAp15VideoDecision(raw), expected=revision(expectedRevision);
    if (decision.kind!==ref.kind || decision.id!==ref.id) return conflict();
    return this.reviews.resolve(actor,ref,statusOf(decision.action),tx=>this.auth.review(tx,actor),async(tx)=>{
      const repo=new PostgresUlcVideoLabRepository(tx);
      const current=await repo.listCatalog(actor.organizationId);
      if (current.revision!==expected) return conflict();
      const result=decideAp15VideoItem(current,decision);
      // Even confirmation takes the existing CAS append path. A concurrent
      // full-catalog writer cannot slip between a read-only check and review.
      // No previous row changes; confirm appends an identical catalog revision.
      const saved=await repo.saveCatalog(actor.organizationId,current.revision,result.draft);
      if (!saved) return conflict();
      return {revision:saved.revision,value:saved,...(result.targetId ? {targetId:result.targetId}:{})};
    });
  }
  proposeOption(actor: Ap15Actor, raw: unknown) {
    const value=parseUlcExerciseOptionMutation(raw);
    if (value.action!=="create") throw new Ap15ReviewConflict("AP15_CREATE_ONLY");
    return this.reviews.propose(actor,async tx=>{
      await this.auth.propose(tx,actor);
      const option=await optionsIn(tx).save(actor.organizationId,value);
      return {ref:{kind:option.kind,id:option.key,revision:option.revision},value:option};
    });
  }
  /** Use existing T29 write locks; merge references before retiring the source. */
  decideOption(actor: Ap15Actor, ref: {kind:UlcExerciseOptionKind; id:string; createdRevision:number},
    action:"confirm"|"rename"|"reject"|"merge", expectedRevision:number, name?:string, target?:{id:string;revision:number}) {
    const expected=revision(expectedRevision);
    if (action!=="confirm" && action!=="rename" && action!=="reject" && action!=="merge")
      throw new Ap15ReviewConflict("AP15_INVALID_STATUS");
    if (action==="rename" ? typeof name!=="string" : name!==undefined)
      throw new Ap15ReviewConflict("AP15_INVALID_NAME");
    if (action==="merge" ? !target || typeof target.id!=="string" : target!==undefined)
      throw new Ap15ReviewConflict("AP15_INVALID_MERGE_TARGET");
    if (target) revision(target.revision);
    return this.reviews.resolve(actor,ref,statusOf(action),tx=>this.auth.review(tx,actor),async tx=>{
      const repo=optionsIn(tx);
      return repo.withWriteLock(actor.organizationId,async()=>{
        const rows=await repo.list(actor.organizationId,tx);
        const item=rows.find(x=>x.kind===ref.kind&&x.key===ref.id&&x.isActive);
        if (!item || item.revision!==expected) return conflict();
        if (action==="confirm") return {revision:item.revision,value:item};
        if (action==="merge") {
          const destination=rows.find(x=>x.kind===ref.kind&&x.key===target!.id&&x.revision===target!.revision);
          if (!destination) return conflict();
          await mergeAp15CurrentOptionReferences(tx,actor.organizationId,item,destination);
          const retired=await repo.save(actor.organizationId,{action:"deactivate",kind:ref.kind,key:ref.id,label:item.label,expectedRevision:expected});
          return {revision:retired.revision,targetId:destination.key,value:retired};
        }
        const updated=await repo.save(actor.organizationId,{
          action:action==="rename"?"rename":"deactivate",kind:ref.kind,key:ref.id,
          label:action==="rename"?name:item.label,expectedRevision:expected,
        });
        return {revision:updated.revision,value:updated};
      });
    });
  }
}
