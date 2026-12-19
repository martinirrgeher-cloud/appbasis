import { describe, expect, it } from "vitest";

import {
  InMemoryTrainingDocumentationRepository,
  TrainingDocumentationService,
} from "@appbasis/training-documentation";
import type {
  TrainingPlanSnapshot,
} from "@appbasis/training-plans";

import {
  createUlcTrainingDocumentationService,
  UlcTrainingDocumentationDetailedSetsUnsupportedError,
} from "../worker/training-documentation-service";
import type { UlcTrainingPlanService } from "../worker/training-plans-service";

const PLAN: TrainingPlanSnapshot = Object.freeze({
  id: "plan-1",
  organizationId: "org-1",
  subjectId: "athlete-1",
  planDate: "2026-10-26",
  currentRevision: 3,
  createdAt: "2026-10-25T10:00:00.000Z",
  updatedAt: "2026-10-25T11:00:00.000Z",
  revision: Object.freeze({
    organizationId: "org-1",
    planId: "plan-1",
    revision: 3,
    note: "Planhinweis",
    createdAt: "2026-10-25T11:00:00.000Z",
    items: Object.freeze([
      Object.freeze({
        kind: "exercise" as const,
        itemId: "item-1",
        sourceExerciseId: "exercise-1",
        name: "30 m Sprint",
        sets: "2",
        repetitions: "4",
        amount: "30",
        unit: "m",
        comment: "locker",
        sortOrder: 0,
      }),
      Object.freeze({
        kind: "block" as const,
        itemId: "block-item-1",
        sourceBlockId: "block-1",
        sourceBlockRevision: 2,
        name: "Sprung",
        durationMinutes: 20,
        note: "Technik",
        sortOrder: 1,
        exercises: Object.freeze([]),
      }),
    ]),
  }),
});

function planService(plan: TrainingPlanSnapshot | null = PLAN) {
  return {
    async listSubjects() {
      return Object.freeze([
        Object.freeze({
          id: "athlete-1",
          firstName: "Anna",
          lastName: "Beispiel",
          displayName: "Anna Beispiel",
        }),
      ]);
    },
    async findCurrentBySubjectDate() {
      return plan ?? undefined;
    },
    async listAttendanceForSubjectDateRange() {
      return Object.freeze([
        Object.freeze({
          sessionId: "session-1",
          sessionDate: "2026-10-26",
          status: "present" as const,
        }),
      ]);
    },
  } as unknown as UlcTrainingPlanService;
}

function documentationService() {
  let id = 0;
  return new TrainingDocumentationService({
    repository: new InMemoryTrainingDocumentationRepository(),
    createId: () => "documentation-" + String(++id),
    now: () => new Date("2026-10-26T09:00:00.000Z"),
  });
}

