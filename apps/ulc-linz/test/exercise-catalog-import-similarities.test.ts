import { describe, expect, it } from "vitest";
import { planUlcImportSimilarities as plan } from "../worker/exercise-catalog-import-similarities";

const row = (recordKey: string, name: string, similarNames: string[] = [], rowNumber = 2) =>
  ({ recordKey, name, similarNames, rowNumber });
const item = (id: string, name: string, similarExerciseIds: string[] = []) =>
  ({ id, name, similarExerciseIds });
const fresh = (recordKey: string) => ({ kind: "new", recordKey });
const existing = (id: string) => ({ kind: "existing", id });

describe("AP7 single-sheet similarity planning", () => {
  it("resolves forward and backward references, symmetrizes and deduplicates in either row order", () => {
    const a = row("a", "A-Skip", ["B-Skip", "C-Skip", " B-SKIP "]);
    const b = row("b", "B-Skip", [], 3);
    const c = row("c", "C-Skip", ["A-Skip"], 4);
    const result = plan([a,b,c], []);
    expect(result.get("a")?.targets).toEqual([fresh("b"),fresh("c")]);
    expect(result.get("b")?.targets).toEqual([fresh("a")]);
    expect(result.get("c")?.targets).toEqual([fresh("a")]);
    expect(result.get("a")?.issues[0]?.code).toBe("DUPLICATE_SIMILAR_EXERCISE");
    expect(plan([c,b,a], [])).toEqual(result);
  });

  it("matches normalized existing names and preserves links omitted in a partial file", () => {
    const result = plan([row("a","A  Skip"),row("b","B-Skip",["A Skip"])],
      [item("id-a","A Skip",["id-c"]),item("id-c","C-Skip",["id-a"])]);
    expect(result.get("a")?.targets).toEqual([existing("id-c"),fresh("b")]);
    expect(result.get("b")?.targets).toEqual([existing("id-a")]);
  });

  it("reports self, unknown and ambiguous file targets and duplicate normalized names", () => {
    const result = plan([row("a","A",["A","X","B"]),row("b","B"),row("b2"," b ")], []);
    expect(result.get("a")?.issues.map(issue => issue.code)).toEqual([
      "SELF_SIMILARITY","UNKNOWN_SIMILAR_EXERCISE","AMBIGUOUS_SIMILAR_EXERCISE",
    ]);
    expect(result.get("b")?.issues[0]?.code).toBe("DUPLICATE_EXERCISE_NAME");
    expect(result.get("b2")?.issues[0]?.code).toBe("DUPLICATE_EXERCISE_NAME");
  });

  it("does not choose between ambiguous stored targets", () => {
    const result = plan([row("a","A",["X"])],[item("x1","X"),item("x2","x")]);
    expect(result.get("a")?.issues[0]?.code).toBe("AMBIGUOUS_SIMILAR_EXERCISE");
    expect(result.get("a")?.targets).toEqual([]);
  });

  it("blocks a write when it would lose an existing inaccessible relationship", () => {
    const result = plan([row("a","A")],[item("a","A",["hidden"])]);
    expect(result.get("a")?.issues[0]?.code).toBe("UNKNOWN_SIMILAR_EXERCISE");
  });
});
