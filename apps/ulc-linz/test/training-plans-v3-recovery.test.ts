import { describe, expect, it } from "vitest";
import { ULC_TRAINING_PLANS_SCRIPT } from "../worker/training-plans-ui";

const source = ULC_TRAINING_PLANS_SCRIPT;
function section(first: string, last: string): string {
  const a = source.indexOf(first);
  const b = source.indexOf(last, a + first.length);
  if (a < 0 || b <= a || source.indexOf(first, a + first.length) >= 0)
    throw new Error("Missing/duplicate K03d canonical recovery section: " + first);
  return source.slice(a, b);
}
const keys = section(
  "const TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY =",
  "\nfunction isTrainingPlanSubject(",
);
const reader = section(
  "function setTrainingPlanSessionIdentity(identityId) {",
  "\nfunction trainingPlanRestoreLeaveBackup(",
);
const writer = section(
  "function trainingPlanWriteLeaveBackup(existing) {",
  "\nfunction trainingPlanClearLeaveBackup(",
);
const clearing = section(
  "function trainingPlanClearLeaveBackup(subjectId, planDate) {",
  "\nfunction persistTrainingPlanOnPageHide()",
);
if (!keys.includes("appbasis.training-plan.leave-backup.v1") ||
    !keys.includes("appbasis.training-plan.leave-backup.v3") ||
    !writer.includes("version: 3,")) {
  throw new Error("K03d backup version isolation missing");
}

const LEGACY_KEY = "appbasis.training-plan.leave-backup.v1";
const V3_KEY = "appbasis.training-plan.leave-backup.v3";
const LEGACY = {
  kind: "exercise",
  name: "Kniebeugen",
  sets: "3",
  repetitions: "10",
  amount: "120",
  unit: "kg",
};
const DETAILED = {
  kind: "exercise",
  name: "Kniebeugen",
  sets: "3",
  repetitions: "",
  amount: "",
  unit: "",
  setDetails: [
    {repetitions: "10", amount: "110", unit: "kg"},
    {repetitions: "10", amount: "120", unit: "kg"},
    {repetitions: "10", amount: "130", unit: "kg"},
  ],
};
const snapshot = (version: 2 | 3, item: unknown, identityId="user-1") => ({
  version, identityId, subjectId: "athlete-1",
  planDate: "2026-11-10", planId: "plan-1", expectedRevision: 3,
  draft: {note: "", items: [item]},
});

function harness() {
  const data = new Map<string, string>();
  let denyV3Write = false;
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (denyV3Write && key === V3_KEY) throw new Error("QuotaExceededError");
      data.set(key, value);
    },
    removeItem: (key: string) => { data.delete(key); },
  };
  const make = new Function(
    "localStorage",
    '"use strict";\n' + keys +
    '\nlet trainingPlanSessionIdentityId = "";\n' +
    'let trainingPlanSelectedSubjectId = "athlete-1";\n' +
    'let trainingPlanEditorDate = "2026-11-10";\n' +
    'let trainingPlanDraft = null;\n' +
    reader + "\n" + writer + "\n" + clearing + "\n" +
    "return {setSession: setTrainingPlanSessionIdentity, " +
    "read: trainingPlanReadLeaveBackup, " +
    "write: trainingPlanWriteLeaveBackup, " +
    "clear: trainingPlanClearLeaveBackup, " +
    "setDraft: value => { trainingPlanDraft = value; }};",
  );
  const app = make(store) as {
    setSession: (id: string) => void;
    read: () => {version: number; draft: {items: unknown[]}} | null;
    write: (existing: {id: string; currentRevision: number}) => void;
    clear: (subjectId: string, planDate: string) => void;
    setDraft: (draft: unknown) => void;
  };
  return {
    ...app, data, store,
    setQuotaFailure: (value: boolean) => { denyV3Write = value; },
  };
}