describe("ULC training documentation adapter", () => {
  it("fails closed before any documentation write for standalone or nested T52 sets", async () => {
    const source = PLAN.revision.items.find((item) => item.kind === "exercise");
    const block = PLAN.revision.items.find((item) => item.kind === "block");
    if (!source || !block) throw new Error("Missing documented fixtures");
    const detailed = Object.freeze({
      ...source,
      sets: "3",
      repetitions: null,
      amount: null,
      unit: null,
      setDetails: Object.freeze([
        {repetitions: "10", amount: "110", unit: "kg"},
        {repetitions: "10", amount: "120", unit: "kg"},
        {repetitions: "10", amount: "130", unit: "kg"},
      ]),
    });
    const standalone = Object.freeze({
      ...PLAN,
      revision: Object.freeze({...PLAN.revision, items: Object.freeze([detailed])}),
    });
    const nested = Object.freeze({
      ...PLAN,
      revision: Object.freeze({
        ...PLAN.revision,
        items: Object.freeze([
          Object.freeze({...block, exercises: Object.freeze([detailed])}),
        ]),
      }),
    });
    for (const plan of [standalone, nested]) {
      const documentation = documentationService();
      const service = createUlcTrainingDocumentationService({
        documentation,
        plans: planService(plan),
      });
      await expect(service.start("org-1", "athlete-1", "2026-10-26"))
        .rejects.toBeInstanceOf(UlcTrainingDocumentationDetailedSetsUnsupportedError);
      await expect(documentation.findCurrentBySubjectDate(
        "org-1", "athlete-1", "2026-10-26",
      )).resolves.toBeUndefined();
    }
  });

  it("still returns an existing document after a plan gains individual sets", async () => {
    const documentation = documentationService();
    const existing = createUlcTrainingDocumentationService({
      documentation, plans: planService(),
    });
    const started = await existing.start("org-1", "athlete-1", "2026-10-26");
    const source = PLAN.revision.items.find((item) => item.kind === "exercise");
    if (!source) throw new Error("Missing documented fixture");
    const detailed = Object.freeze({
      ...PLAN,
      revision: Object.freeze({
        ...PLAN.revision,
        items: Object.freeze([Object.freeze({
          ...source,
          sets: "1",
          repetitions: null,
          amount: null,
          unit: null,
          setDetails: Object.freeze([{repetitions: "10", amount: "120", unit: "kg"}]),
        })]),
      }),
    });
    const again = createUlcTrainingDocumentationService({
      documentation, plans: planService(detailed),
    });
    const result = await again.start("org-1", "athlete-1", "2026-10-26");
    expect(result.id).toBe(started.id);
  });

  it("starts from the exact plan revision and copies actual defaults", async () => {
    const service = createUlcTrainingDocumentationService({
      documentation: documentationService(),
      plans: planService(),
    });

    const started = await service.start(
      "org-1",
      "athlete-1",
      "2026-10-26",
    );

    expect(started).toMatchObject({
      subjectId: "athlete-1",
      sourcePlanId: "plan-1",
      sourcePlanRevision: 3,
      status: "draft",
      revision: {
        note: "Planhinweis",
        attendance: [
          {
            participantId: "athlete-1",
            displayName: "Anna Beispiel",
            status: "present",
          },
        ],
        items: [
          {
            kind: "exercise",
            name: "30 m Sprint",
            plannedRepetitions: "4",
            actualRepetitions: "4",
            performed: true,
          },
          {
            kind: "block",
            name: "Sprung",
            plannedDurationMinutes: 20,
            actualDurationMinutes: 20,
            performed: true,
          },
        ],
      },
    });
  });

  it("returns the existing documentation on repeated start", async () => {
    const documentation = documentationService();
    const service = createUlcTrainingDocumentationService({
      documentation,
      plans: planService(),
    });

    const first = await service.start(
      "org-1",
      "athlete-1",
      "2026-10-26",
    );
    const second = await service.start(
      "org-1",
      "athlete-1",
      "2026-10-26",
    );

    expect(second.id).toBe(first.id);
    expect(second.currentRevision).toBe(1);
  });

  it("starts actual-only documentation without a prior training plan", async () => {
    const service = createUlcTrainingDocumentationService({
      documentation: documentationService(),
      plans: planService(null),
    });
    const created = await service.start("org-1", "athlete-1", "2026-10-26");
    expect(created).toMatchObject({
      sourcePlanId: null, sourcePlanRevision: null, status: "draft",
      revision: { items: [], note: null },
    });
    const day = await service.readDay("org-1", "athlete-1", "2026-10-26");
    expect(day.documentation?.id).toBe(created.id);
  });
});

it("AP13 keeps plan and actual sets separate and resolves the source revision after replanning",async () => {
  const focuses = [{name:"Warmup",start:0},{name:"Sprint",start:0}];
  const setDetails = [{amount:"80",unit:"m",repetitions:"2"},{amount:"40",unit:"m",repetitions:"3"}];
  const source = PLAN.revision.items[0]!;
  if (source.kind !== "exercise") throw Error();
  const plan = {...PLAN,revision:{...PLAN.revision,focuses,items:[{...source,
    sets:"2",repetitions:null,amount:null,unit:null,setDetails}]}};
  const documentation = documentationService();
  const service = createUlcTrainingDocumentationService({documentation,plans:planService(plan)});
  const created = await service.start("org-1","athlete-1",PLAN.planDate,"actor",true);
  const item = created.revision.items[0]!;
  if (item.kind !== "exercise") throw Error();
  expect(item.plannedSetDetails).toEqual(setDetails);
  const actualSetDetails = setDetails.map(row => ({...row,amount:"35"}));
  const saved = await service.update("org-1",created.id,1,{items:[{...item,actualSetDetails}]});
  expect(saved?.revision.items[0]).toMatchObject({plannedSetDetails:setDetails, actualSetDetails});
  await expect(service.update("org-1",created.id,2,{items:[]})).rejects.toThrow();
  const revised = createUlcTrainingDocumentationService({documentation, plans:{
    ...planService({...PLAN,currentRevision:4}),async findRevision(org,id,revision) {
      expect([org,id,revision]).toEqual(["org-1",PLAN.id,3]);
      return plan.revision;
    }}});
  expect((await revised.readDay("org-1","athlete-1",PLAN.planDate)).sourceFocuses).toEqual(focuses);
});
