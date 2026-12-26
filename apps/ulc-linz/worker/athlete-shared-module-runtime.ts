import { PostgresAthleteMasterdataRepository, lockTrainingGroupsForRead } from "@appbasis/athletes";
import { PostgresExerciseCatalogRepository } from "@appbasis/exercise-catalog";
import { PostgresTrainingBlockRepository, TrainingBlockService } from "@appbasis/training-blocks";
import type { PermissionPostgresClient } from "@appbasis/permissions";
import { PostgresUlcExerciseOptionRepository } from "./exercise-catalog-options";
import { createUlcExerciseCatalogRuntimeRepository, type UlcExerciseCatalogRuntimeMode } from "./exercise-catalog-runtime";
import { createUlcExerciseCatalogService } from "./exercise-catalog-service";
import { createUlcTrainingBlockService } from "./training-blocks-service";

/** Only used inside the centrally authorized outer repeatable-read transaction.
 * No nested pooled connection, subject lists, contacts or usage aggregation.
 * Existing protected catalog and block repository fences remain in force. */
export async function createAthleteSharedModuleRuntime(tx:PermissionPostgresClient,organizationId:string,mode:UlcExerciseCatalogRuntimeMode){
  if(mode!=="standard-module-protected-preview"&&mode!=="standard-module-protected-production")throw new Error("Protected catalog required");
  const bound={unsafe:tx.unsafe.bind(tx),begin:async <T>(callback:(client:PermissionPostgresClient)=>Promise<T>)=>callback(tx)};
  const options=new PostgresUlcExerciseOptionRepository(bound);
  const scope=(org:string)=>{if(org!==organizationId)throw new Error("Shared module organization boundary crossed");};
  // Serialize against vocabulary mutation; lock acquired before group reads.
  await options.withWriteLock(organizationId,async()=>undefined);
  await lockTrainingGroupsForRead(tx,organizationId);
  const groups=await new PostgresAthleteMasterdataRepository(tx).readActiveTrainingGroups(organizationId);
  const masterdata={async readOrganizationSnapshot(org:string){
    scope(org);
    return {trainingGroups:groups,athletes:[],athleteContacts:[],trainers:[],athleteGroupMemberships:[],trainerGroupMemberships:[]};
  }};
  const exerciseCatalog=createUlcExerciseCatalogService({
    repository:createUlcExerciseCatalogRuntimeRepository({mode,sql:bound,vocabulary:options,catalogImportTransaction:tx}),
    masterdata,options,
  });
  const repository=new PostgresTrainingBlockRepository(bound,tx);
  const blockService=new TrainingBlockService({repository});
  const base=createUlcTrainingBlockService({
    blocks:blockService,masterdata,exerciseCatalog:new PostgresExerciseCatalogRepository(bound,{catalogImportTransaction:tx}),
    vocabulary:options,usageWriteMode:"verified-subject-only",
  });
  const trainingBlocks={...base,
    async listOverview(org:string,actor:string){
      scope(org);
      const blocks=await blockService.list(org);
      const favorites=new Set(await repository.listFavoriteBlockIds(org,actor));
      return blocks.map(block=>({block,isFavorite:favorites.has(block.id),usageCount:0,lastUsedAt:null}));
    },
    async findOverview(org:string,actor:string,id:string){
      scope(org);
      const block=await blockService.findCurrent(org,id);
      if(!block)return undefined;
      const favorites=new Set(await repository.listFavoriteBlockIds(org,actor));
      return {block,isFavorite:favorites.has(block.id),usageCount:0,lastUsedAt:null};
    },
  };
  return {exerciseCatalog,exerciseCatalogOptions:options,trainingBlocks};
}