describe("K03d T52 recovery isolation against stale T51 tabs", () => {
  it("writes ordered individual-set drafts ONLY to v3 storage and never exposes them under the T51 key", () => {
    const app = harness();
    app.setSession("user-1");
    app.setDraft({note: "", items: [DETAILED]});
    app.write({id: "plan-1", currentRevision: 3});
    expect(app.data.has(LEGACY_KEY)).toBe(false);
    const v3 = JSON.parse(app.data.get(V3_KEY)!);
    expect(v3.version).toBe(3);
    expect(v3.draft.items[0].setDetails).toEqual(DETAILED.setDetails);
    expect(app.read()?.draft.items[0]).toEqual(DETAILED);
  });

  it("moves an older validated T51 draft forward exactly once without changing its values", () => {
    const app = harness();
    app.setSession("user-1");
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, LEGACY)));
    const moved = app.read();
    expect(moved?.version).toBe(3);
    expect(moved?.draft.items[0]).toEqual(LEGACY);
    expect(app.data.has(LEGACY_KEY)).toBe(false);
    expect(JSON.parse(app.data.get(V3_KEY)!).draft.items[0]).toEqual(LEGACY);
  });

  it("never lets an old T51 recovery overwrite an existing T52 individual-set recovery", () => {
    const app = harness();
    app.setSession("user-1");
    app.data.set(V3_KEY, JSON.stringify(snapshot(3, DETAILED)));
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, LEGACY)));
    expect(app.read()?.draft.items[0]).toEqual(DETAILED);
    expect(JSON.parse(app.data.get(V3_KEY)!).draft.items[0]).toEqual(DETAILED);
  });

  it("does not delete the only older backup when storage quota blocks the one-way move", () => {
    const app = harness();
    app.setSession("user-1");
    const old = JSON.stringify(snapshot(2, LEGACY));
    app.data.set(LEGACY_KEY, old);
    app.setQuotaFailure(true);
    expect(app.read()).toBeNull();
    expect(app.data.get(LEGACY_KEY)).toBe(old);
    expect(app.data.has(V3_KEY)).toBe(false);
  });

  it("discards BOTH v3 and matching v2 drafts so a stale backup cannot reappear", () => {
    const app = harness();
    app.setSession("user-1");
    app.data.set(V3_KEY, JSON.stringify(snapshot(3, DETAILED)));
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, LEGACY)));
    app.clear("athlete-1", "2026-11-10");
    expect(app.data.has(V3_KEY)).toBe(false);
    expect(app.data.has(LEGACY_KEY)).toBe(false);
    expect(app.read()).toBeNull();
  });

  it("never clears a backup for a different date, subject or identity", () => {
    for (const change of [
      {planDate: "2026-11-11"}, {subjectId: "athlete-2"},
      {identityId: "user-2"},
    ]) {
      const app = harness();
      app.setSession("user-1");
      const v3 = JSON.stringify({...snapshot(3, DETAILED), ...change});
      const v2 = JSON.stringify({...snapshot(2, LEGACY), ...change});
      app.data.set(V3_KEY, v3);
      app.data.set(LEGACY_KEY, v2);
      app.clear("athlete-1", "2026-11-10");
      expect(app.data.get(V3_KEY)).toBe(v3);
      expect(app.data.get(LEGACY_KEY)).toBe(v2);
    }
  });

  it("clears the matching v2 backup even when a different v3 day is present", () => {
    const app = harness();
    app.setSession("user-1");
    const v3 = JSON.stringify({...snapshot(3, DETAILED),planDate: "2026-11-11"});
    app.data.set(V3_KEY, v3);
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, LEGACY)));
    app.clear("athlete-1", "2026-11-10");
    expect(app.data.get(V3_KEY)).toBe(v3);
    expect(app.data.has(LEGACY_KEY)).toBe(false);
  });

  it("rejects forged v2 setDetails and clears backups of a previous identity", () => {
    const app = harness();
    app.setSession("user-1");
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, DETAILED)));
    expect(app.read()).toBeNull();
    expect(app.data.has(V3_KEY)).toBe(false);
    app.data.set(LEGACY_KEY, JSON.stringify(snapshot(2, LEGACY)));
    app.data.set(V3_KEY, JSON.stringify(snapshot(3, DETAILED)));
    app.setSession("user-2");
    expect(app.data.has(LEGACY_KEY)).toBe(false);
    expect(app.data.has(V3_KEY)).toBe(false);
  });
});

it("AP13 isolates structured recovery from tabs unable to preserve empty sections", () => {
  const app = harness();
  app.setSession("user-1");
  const focuses = [{name:"Leer",start:0},{name:"Kraft",start:0}];
  app.setDraft({note:"",items:[DETAILED],focuses});
  app.write({id:"plan-1",currentRevision:3});
  expect(app.data.has(V3_KEY)).toBe(false);
  expect(app.read()?.draft).toEqual({note:"",items:[DETAILED],focuses});
  app.setSession("user-2");
  expect(app.read()).toBeNull();
});
