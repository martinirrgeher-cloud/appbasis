import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_USER_ADMIN_SCRIPT as liveUserAdminUi } from "../worker/user-admin-ui";
import { ULC_USER_ADMIN_SCRIPT as reviewedUserAdminUi } from "../../../releases/ulc-linz/t18/reviewed-user-admin-ui";

const technical = { identityId: "root", username: "ulc.production.admin",
  displayName: "ULC Linz Production Technical Admin", sourceRole: "admin",
  active: true, blocked: false, subjectId: "system-root" };
const club = { identityId: "club-admin", username: "ulc.admin",
  displayName: "Vereinsadministrator", sourceRole: "admin",
  active: true, blocked: false, subjectId: "club-admin" };
const trainer = { identityId: "trainer-1", username: "bianca.irrgeher",
  displayName: "Trainerin", sourceRole: "trainer",
  active: true, blocked: false, subjectId: "trainer-1" };

function renderedUsers(search = "", statusFilter = "all", roleFilter = "all", script = liveUserAdminUi) {
  const opening = "function renderUserAdminList() {";
  const closing = "\n}\n\nfunction closeUserAdminPasswordReset";
  const from = script.indexOf(opening);
  const to = script.indexOf(closing, from);
  expect(from).toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  const created: any[] = [];
  function node(tag: string) {
    return {
      tag, textContent: "", children: [] as any[], className: "",
      classList: { add() {} },
      append(...children: any[]) { this.children.push(...children); },
      replaceChildren() { this.children.length = 0; },
      setAttribute() {},
      addEventListener() {},
    };
  }
  const list = node("div"), count = { textContent: "" };
  const ctx = {
    userAdminUsers: [technical, club, trainer],
    userAdminElements: { list, count, search: { value: search }, statusFilter: { value: statusFilter }, listRoleFilter: { value: roleFilter } },
    userAdminAccessReadFailures: new Map(),
    document: { createElement: (tag: string) => {
      const element = node(tag); created.push(element); return element;
    }, querySelectorAll: () => [] },
  };
  runInNewContext(script.slice(from,to + "\n}".length) + "\nrenderUserAdminList();",ctx);
  const text = created.map(x => x.textContent).filter(Boolean).join(" | ");
  return { text, count: count.textContent, rows: list.children.filter((x: any) => x.tag === "article").length };
}

