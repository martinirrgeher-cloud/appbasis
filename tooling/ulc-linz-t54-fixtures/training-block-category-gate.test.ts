import {describe,it,expect} from "vitest";
import {InMemoryTrainingBlockRepository,TrainingBlockService,
  TrainingBlockValidationError} from "@appbasis/training-blocks";
import {createUlcTrainingBlockService} from "../worker/training-blocks-service";
import type {PostgresUlcExerciseOptionRepository,
 UlcExerciseOptionTx} from "../worker/exercise-catalog-options";

describe("T54 shared category write/delete serialization",()=>{
 it("locks all category writes, allows unchanged inactive category in existing block, rejects new use",async()=>{
  let active=true;
  const trace:string[]=[];
  const opts:Pick<PostgresUlcExerciseOptionRepository,"list"|"withWriteLock">={
    async list(org){
      expect(org).toBe("ulc-linz-preview");
      trace.push("check");
      return [{
        kind:"category",key:"x_custom",label:"Custom",parentKey:null,unit:"",
        inputType:null,sortOrder:10,revision:1,isActive:active,
      }];
    },
    async withWriteLock(org,callback){
      expect(org).toBe("ulc-linz-preview");
      trace.push("lock");
      try {
        return await callback({unsafe:async()=>[]} as UlcExerciseOptionTx);
      }finally{trace.push("unlock");}
    },
  };
  let n=0;
  const blocks=new TrainingBlockService({
    repository:new InMemoryTrainingBlockRepository(),
    now:()=>new Date("2026-10-10T12:00:00.000Z"),
    createId:()=>["block-1","block-item-1","block-2","block-item-2"][n++]??"id-"+n,
  });
  const service=createUlcTrainingBlockService({
    blocks,
    vocabulary:opts,
    masterdata:{async readOrganizationSnapshot(){return {trainingGroups:[]};}},
    exerciseCatalog:{async listItems(){return [];}},
  });
  const created=await service.create("ulc-linz-preview",{
    name:"Kategorie-Lifecycle",audienceIds:[],category:"x_custom",exercises:[],
  });
  expect(created.revision.category).toBe("x_custom");
  expect(trace.slice(0,3)).toEqual(["lock","check","unlock"]);
  active=false;
  await expect(service.create("ulc-linz-preview",{
    name:"Darf nicht",audienceIds:[],category:"x_custom",exercises:[],
  })).rejects.toBeInstanceOf(TrainingBlockValidationError);
  await expect(service.duplicate("ulc-linz-preview",created.id)).rejects
    .toBeInstanceOf(TrainingBlockValidationError);
  const updated=await service.update("ulc-linz-preview",created.id,
    created.currentRevision,{
      name:"Kategorie erhalten",audienceIds:[],category:"x_custom",exercises:[],
    });
  expect(updated?.revision.category).toBe("x_custom");
  expect(updated?.revision.name).toBe("Kategorie erhalten");
  await expect(service.update("ulc-linz-preview",created.id,
    updated!.currentRevision,{
      name:"Neue ungültige Zuordnung",audienceIds:[],category:"x_missing",exercises:[],
    })).rejects.toBeInstanceOf(TrainingBlockValidationError);
  // Historical text categories were valid before T50 and are still
  // editable when unchanged, even though no shared option exists.
  const legacy=createUlcTrainingBlockService({
    blocks,
    masterdata:{async readOrganizationSnapshot(){return {trainingGroups:[]};}},
    exerciseCatalog:{async listItems(){return [];}},
  });
  const historical=await legacy.create("ulc-linz-preview",{
    name:"Altbestand",audienceIds:[],category:"Drills",exercises:[],
  });
  const retained=await service.update("ulc-linz-preview",historical.id,
    historical.currentRevision,{
      name:"Historischer Block umbenannt",audienceIds:[],
      category:"Drills",exercises:[],
    });
  expect(retained?.revision.category).toBe("Drills");
  await expect(service.create("ulc-linz-preview",{
    name:"Keine neue Legacy-Nutzung",audienceIds:[],
    category:"Drills",exercises:[],
  })).rejects.toBeInstanceOf(TrainingBlockValidationError);
  expect(trace.filter(x=>x==="lock").length).toBe(
    trace.filter(x=>x==="unlock").length);
 });
});
