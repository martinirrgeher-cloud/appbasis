import { describe, expect, it } from "vitest";

import {
  InMemoryTrainingPlanRepository,
  TrainingPlanConflictError,
  TrainingPlanService,
  TrainingPlanTargetOccupiedError,
  TrainingPlanValidationError,
} from "../src/index";

function deterministicIds(...ids: string[]): () => string {
  let index = 0;
  return () => ids[index++] ?? `generated-${index}`;
}
describe("AP13 revision boundaries", () => {
  it("preserves empty focuses, legacy prefixes and ordered nested sets through copy and updates", async () => {
    const service = new TrainingPlanService({ repository: new InMemoryTrainingPlanRepository(),
      createId: deterministicIds() });
    const focuses = [{name:"Leer",start:1},{name:"Kraft",start:1},{name:"Ende",start:2}];
    const setDetails = [{amount:"80",unit:"kg",repetitions:"5"},{amount:"90",unit:"kg",repetitions:"3"}];
    const plan = await service.create("org", {subjectId:"a",planDate:"2026-12-01",note:"Tag",focuses,
      items:[{kind:"exercise",name:"Laufen"},{kind:"block",name:"B",exercises:[{name:"Squat",sets:"2",setDetails}]}]});
    focuses[0]!.name = "Changed";
    const copy = await service.copyCurrentTo("org",plan.id,1,"a","2026-12-02");
    expect(copy?.revision.focuses).toEqual(plan.revision.focuses);
    expect(copy?.revision.focuses?.[0]?.name).toBe("Leer");
    expect(copy?.revision.items[1]?.itemId).not.toBe(plan.revision.items[1]?.itemId);
    expect(copy?.revision.items[1]).toMatchObject({exercises:[{setDetails}]});
    await expect(service.copyCurrentTo("org",plan.id,1,"a","2026-12-02")).rejects.toBeInstanceOf(TrainingPlanTargetOccupiedError);
    await expect(service.update("org",plan.id,1,{items:[]})).rejects.toBeInstanceOf(TrainingPlanValidationError);
    const changed = await service.update("org",plan.id,1,{items:[],focuses:[{name:"Nur Titel",start:0}]});
    expect(changed?.revision.focuses).toEqual([{name:"Nur Titel",start:0}]);
    expect((await service.findRevision("org",plan.id,1))?.focuses).toEqual(copy?.revision.focuses);
    await expect(service.copyCurrentTo("org",plan.id,1,"b","2026-12-02")).rejects.toBeInstanceOf(TrainingPlanConflictError);
  });
  it.each([[1,0],[0,2],[-1,0],[0,0.5]])("rejects malformed ranges %i %i", async (a,b) => {
    const service = new TrainingPlanService({ repository: new InMemoryTrainingPlanRepository(), createId: deterministicIds() });
    await expect(service.create("org",{ subjectId:"a",planDate:"2026-12-01",items:[{kind:"exercise",name:"X"}],
      focuses:[{name:"A",start:a},{name:"B",start:b}] })).rejects.toBeInstanceOf(TrainingPlanValidationError);
  });
});