describe("T18: technical bootstrap account is hidden ONLY from user list", () => {
  it("keeps all other administrators and trainers visible and fixes the count", () => {
    const view=renderedUsers();
    expect(view.text).not.toContain("ULC Linz Production Technical Admin");
    expect(view.text).not.toContain("ulc.production.admin");
    expect(view.text).toContain("ulc.admin");
    expect(view.text).toContain("bianca.irrgeher");
    expect(view.rows).toBe(2);
    expect(view.count).toBe("(2)");
  });
  it("never exposes the root via search or either status filter", () => {
    const search=renderedUsers("ulc.production.admin");
    expect(search.rows).toBe(0);
    expect(search.count).toBe("(0 von 2)");
    expect(renderedUsers("", "active").rows).toBe(2);
    expect(renderedUsers("", "inactive").rows).toBe(0);
    expect(renderedUsers("", "all", "admin").rows).toBe(1);
    expect(renderedUsers("", "all", "trainer").rows).toBe(1);
    expect(renderedUsers("ulc.production.admin", "active", "admin").rows).toBe(0);
    expect(renderedUsers("", "all", "admin").count).toBe("(1 von 2)");
    expect(renderedUsers("", "all", "all", reviewedUserAdminUi).rows).toBe(2);
  });
  it("keeps the immutable T18 reviewed artifact and its original list-only delta", () => {
    const after = "  // The protected production bootstrap root stays accessible for emergency\n  // recovery, but is not a club-managed person account. Hide exactly this\n  // identity from normal user listings, counts, search and status filters.\n  const visibleUsers = userAdminUsers.filter((user) =>\n    !(user.sourceRole === \"admin\" && user.username === \"ulc.production.admin\"));\n  const filtered = visibleUsers.filter((user) => {";
    expect(reviewedUserAdminUi.split(after)).toHaveLength(2);
    const original = reviewedUserAdminUi.replace(after, "  const filtered = userAdminUsers.filter((user) => {")
      .replace("(filtered.length === visibleUsers.length ? \"\" : \" von \" + visibleUsers.length)", "(filtered.length === userAdminUsers.length ? \"\" : \" von \" + userAdminUsers.length)")
      .replace("empty.textContent = visibleUsers.length === 0", "empty.textContent = userAdminUsers.length === 0");
    // Baseline verified against the original AP4 parent d2ee9496; do not rewrite signed releases.
    expect(original.length).toBe(38946);
    expect(controllerScriptFingerprint(original)).toBe("eaacc13fb7e47651");
    expect(controllerScriptFingerprint(reviewedUserAdminUi)).toBe("3e21eeab39e49111");
  });

  it("isolates AP4/AP5 presentation and exact V27 additions while retaining T18 account, session and API protections", () => {
    // Normalize the approved AP4 list controls and explicitly scoped AP5 draft editor.
    // All remaining code, including access GET/POST bodies, account actions and session reset,
    // must equal the independently reviewed T18 implementation.
    const approvedAdditions = [
      "  listRoleFilter: document.querySelector(\"#user-admin-list-role-filter\"),\n  filterOpen: document.querySelector(\"#user-admin-filter-open\"),\n  filterDialog: document.querySelector(\"#user-admin-filter-dialog\"),\n  filterClose: document.querySelector(\"#user-admin-filter-close\"),\n  filterApply: document.querySelector(\"#user-admin-filter-apply\"),\n  filterReset: document.querySelector(\"#user-admin-filter-reset\"),\n  activeFilters: document.querySelector(\"#user-admin-active-filters\"),\n",
      "userAdminElements.listRoleFilter?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.filterOpen?.addEventListener(\"click\", () => ulcOpenListDialog(userAdminElements.filterDialog));\nuserAdminElements.filterClose?.addEventListener(\"click\", closeUserAdminListFilter);\nuserAdminElements.filterApply?.addEventListener(\"click\", closeUserAdminListFilter);\nuserAdminElements.filterReset?.addEventListener(\"click\", () => {\n  if (userAdminElements.statusFilter) userAdminElements.statusFilter.value = \"all\";\n  if (userAdminElements.listRoleFilter) userAdminElements.listRoleFilter.value = \"all\";\n  renderUserAdminList();\n});\nfunction closeUserAdminListFilter() { ulcCloseListDialog(userAdminElements.filterDialog); }\n",
      "  if (userAdminElements.listRoleFilter) userAdminElements.listRoleFilter.value = \"all\";\n  if (userAdminElements.activeFilters) { userAdminElements.activeFilters.replaceChildren(); userAdminElements.activeFilters.hidden = true; }\n  closeUserAdminListFilter();\n",
      "  const roleFilter = userAdminElements.listRoleFilter?.value || \"all\";\n",
      "  if (userAdminElements.activeFilters) ulcRenderFilterChips(userAdminElements.activeFilters, [\n    [userAdminElements.listRoleFilter, \"all\", \"Rolle\"],\n    [userAdminElements.statusFilter, \"all\", \"Status\"],\n  ], userAdminElements.filterOpen);\n"
    ];
    let actual = liveUserAdminUi;
    // V27 introduces explicitly bounded account-role and VideoLab actions. Pin
    // these exact source-candidate additions separately, not as T18-approved
    // presentation, and retain the original equality check for everything else.
    const v27From = actual.indexOf("function renderUserRoleChange(snapshot) {");
    const v27To = actual.indexOf("function applyUserAdminPermissionProfile() {", v27From);
    expect(v27From).toBeGreaterThan(0);
    expect(v27To).toBeGreaterThan(v27From);
    const v27Editors = actual.slice(v27From, v27To);
    expect(createHash("sha256").update(v27Editors).digest("hex")).toBe("1c4f3fbcc17c23de004bdf5a450ef88cd378f5af9423328b3878216b6b602547");
    expect(v27Editors).not.toMatch(/\bfetch\s*\(|innerHTML|outerHTML|insertAdjacentHTML/);
    actual = actual.slice(0, v27From) + actual.slice(v27To);
    const v27ReadFrom = actual.indexOf('    if (payload.permissions.sourceRole === "athlete" && payload.permissions.editable) {');
    const v27ReadTo = actual.indexOf("    userAdminAccessReadFailures.delete(identityId);", v27ReadFrom);
    expect(v27ReadFrom).toBeGreaterThan(0);
    expect(v27ReadTo).toBeGreaterThan(v27ReadFrom);
    expect(createHash("sha256").update(actual.slice(v27ReadFrom, v27ReadTo)).digest("hex")).toBe("a0c9ea9e0333f4f2991084022e15d5711ac40c6285788997a7f97449d7a92c77");
    actual = actual.slice(0, v27ReadFrom) + actual.slice(v27ReadTo);
    const v27Changes = [
      ['  if (!force && (userAdminAccessHasChanges() || userAdminAccessSnapshot?.videoLabDraftDirty) &&', '  if (!force && userAdminAccessHasChanges() &&'],
      ['    if(snapshot.sourceRole==="athlete"&&snapshot.videoLab?.config&&module.key==="videolab_statistics")row.hidden=true;\n', ""],
      ['  if (snapshot.sourceRole === "athlete" && snapshot.editable) renderAthleteVideoLabEditor(snapshot);\n  if (snapshot.editable && ["athlete","trainer"].includes(snapshot.sourceRole)) renderUserRoleChange(snapshot);\n', ""],
      ['  if(userAdminAccessSnapshot.videoLabDraftDirty && !window.confirm("Ungespeicherte VideoLab-Rechte verwerfen und übrige Modulrechte speichern?"))return;\n', ""],
    ] as const;
    for (const [added, original] of v27Changes) {
      expect(actual.split(added)).toHaveLength(2);
      actual = actual.replace(added, original);
    }

    for (const addition of approvedAdditions) {
      expect(actual.split(addition)).toHaveLength(2);
      actual = actual.replace(addition, "");
    }
    const roleCondition = " && (roleFilter === \"all\" || user.sourceRole === roleFilter)";
    expect(actual.split(roleCondition)).toHaveLength(2);
    actual = actual.replace(roleCondition, "");
    const ap5Fields = '  profileStatus: document.querySelector("#user-admin-profile-status"),\n  accessPending: document.querySelector("#user-admin-access-pending"),\n';
    expect(actual.split(ap5Fields)).toHaveLength(2);
    actual = actual.replace(ap5Fields, "");
    function restoreRange(start: string, end: string, oldStart = start) {
      const from = actual.indexOf(start), to = actual.indexOf(end, from);
      const oldFrom = reviewedUserAdminUi.indexOf(oldStart), oldTo = reviewedUserAdminUi.indexOf(end, oldFrom);
      expect(from).toBeGreaterThanOrEqual(0);
      expect(to).toBeGreaterThan(from);
      expect(oldFrom).toBeGreaterThanOrEqual(0);
      expect(oldTo).toBeGreaterThan(oldFrom);
      const changed = actual.slice(from, to);
      expect(changed).not.toMatch(/requestJson\s*\(|\bfetch\s*\(|innerHTML|outerHTML|insertAdjacentHTML/);
      actual = actual.slice(0, from) + reviewedUserAdminUi.slice(oldFrom, oldTo) + actual.slice(to);
    }
    restoreRange("function userAdminAccessChoices() {", "function closeUserAdminAccess(", "function userAdminAccessHasChanges() {");
    restoreRange("function renderUserAdminAccess() {", "async function saveUserAdminAccess(");
    const closeAddition = '  updateUserAdminAccessDraft();\n}\n\nasync function openUserAdminAccess';
    expect(actual.split(closeAddition)).toHaveLength(2);
    actual = actual.replace(closeAddition, '}\n\nasync function openUserAdminAccess');
    const noOpGuard = '  if (!userAdminAccessHasChanges()) return;\n';
    expect(actual.split(noOpGuard)).toHaveLength(2);
    actual = actual.replace(noOpGuard, "");
    const controlUpdate = '  updateUserAdminAccessDraft();\n  if (userAdminElements.resetConfirm)';
    expect(actual.split(controlUpdate)).toHaveLength(2);
    actual = actual.replace(controlUpdate, '  if (userAdminElements.accessSave) userAdminElements.accessSave.disabled = userAdminBusy;\n  if (userAdminElements.resetConfirm)');
    expect(actual).toBe(reviewedUserAdminUi);
    expect(liveUserAdminUi).toContain('requestJson("/api/admin/users")');
    expect(liveUserAdminUi).toContain('changeUserAdminStatus(user, action)');
  });
});
