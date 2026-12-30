import ap241Hunks from "./fixtures/ap241-user-admin-exact-hunks.json";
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
    // AP24.1 changes exactly these rights-editor bytes; neither account
    // administration nor the previously pinned T18/V27 protections are waived.
    for(const [after,before] of ap241Hunks){
      if(typeof after!=="string"||typeof before!=="string")throw Error("Invalid AP24.1 exact hunk");
      expect(actual.split(after)).toHaveLength(2);
      actual=actual.replace(after,before);
    }
    // AP24 is a separate Critical source candidate, not part of the T18/V27 attestation.
    // Reverse ONLY its byte-exact additions/replacements; the historic equality
    // and V27 fingerprints below continue to guard all remaining code.
    {
      const added="  if (!force && (userAdminAccessHasChanges() || userAdminAccessSnapshot?.videoLabDraftDirty || userAdminAccessSnapshot?.delegationDraftDirty) &&\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  if (!force && (userAdminAccessHasChanges() || userAdminAccessSnapshot?.videoLabDraftDirty) &&\n");
    }
    {
      const added="      }\n      try {\n        const configuration = await requestJson(\"/api/admin/users/\" + encodeURIComponent(identityId) + \"/module-delegation\");\n        if (generation !== userAdminGeneration) return;\n        if ([\"configuration-only\",\"module-configuration\"].includes(configuration?.status) && Array.isArray(configuration.modules) && Array.isArray(configuration.groups))\n          userAdminAccessSnapshot.delegation = configuration;\n      } catch {\n        if (generation !== userAdminGeneration) return;\n        // V27 or unavailable schema: leave the current effective rights UI unchanged.\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"");
    }
    {
      const added="  // Presentation only: keep every server-provided module and its individual rights.\n  const groups = [\n    { label: \"Anwesenheit\", keys: [\"kindertraining\", \"u12\", \"u14\", \"irrgeher\"] },\n    { label: \"Training\", keys: [\"exercise_catalog\", \"training_blocks\", \"training_planning\", \"training_documentation\", \"countdown\"] },\n    { label: \"Organisation\", keys: [\"athletes\"] },\n    { label: \"VideoLab\", keys: [\"videolab_statistics\"] },\n  ];\n  const groupFor = key => groups.find(group => group.keys.includes(key))?.label || \"Weitere Module\";\n  const orderedModules = [...snapshot.modules].sort((a, b) => {\n    const rank = key => { const index = groups.findIndex(group => group.keys.includes(key)); return index < 0 ? groups.length : index; };\n    return rank(a.key) - rank(b.key);\n  });\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  // Separate attendance-area permissions; never combine or elevate access.\n  const attendanceModules = new Set([\"kindertraining\", \"u12\", \"u14\", \"irrgeher\"]);\n");
    }
    {
      const added="  for (const module of orderedModules) {\n    const section = groupFor(module.key);\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  for (const module of snapshot.modules) {\n    const section = attendanceModules.has(module.key) ? \"attendance\" : \"other\";\n");
    }
    {
      const added="      heading.textContent = section;\n      if (section === \"VideoLab\" && snapshot.sourceRole === \"athlete\" && snapshot.videoLab?.config &&\n          orderedModules.filter(item => groupFor(item.key) === section).every(item => item.key === \"videolab_statistics\")) heading.hidden = true;\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"      heading.textContent = section === \"attendance\" ? \"Anwesenheit\" : \"Weitere Module\";\n");
    }
    {
      const added="  if (snapshot.sourceRole === \"athlete\" && snapshot.editable) {\n    renderAthleteDelegationEditor(snapshot);\n    renderAthleteVideoLabEditor(snapshot);\n  }\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  if (snapshot.sourceRole === \"athlete\" && snapshot.editable) renderAthleteVideoLabEditor(snapshot);\n");
    }
    {
      const added="  const panel = document.createElement(\"div\"); panel.className = \"card user-admin-role-change-panel\";\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  const panel = document.createElement(\"div\"); panel.className = \"card\";\n");
    }
    {
      const added="  const clean = () => !userAdminAccessHasChanges() && !snapshot.videoLabDraftDirty && !snapshot.delegationDraftDirty;\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  const clean = () => !userAdminAccessHasChanges() && !snapshot.videoLabDraftDirty;\n");
    }
    const ap24From=actual.indexOf("}\n\nfunction renderAthleteDelegationEditor(snapshot) {");
    const ap24To=ap24From+6333;
    expect(ap24From).toBeGreaterThan(0);
    const ap24Editor=actual.slice(ap24From,ap24To);
    expect(createHash("sha256").update(ap24Editor).digest("hex")).toBe("ce66287edfbb9b54323ec54ee9fc7ff9fb29b892a81f35ba2fdad1138f82fe13");
    expect(ap24Editor).toContain('/module-delegation');
    expect(ap24Editor).not.toMatch(/\bfetch\s*\(|innerHTML|outerHTML|insertAdjacentHTML/);
    actual=actual.slice(0,ap24From)+actual.slice(ap24To);
    {
      const added="    if(userAdminAccessHasChanges() || snapshot.delegationDraftDirty){showMessage(userAdminElements.accessMessage,\"Bitte andere Modulrechte zuerst speichern oder verwerfen.\");return;}\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"    if(userAdminAccessHasChanges()){showMessage(userAdminElements.accessMessage,\"Bitte andere Modulrechte zuerst speichern oder verwerfen.\");return;}\n");
    }
    {
      const added="  if((userAdminAccessSnapshot.videoLabDraftDirty || userAdminAccessSnapshot.delegationDraftDirty) && !window.confirm(\"Ungespeicherte individuelle Datenfreigaben verwerfen und übrige Modulrechte speichern?\"))return;\n";
      expect(actual.split(added)).toHaveLength(2);
      actual=actual.replace(added,"  if(userAdminAccessSnapshot.videoLabDraftDirty && !window.confirm(\"Ungespeicherte VideoLab-Rechte verwerfen und übrige Modulrechte speichern?\"))return;\n");
    }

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
