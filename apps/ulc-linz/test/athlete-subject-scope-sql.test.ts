import { describe, expect, it, vi } from "vitest";
import { athleteSubjectScopeSql } from "../worker/athlete-subject-scope-sql";
import { PostgresUlcVideoLabRepository } from "../worker/videolab-postgres";
import type { AthleteScopeAssignment } from "../worker/athlete-module-scope";

const assignment: AthleteScopeAssignment = {
  organizationId: "club", identityId: "user", moduleKey: "videolab", scope: { kind: "own" },
};

describe("scoped VideoLab collection queries", () => {
  it("own scope binds the current identity and authoritative self subject", () => {
    const result = athleteSubjectScopeSql(assignment, "videolab", "club", 2);
    expect(result.parameters).toEqual(["user"]);
    expect(result.predicate).toContain("actor.identity_id=$2");
    expect(result.predicate).toContain("owner.subject_id=rel.subject_id");
    expect(result.predicate).toContain("rel.subject_id=a.id");
    expect(result.predicate).toContain("rel.organization_id=a.organization_id");
  });
  it("selected groups are bound parameters and current memberships only", () => {
    const malicious = "group') OR true --";
    const result = athleteSubjectScopeSql({...assignment, scope: {kind:"groups", groupIds:[malicious]}}, "videolab", "club", 4);
    expect(result.parameters).toEqual(["user", JSON.stringify([malicious])]);
    expect(result.predicate).not.toContain(malicious);
    expect(result.predicate).toContain("jsonb_array_elements_text($5::jsonb)");
    expect(result.predicate).toContain("ag.organization_id=a.organization_id");
    expect(result.predicate).toContain("g.is_active=true");
    expect(result.predicate).toContain("ag.started_on <=");
    expect(result.predicate).toContain("ag.ended_on >=");
  });
  it("club-wide scope still requires active athlete and same-tenant membership", () => {
    const result = athleteSubjectScopeSql({...assignment, scope:{kind:"organization"}}, "videolab", "club", 2);
    expect(result.predicate).toContain("a.is_active=true");
    expect(result.predicate).toContain("actor.organization_id=a.organization_id");
    expect(result.predicate).toContain("actor.source_role IN ('athlete','trainer')");
    expect(result.predicate).toContain("actor.active=true");
  });
  it("fails closed for missing, foreign, wrong-module and incompatible assignments", async () => {
    const unsafe = vi.fn(async () => []);
    const repo = new PostgresUlcVideoLabRepository({unsafe});
    for (const invalid of [undefined, {...assignment, organizationId:"foreign"}, {...assignment, moduleKey:"videolab_statistics"}, {...assignment, scope:{kind:"groups", groupIds:[]}}, {...assignment, moduleKey:"countdown", scope:{kind:"personal"}}]) {
      await expect(repo.listAthletesScoped("club", invalid as AthleteScopeAssignment)).rejects.toThrow();
    }
    expect(unsafe).not.toHaveBeenCalled();
  });
  it("scoped lists retain opt-in/deletion fences and filter before sort/limit", async () => {
    const unsafe = vi.fn(async (_query: string, _params?: (string|number|boolean|null)[]) => []);
    const repo = new PostgresUlcVideoLabRepository({unsafe});
    await repo.listAthletesScoped("club", assignment);
    const [list, lp] = unsafe.mock.calls[0]!;
    expect(lp).toEqual(["club", "user"]);
    expect(list).toContain("v.enabled");
    expect(list).toContain("appbasis_athletes_deletion");
    expect(list.indexOf("actor.identity_id=$2")).toBeLessThan(list.indexOf("ORDER BY"));
    await repo.listStatisticsScoped("club", "2026-01-01", "2026-12-31", {...assignment,moduleKey:"videolab_statistics",scope:{kind:"groups",groupIds:["g"]}});
    const [stats, sp] = unsafe.mock.calls[1]!;
    expect(sp).toEqual(["club", "2026-01-01", "2026-12-31", "user", '["g"]']);
    expect(stats).toContain("m.organization_id=$1");
    expect(stats).toContain("v.enabled");
    expect(stats).toContain("appbasis_athletes_deletion");
    expect(stats.indexOf("actor.identity_id=$4")).toBeLessThan(stats.indexOf("ORDER BY"));
    expect(stats).toContain("LIMIT 2000");
  });
});
