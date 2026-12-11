import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ULC_TRAINING_PLANS_SCRIPT } from "../worker/training-plans-ui";

const source = readFileSync(new URL("../worker/training-plans-http.ts", import.meta.url), "utf8");
const marker = "/* ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1 */";
const start = source.indexOf(marker);
const finish = source.indexOf("const plan = await runtime.trainingPlans.update(", start + marker.length);
if (start < 0 || finish <= start || source.indexOf(marker, start + marker.length) !== -1)
  throw new Error("Missing, repeated or malformed canonical v3 stale-client guard");

// Evaluate the exact guard fragment emitted by the canonical HTTP handler.
// A duplicated hand-written condition would not detect future source drift.
const guardedUpdate = new Function(
  "current", "request", "privateJson",
  '"use strict";\n' + source.slice(start, finish) +
  '\nreturn privateJson({ updated: true }, { status: 200 });',
) as (
  current: {revision: {items: unknown[]}},
  request: {headers: Headers},
  privateJson: (body: unknown, init?: {status: number}) =>
    {body: unknown; status: number},
) => {body: unknown; status: number};

const reply = (body: unknown, init?: {status: number}) => ({
  body, status: init?.status ?? 200,
});
const run = (items: unknown[], contract?: string) =>
  guardedUpdate(
    {revision: {items}},
    {headers: new Headers(contract === undefined
      ? undefined
      : {"X-ULC-Training-Plan-Contract": contract})},
    reply,
  );
const perSet = {repetitions: "10", amount: "110", unit: "kg"};
const detailedExercise = {kind: "exercise", sets: "1", setDetails: [perSet]};
const detailedBlock = {
  kind: "block", exercises: [{kind: "exercise", setDetails: [perSet]}],
};
const compactExercise = {
  kind: "exercise", sets: "3", repetitions: "10", amount: "120", unit: "kg",
};

describe("K03d canonical v3 stale-browser write protection", () => {
  it("allows old clients to update legacy compact exercises", () => {
    expect(run([compactExercise])).toEqual({status: 200, body: {updated: true}});
    expect(run([{kind: "block", exercises: [compactExercise]}])).toMatchObject({
      status: 200,
    });
  });
  it("rejects old clients before modifying a standalone individually planned exercise", () => {
    const response = run([compactExercise, detailedExercise]);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: {code: "ULC_TRAINING_PLAN_CLIENT_UPDATE_REQUIRED"},
    });
  });
  it("rejects old clients when a nested block exercise contains set details", () => {
    expect(run([detailedBlock]).status).toBe(409);
    expect(run([compactExercise, detailedBlock]).status).toBe(409);
  });
  it("allows the exact v3 contract, never a misspelled or earlier version", () => {
    expect(run([detailedExercise], "t52-v3").status).toBe(200);
    expect(run([detailedBlock], "t52-v3").status).toBe(200);
    for(const contract of ["t52-v2", "T52-V3", "unknown", ""])
      expect(run([detailedExercise], contract).status).toBe(409);
  });
  it("new canonical browser update sends the required contract header", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"X-ULC-Training-Plan-Contract": "t52-v3"',
    );
    expect(source.indexOf("current.currentRevision !== body.expectedRevision"))
      .toBeLessThan(start);
    expect(source.indexOf("authorizeTrainingPlansRequest("))
      .toBeLessThan(start);
  });
});
