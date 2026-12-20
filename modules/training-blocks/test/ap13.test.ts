import { expect, it } from "vitest";
import { InMemoryTrainingBlockRepository, TrainingBlockService, TrainingBlockValidationError } from "../src/index";
function deterministicIds(...ids: string[]): () => string {
  let index = 0;
  return () => ids[index++] ?? `generated-${index}`;
}
it("AP13 preserves heterogeneous prescriptions through duplicate and legacy metadata edits",async () => {
  const service = new TrainingBlockService({repository:new InMemoryTrainingBlockRepository(),createId:deterministicIds()});
  const prescription = {name:"Lauf",sets:"2",repetitions:null,amount:null,unit:null,
    setDetails:[{amount:"200",unit:"m",repetitions:"3"},{amount:"1",unit:"km",repetitions:"1"}]};
  const input = {name:"Tempo",exercises:[{exerciseId:"run",prescription}]};
  const block = await service.create("a",input);
  const copy = await service.duplicate("a",block.id);
  expect(copy?.revision.exercises[0]?.prescription).toEqual(prescription);
  const itemId = block.revision.exercises[0]!.itemId;
  const updated = await service.update("a",block.id,1,{name:"Tempo 2",exercises:[{exerciseId:"run",itemId}]});
  expect(updated?.revision.exercises[0]?.prescription).toEqual(prescription);
  await expect(service.update("a",block.id,2,{name:"Tempo",exercises:[{exerciseId:"other",itemId}]}))
    .rejects.toBeInstanceOf(TrainingBlockValidationError);
});
