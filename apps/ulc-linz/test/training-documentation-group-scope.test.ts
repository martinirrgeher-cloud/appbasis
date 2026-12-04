import { describe, expect, it } from "vitest";
import { createUlcDocumentationGroupScope } from "../worker/training-documentation-group-scope";

function fixture(options: {
  role?: "trainer" | "admin" | "athlete" | "parent";
  assigned?: boolean;
  membership?: boolean;
  validDate?: boolean;
  missingActor?: boolean;
} = {}) {
  const calls: Array<{ query: string; args: unknown[] }> = [];
  const sql = {
    async unsafe(query: string, args: Array<string | number | boolean | null> = []) {
      calls.push({ query, args });
      if (query.includes("FROM ulc_linz_membership")) {
        return options.missingActor ? [] : [{
          source_role: options.role ?? "trainer",
          subject_id: options.role === "athlete" ? "athlete-own" : "trainer-one",
        }];
      }
      if (query.includes("FROM appbasis_training_group AS g")) {
        return options.assigned === false ? [] : [
          { id: "group-one", name: "Irrgeher", short_name: null },
        ];
      }
      if (query.includes("FROM appbasis_athlete_group_membership AS ag")) {
        if (options.membership === false || options.assigned === false ||
            options.validDate === false) return [];
        return query.includes("LIMIT 1")
          ? [{ athlete_id: "athlete-one" }]
          : [{ athlete_id: "athlete-one", group_id: "group-one" }];
      }
      throw new Error("Unexpected SQL: " + query);
    },
  };
  return { scope: createUlcDocumentationGroupScope(sql), calls };
}

describe("documentation group scope", () => {
  it("only lists the current trainer's groups and athletes", async () => {
    const test = fixture();
    const roster = await test.scope.listVisible("club-one", "identity-one");
    expect(roster).toEqual({
      groupRequired: true,
      groups: [{ id: "group-one", name: "Irrgeher", shortName: null }],
      memberships: [{ subjectId: "athlete-one", groupId: "group-one" }],
    });
    expect(test.calls[1]?.query).toContain("appbasis_trainer_group_membership");
    expect(test.calls[2]?.query).toContain("trainer.is_active = true");
    expect(test.calls.every(c => c.args[0] === "club-one")).toBe(true);
  });

  it("returns an empty roster for unassigned trainers, not all athletes", async () => {
    const test = fixture({ assigned: false });
    expect(await test.scope.listVisible("club-one", "identity-one"))
      .toEqual({ groupRequired: true, groups: [], memberships: [] });
    expect(await test.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-one", "2026-12-03",
    )).toBe(false);
  });

  it("rejects direct reads and writes for subjects outside current assignments", async () => {
    const test = fixture({ membership: false });
    expect(await test.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-one", "2026-12-03",
    )).toBe(false);
    expect(test.calls.at(-1)?.query).toContain("appbasis_trainer_group_membership");
    const assigned = fixture();
    expect(await assigned.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-one", "2026-12-03",
    )).toBe(true);
    expect(await assigned.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-one", "not-a-date",
    )).toBe(false);
  });

  it("retains organization-level admin access and exact own-athlete scope", async () => {
    const admin = fixture({ role: "admin" });
    expect((await admin.scope.listVisible("club-one", "identity-one"))?.groupRequired)
      .toBe(false);
    expect(await admin.scope.canAccessSubject(
      "club-one", "identity-one", "any-athlete", "2026-12-03",
    )).toBe(true);
    const athlete = fixture({ role: "athlete" });
    expect(await athlete.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-own", "2026-12-03",
    )).toBe(true);
    expect(await athlete.scope.canAccessSubject(
      "club-one", "identity-one", "athlete-one", "2026-12-03",
    )).toBe(false);
  });

  it("fails closed when the identity is missing or the role is unsupported", async () => {
    expect(await fixture({ missingActor: true }).scope.listVisible("org", "id"))
      .toBeNull();
    expect(await fixture({ role: "parent" }).scope.canAccessSubject(
      "org", "id", "athlete-one", "2026-12-03",
    )).toBe(false);
  });
});
