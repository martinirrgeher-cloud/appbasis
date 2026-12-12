import { describe, expect, it, vi } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_YOUTH_SHARED_SCRIPT } from "../worker/youth-shared-script";

function sourceBetween(source: string, before: string, after: string): string {
  const start = source.indexOf(before);
  const end = source.indexOf(after, start + before.length);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

function menuRecheck(ready: boolean, probe: () => Promise<unknown>) {
  const helper = sourceBetween(
    ULC_LINZ_APP_SCRIPT,
    "function retryKidsAttendanceFromMenu() {",
    "\nasync function navigateToAttendanceGroup(kind) {",
  );
  return new Function(
    "kidsReady", "bootstrapKids",
    "let kidsAttendanceMenuRecheckUsed = false;\n" +
      helper + "\nreturn retryKidsAttendanceFromMenu;",
  )(ready, probe) as () => void;
}

describe("K04 Kids attendance recovery – no authorization or performance regression", () => {
  it("accepts the exact authorized /api/modules/kids group contract seen on Stage", () => {
    const validation = sourceBetween(
      ULC_KIDS_SCRIPT,
      "function kidsValidGroup(group) {",
      "\nfunction kidsValidSnapshot(",
    );
    const isValid = new Function(
      ULC_YOUTH_SHARED_SCRIPT + "\n" + validation + "\nreturn kidsValidGroup;",
    )() as (group: unknown) => boolean;
    const stageReply = {
      module: { moduleId: "kids" },
      access: { view: true },
      trainingGroups: [{
        id: "31845325-5617-47f4-86e2-26e6c8fc269d",
        name: "Kindertraining",
        shortName: null,
      }],
    };
    expect(stageReply.module.moduleId).toBe("kids");
    expect(stageReply.access.view).toBe(true);
    expect(stageReply.trainingGroups.every(isValid)).toBe(true);
    expect(ULC_KIDS_SCRIPT).toContain('requestJson("/api/modules/kids")');
    expect(ULC_KIDS_SCRIPT).toContain('groups.every(kidsValidGroup)');
  });

  it("rechecks the existing authenticated Kids bootstrap at most once after opening Anwesenheit", () => {
    const probe = vi.fn(async () => undefined);
    const recheck = menuRecheck(false, probe);
    recheck();
    recheck();
    recheck();
    expect(probe).toHaveBeenCalledTimes(1);

    const mainMenu = sourceBetween(
      ULC_LINZ_APP_SCRIPT,
      'for (const control of document.querySelectorAll("[data-nav-view]")) {',
      'for (const control of document.querySelectorAll("[data-open-attendance-menu]")) {',
    );
    expect(mainMenu).toContain("setAppNavAttendanceOpen(!appNavAttendanceOpen);");
    expect(mainMenu).toContain("if (appNavAttendanceOpen) retryKidsAttendanceFromMenu();");
    const quickMenu = sourceBetween(
      ULC_LINZ_APP_SCRIPT,
      'for (const control of document.querySelectorAll("[data-open-attendance-menu]")) {',
      'for (const control of document.querySelectorAll("[data-attendance-target]")) {',
    );
    expect(quickMenu).toContain("retryKidsAttendanceFromMenu();");
  });

  it("does not recheck when Kids is ready or change server-derived visibility", () => {
    const probe = vi.fn(async () => undefined);
    menuRecheck(true, probe)();
    expect(probe).not.toHaveBeenCalled();
    const helper = sourceBetween(
      ULC_LINZ_APP_SCRIPT,
      "function retryKidsAttendanceFromMenu() {",
      "\nasync function navigateToAttendanceGroup(kind) {",
    );
    expect(helper).not.toMatch(/\.hidden\s*=|\.disabled\s*=|fetch\s*\(/);
    expect(helper).toContain("void bootstrapKids();");
    expect(ULC_LINZ_APP_HTML).toContain('data-attendance-target="kids"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('target === "kids" ? kidsReady');
    expect(ULC_LINZ_APP_SCRIPT).toContain('kidsAttendanceMenuRecheckUsed = false;');
    expect(ULC_LINZ_APP_SCRIPT).toContain('attendanceSessionGeneration += 1;');
  });

  it("does not add another request to the parallel sign-in bootstrap", () => {
    const signin = sourceBetween(
      ULC_LINZ_APP_SCRIPT,
      "async function acceptSession(next) {",
      "\nasync function bootstrapSelfRegistration() {",
    );
    expect(signin.match(/bootstrapKids\(\)/g)).toHaveLength(1);
    expect(signin).not.toContain("retryKidsAttendanceFromMenu");
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });
});
