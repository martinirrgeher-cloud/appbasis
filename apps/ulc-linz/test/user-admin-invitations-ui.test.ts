import { describe, expect, it, vi } from "vitest";

import { ULC_USER_ACCESS_MODULES, permissionPresetsForRole } from "../worker/user-admin-permission-profiles";
import { ULC_LIST_INTERACTION_CSS } from "../worker/design-system";

import {
  ULC_USER_ADMIN_HTML,
  ULC_USER_ADMIN_CSS,
  ULC_USER_ADMIN_SCRIPT,
} from "../worker/user-admin-ui";

type ShareResult = "shared" | "copied" | "cancelled" | "unavailable";

function shareWith(navigator: object) {
  const start = ULC_USER_ADMIN_SCRIPT.indexOf("async function shareUserAdminText(");
  const end = ULC_USER_ADMIN_SCRIPT.indexOf("async function shareUserAdminInvitation()", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const functionSource = ULC_USER_ADMIN_SCRIPT.slice(start, end);
  return new Function("navigator", functionSource + "\nreturn shareUserAdminText;")(navigator) as (
    text: string, title: string
  ) => Promise<ShareResult>;
}

function renderedTargetOptions(
  role: "trainer" | "athlete",
  accounts: readonly Record<string, unknown>[],
  targets: Record<string, unknown>[],
) {
  const start = ULC_USER_ADMIN_SCRIPT.indexOf("function renderUserAdminTargets() {");
  const end = ULC_USER_ADMIN_SCRIPT.indexOf("\nfunction updateUserAdminControls()", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const source = ULC_USER_ADMIN_SCRIPT.slice(start, end);
  const select = {
    value: "",
    options: [] as { value: string; textContent: string; disabled: boolean }[],
    replaceChildren() { this.options = []; },
    append(option: { value: string; textContent: string; disabled: boolean }) {
      this.options.push(option);
    },
  };
  const render = new Function(
    "document", "userAdminElements", "userAdminUsers", "userAdminTargets",
    source + "\nreturn renderUserAdminTargets;",
  )(
    { createElement: () => ({ value: "", textContent: "", disabled: false }) },
    { target: select, role: { value: role } },
    accounts,
    role === "trainer" ? { trainers: targets, athletes: [] } : { trainers: [], athletes: targets },
  ) as () => void;
  render();
  return select.options;
}

describe("ULC user invitations and mobile account search", () => {
  it("offers mobile share plus clipboard fallback, with a clear security notice", () => {
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-share"');
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-copy"');
    expect(ULC_USER_ADMIN_HTML).toContain("temporäre Passwort");
    expect(ULC_USER_ADMIN_HTML).toContain("sicheren Kanal");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("userAdminInviteText =");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("clearUserAdminInvitation();");
    expect(ULC_USER_ADMIN_SCRIPT).toContain(
      'userAdminElements.share?.addEventListener("click", () => void shareUserAdminInvitation())',
    );
  });

  it("sends the invitation through the Android/native share interface", async () => {
    const share = vi.fn(async () => {});
    const clipboard = { writeText: vi.fn(async () => {}) };
    const fn = shareWith({ share, clipboard });
    await expect(fn("Temporäres Passwort: secret", "ULC Linz Testzugang"))
      .resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({
      title: "ULC Linz Testzugang",
      text: "Temporäres Passwort: secret",
    });
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it("keeps the invitation on user cancellation without copying credentials", async () => {
    const clipboard = { writeText: vi.fn(async () => {}) };
    const fn = shareWith({
      share: vi.fn(async () => { throw { name: "AbortError" }; }),
      clipboard,
    });
    await expect(fn("credential text", "Test")).resolves.toBe("cancelled");
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it("falls back to clipboard if sharing is unsupported or denied", async () => {
    const clipboard = { writeText: vi.fn(async () => {}) };
    await expect(shareWith({ clipboard })("invitation", "Test")).resolves.toBe("copied");
    expect(clipboard.writeText).toHaveBeenCalledWith("invitation");
    const denied = shareWith({
      share: vi.fn(async () => { throw { name: "NotAllowedError" }; }),
      clipboard,
    });
    await expect(denied("invitation again", "Test")).resolves.toBe("copied");
    expect(clipboard.writeText).toHaveBeenCalledWith("invitation again");
    await expect(shareWith({})("invitation", "Test")).resolves.toBe("unavailable");
  });

  it("shares only the login link for existing accounts, never their password", () => {
    const start = ULC_USER_ADMIN_SCRIPT.indexOf("async function shareExistingUserAdminLogin(");
    const end = ULC_USER_ADMIN_SCRIPT.indexOf("async function copyUserAdminInvitation()", start);
    expect(start).toBeGreaterThanOrEqual(0);
    const source = ULC_USER_ADMIN_SCRIPT.slice(start, end);
    expect(source).toContain("window.location.origin");
    expect(source).toContain("Benutzername:");
    expect(source).toContain("bestehenden Passwort");
    expect(source).not.toContain("temporaryPassword");
    expect(source).not.toContain("userAdminInviteText");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("const canLink = user.active && !user.blocked && !incomplete && !retired");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("shareExistingUserAdminLogin(user.username)");
  });

  it("blocks duplicate onboarding for already linked active, blocked, and inactive accounts", () => {
    const subjects = ["trainer-active", "trainer-blocked", "trainer-inactive", "trainer-new"];
    const accounts = [
      { identityId: "u1", username: "trainer.aktiv", sourceRole: "trainer",
        subjectId: subjects[0], active: true, blocked: false },
      { identityId: "u2", username: "trainer.gesperrt", sourceRole: "trainer",
        subjectId: subjects[1], active: true, blocked: true },
      { identityId: "u3", username: "trainer.inaktiv", sourceRole: "trainer",
        subjectId: subjects[2], active: false, blocked: false },
      // A different role must not erroneously block a trainer target.
      { identityId: "u4", username: "athlete.other", sourceRole: "athlete",
        subjectId: subjects[3], active: true, blocked: false },
    ];
    const targets = subjects.map((id) => ({ id, firstName: "Demo", lastName: id, isActive: true }));
    const options = renderedTargetOptions("trainer", accounts, targets);
    expect(options).toHaveLength(5); // Includes the empty placeholder.
    expect(options[1]).toMatchObject({ value: subjects[0], disabled: true });
    expect(options[1]!.textContent).toContain("Konto aktiv");
    expect(options[2]).toMatchObject({ value: subjects[1], disabled: true });
    expect(options[2]!.textContent).toContain("Konto gesperrt");
    expect(options[3]).toMatchObject({ value: subjects[2], disabled: true });
    expect(options[3]!.textContent).toContain("Konto inaktiv");
    expect(options[4]).toMatchObject({ value: subjects[3], disabled: false });
    expect(options[2]!.textContent).toContain("in der Benutzerliste verwalten");
    expect(ULC_USER_ADMIN_HTML).toContain("nicht erneut anlegen");
  });

  it("hides inactive athletes and prevents a second athlete account for the same person", () => {
    const options = renderedTargetOptions("athlete", [
      { username: "athlete.one", sourceRole: "athlete",
        subjectId: "athlete-linked", active: false, blocked: true },
    ], [
      { id: "athlete-linked", firstName: "Test", lastName: "Athlet", isActive: true },
      { id: "athlete-archived", firstName: "Inaktiv", lastName: "Athlet", isActive: false },
      { id: "athlete-available", firstName: "Neu", lastName: "Athlet", isActive: true },
    ]);
    expect(options.map(option => option.value)).toEqual(["", "athlete-linked", "athlete-available"]);
    expect(options[1]).toMatchObject({ disabled: true });
    expect(options[1]!.textContent).toContain("gesperrt");
    expect(options[2]).toMatchObject({ disabled: false });
  });

  it("filters user records locally and clears search, role, status and chips on session reset", () => {
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-search"');
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-status-filter"');
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-list-role-filter"');
    expect(ULC_USER_ADMIN_HTML).toContain('id="user-admin-active-filters"');
    expect(ULC_USER_ADMIN_SCRIPT).toContain('userAdminElements.search?.addEventListener("input", renderUserAdminList)');
    expect(ULC_USER_ADMIN_SCRIPT).toContain('userAdminElements.statusFilter?.addEventListener("change", renderUserAdminList)');
    expect(ULC_USER_ADMIN_SCRIPT).toContain('userAdminElements.listRoleFilter?.addEventListener("change", renderUserAdminList)');
    // T18 removes only the technical bootstrap account before any UI filter.
    const start = ULC_USER_ADMIN_SCRIPT.indexOf("function renderUserAdminList() {");
    const end = ULC_USER_ADMIN_SCRIPT.indexOf("function closeUserAdminPasswordReset", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const list = ULC_USER_ADMIN_SCRIPT.slice(start, end);
    expect(list).toContain("const visibleUsers = userAdminUsers.filter((user) =>");
    expect(list).toContain("const filtered = visibleUsers.filter((user) =>");
    expect(list).not.toMatch(/requestJson\(|fetch\(/);
    expect(ULC_USER_ADMIN_HTML).toContain('class="user-admin-filters ulc-list-commandbar"');
    expect(ULC_USER_ADMIN_CSS).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(ULC_LIST_INTERACTION_CSS).toContain("grid-template-columns: minmax(0, 1fr) auto;");

    // Execute the current session reset, including AP4's controls, rather
    // than matching only historical source spellings.
    const resetStart = ULC_USER_ADMIN_SCRIPT.indexOf("function resetUserAdminSessionState() {");
    const resetEnd = ULC_USER_ADMIN_SCRIPT.indexOf("async function bootstrapUserAdmin()", resetStart);
    expect(resetStart).toBeGreaterThanOrEqual(0);
    expect(resetEnd).toBeGreaterThan(resetStart);
    const controls = {
      search: { value: "private-name" },
      statusFilter: { value: "inactive" },
      listRoleFilter: { value: "admin" },
      activeFilters: { hidden: false, replaceChildren: vi.fn() },
      list: { replaceChildren: vi.fn() },
      count: { textContent: "(1)" },
    };
    const closeList = vi.fn();
    const noop = () => undefined;
    new Function("userAdminElements", "closeUserAdminListFilter", "noop",
      "let userAdminGeneration = 0, userAdminTargetsRequest = 0, userAdminReady = true, userAdminBusy = true, userAdminUsers = [1], userAdminTargets = {}; " +
      "const userAdminAccessReadFailures = new Map(), closeUserAdminInvitation = noop, closeUserAdminCreate = noop, closeUserAdminAccess = noop, closeUserAdminPasswordReset = noop, showMessage = noop; " +
      ULC_USER_ADMIN_SCRIPT.slice(resetStart, resetEnd) + "\nresetUserAdminSessionState();"
    )(controls, closeList, noop);
    expect(controls.search.value).toBe("");
    expect(controls.statusFilter.value).toBe("all");
    expect(controls.listRoleFilter.value).toBe("all");
    expect(controls.activeFilters.hidden).toBe(true);
    expect(controls.activeFilters.replaceChildren).toHaveBeenCalledOnce();
    expect(controls.list.replaceChildren).toHaveBeenCalledOnce();
    expect(controls.count.textContent).toBe("");
    expect(closeList).toHaveBeenCalledOnce();
  });
});

it("reloads newly added trainers on each create-dialog open without reusing stale roster", async () => {
  const script = ULC_USER_ADMIN_SCRIPT;
  const extract = (start: string, end: string) => {
    const a = script.indexOf(start), b = script.indexOf(end, a);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThan(a);
    return script.slice(a, b);
  };
  const code = [
    extract("function openUserAdminCreate() {", "\nfunction resetUserAdminSessionState()"),
    extract("async function prepareUserAdminView() {", "\nfunction renderUserAdminTargets()"),
    extract("function renderUserAdminTargets() {", "\nfunction updateUserAdminControls()"),
  ].join("\n");
  const select = {
    value: "", required: false, disabled: false,
    options: [] as { value: string; textContent: string; disabled: boolean }[],
    replaceChildren() { this.options = []; },
    append(option: { value: string; textContent: string; disabled: boolean }) { this.options.push(option); },
  };
  const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const elements = {
    createDialog: dialog, form: { reset: vi.fn() }, createError: {},
    role: { value: "trainer" }, target: select, targetRow: { hidden: false },
  };
  const rosters = [
    { trainers: [{ id: "trainer-old", firstName: "Alt", lastName: "Trainer", isActive: true },
      { id: "trainer-new", firstName: "Neu", lastName: "Trainer", isActive: true }], athletes: [] },
    { trainers: [{ id: "trainer-old", firstName: "Alt", lastName: "Trainer", isActive: true },
      { id: "trainer-new", firstName: "Neu", lastName: "Trainer", isActive: true },
      { id: "trainer-later", firstName: "Weiter", lastName: "Trainer", isActive: true }], athletes: [] },
  ];
  let requestNo = 0;
  const requestJson = vi.fn(async () => ({ masterdata: rosters[requestNo++] }));
  const harness = new Function("requestJson", "userAdminElements", "showMessage", "document", `
    let userAdminReady = true, userAdminBusy = false, userAdminGeneration = 1, userAdminTargetsRequest = 0;
    let userAdminTargets = { trainers: [{ id:"trainer-old", firstName:"Alt", lastName:"Trainer", isActive:true }], athletes: [] };
    const userAdminUsers = [];
    ${code}
    return {
      openUserAdminCreate,
      getTargets: () => userAdminTargets,
    };
  `)(requestJson, elements, vi.fn(), {
    createElement: () => ({ value: "", textContent: "", disabled: false }),
  }) as { openUserAdminCreate: () => void; getTargets: () => { trainers: {id: string}[] } | null };
  harness.openUserAdminCreate();
  expect(select.disabled).toBe(true);
  expect(select.options.map(o => o.value)).toEqual([""]);
  await vi.waitFor(() => expect(select.disabled).toBe(false));
  expect(harness.getTargets()?.trainers.map(t => t.id)).toEqual(["trainer-old", "trainer-new"]);
  expect(select.options.map(o => o.value)).toEqual(["", "trainer-old", "trainer-new"]);
  dialog.close();
  harness.openUserAdminCreate();
  await vi.waitFor(() => expect(select.options.map(o => o.value))
    .toEqual(["", "trainer-old", "trainer-new", "trainer-later"]));
  expect(requestJson).toHaveBeenCalledTimes(2);
});

it("keeps trainer choice disabled when the roster refresh fails", async () => {
  const source = ULC_USER_ADMIN_SCRIPT;
  const a = source.indexOf("async function prepareUserAdminView() {");
  const b = source.indexOf("\nfunction renderUserAdminTargets()", a);
  expect(a).toBeGreaterThanOrEqual(0);
  expect(b).toBeGreaterThan(a);
  const target = { disabled: true };
  const showMessage = vi.fn();
  const run = new Function("requestJson", "userAdminElements", "showMessage", `
    let userAdminReady = true, userAdminBusy = false, userAdminGeneration = 1;
    let userAdminTargets = null, userAdminTargetsRequest = 0;
    function renderUserAdminTargets() { throw new Error("stale roster must not render"); }
    ${source.slice(a,b)}
    return prepareUserAdminView;
  `)(vi.fn(async () => { throw new Error("NETWORK"); }), { target, createError: {} }, showMessage) as () => Promise<void>;
  await run();
  expect(target.disabled).toBe(true);
  expect(showMessage).toHaveBeenCalledWith({}, "Trainer und Athleten konnten nicht geladen werden.");
});

it("groups all modules by purpose while preserving all eleven selectors and separate role change", () => {
  const script = ULC_USER_ADMIN_SCRIPT;
  const start = script.indexOf("function userAdminAccessChoices() {");
  const end = script.indexOf("\nasync function saveUserAdminAccess(", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  type Node = {
    tag: string; className: string; textContent: string; value: string;
    hidden: boolean; disabled: boolean; title: string;
    dataset: Record<string, string>; children: Node[]; parentElement: Node | null;
    attributes: Record<string, string>; listeners: Record<string, () => void>;
    append: (...nodes: Node[]) => void; replaceChildren: () => void;
    setAttribute: (key: string, value: string) => void; addEventListener: (key: string, fn: () => void) => void;
    querySelectorAll: (selector: string) => Node[];
  };
  function element(tag: string): Node {
    const node: Node = {
      tag, className: "", textContent: "", value: "", hidden: false,
      disabled: false, title: "", dataset: {}, children: [], parentElement: null, attributes: {}, listeners: {},
      append(...nodes) { for (const child of nodes) child.parentElement = this; this.children.push(...nodes); },
      replaceChildren() { this.children = []; },
      setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(key, fn) { this.listeners[key] = fn; },
      querySelectorAll(selector) {
        const key = selector === "[data-user-access-module]" ? "userAccessModule" : "userAccessChoice";
        return this.children.flatMap(child => [...(key in child.dataset ? [child] : []), ...child.querySelectorAll(selector)]);
      },
    };
    return node;
  }
  const accessList = element("div");
  const elements = {
    accessList, accessName: element("p"), accessScope: element("p"),
    accessSave: element("button"), profileRow: element("label"),
    profile: element("select"), profileStatus: element("p"), accessPending: element("p"),
  };
  const snapshot = {
    username: "test.trainer", sourceRole: "trainer", editable: true, profiles: permissionPresetsForRole("trainer"),
    modules: ULC_USER_ACCESS_MODULES.map(({ key, label }) => ({
      key, label, level: key === "u12" ? "edit" : "none", editable: true,
    })),
  };
  const render = new Function(
    "document", "userAdminElements", "userAdminAccessSnapshot",
    "let userAdminBusy = false;\n" + script.slice(start, end) + "\nreturn { renderUserAdminAccess, applyUserAdminPermissionProfile, userAdminAccessChangeCount };",
  )({ createElement: element }, elements, snapshot) as { renderUserAdminAccess: () => void; applyUserAdminPermissionProfile: () => void; userAdminAccessChangeCount: () => number };
  render.renderUserAdminAccess();
  const headings = accessList.children.filter(child => child.tag === "h3");
  expect(headings.map(child => child.textContent)).toEqual(["Anwesenheit", "Training", "Organisation", "VideoLab"]);
  expect(headings.every(child => child.className === "user-admin-access-group-heading")).toBe(true);
  const rows = accessList.children.filter(child => child.tag === "div" && child.className === "user-admin-access-row");
  // Role change is a distinct action, not an additional module selector.
  const rolePanels = accessList.children.filter(child => child.tag === "div" && child.className === "card user-admin-role-change-panel");
  expect(rolePanels).toHaveLength(1);
  expect(rolePanels[0]?.children.map(child => child.textContent)).toEqual(["Rolle ändern", "Zum Athleten wechseln"]);
  expect(accessList.querySelectorAll("[data-user-access-module]")).toHaveLength(11);
  expect(rows).toHaveLength(11);
  expect(rows.find(row=>row.children[1]?.dataset.userAccessModule==="videolab_statistics")?.children[0]?.textContent).toBe("Statistik · Zeitmessung");
  expect(rows.map(row => [
    row.children[1]?.dataset.userAccessModule,
    row.children[0]?.textContent,
  ])).toEqual([
    "kindertraining", "u12", "u14", "irrgeher", "exercise_catalog", "training_blocks",
    "training_planning", "training_documentation", "countdown", "athletes", "videolab_statistics",
  ].map(key => [key, ULC_USER_ACCESS_MODULES.find(module => module.key === key)?.label]));
  expect(rows.slice(0, 4).map(row => row.children[0]?.textContent)).toEqual([
    "Kindertraining", "U12", "U14", "Irrgeher",
  ]);
  expect(rows[1]?.children[1]?.value).toBe("edit");
  expect(rows[0]?.children[1]?.value).toBe("none");
  expect(rows[2]?.children[1]?.value).toBe("none");
  expect(accessList.children[0]?.textContent).toBe("Anwesenheit");
  expect(accessList.children[5]?.textContent).toBe("Training");
  expect(elements.accessSave.disabled).toBe(true);
  expect(elements.profileStatus.textContent).toContain("Individuelle");
  const u12 = rows[1]!;
  u12.children[2]!.children[1]!.listeners.click!();
  expect(u12.children[1]?.value).toBe("view");
  expect(render.userAdminAccessChangeCount()).toBe(1);
  expect(elements.accessSave.disabled).toBe(false);
  expect(elements.accessPending.textContent).toContain("1 Änderung");
  u12.children[2]!.children[2]!.listeners.click!();
  expect(elements.accessSave.disabled).toBe(true);
  elements.profile.value = "kindertrainer";
  render.applyUserAdminPermissionProfile();
  expect(elements.profileStatus.textContent).toBe("Entwurf: Kindertrainer");
  expect(render.userAdminAccessChangeCount()).toBe(4);
  expect(rows.find(row => row.children[1]?.dataset.userAccessModule === "irrgeher")?.children[1]?.value).toBe("edit");
  expect(elements.accessSave.disabled).toBe(false);
  // The added role action must never appear for an administrator, parent,
  // functionary or inactive/blocked account, even with synthetic module data.
  for (const role of ["admin", "parent", "functionary"]) {
    snapshot.sourceRole = role;
    render.renderUserAdminAccess();
    expect(accessList.children.filter(child => child.className === "card user-admin-role-change-panel")).toHaveLength(0);
    expect(accessList.querySelectorAll("[data-user-access-module]")).toHaveLength(11);
  }
  snapshot.sourceRole = "trainer";
  snapshot.editable = false;
  render.renderUserAdminAccess();
  expect(accessList.children.filter(child => child.className === "card user-admin-role-change-panel")).toHaveLength(0);
  snapshot.sourceRole = "athlete";
  snapshot.editable = true;
  render.renderUserAdminAccess();
  expect(accessList.children.filter(child => child.className === "card user-admin-role-change-panel")[0]?.children[1]?.textContent).toBe("Zum Trainer wechseln");
  expect(accessList.children.some(child => child.textContent === "VideoLab-Berechtigungen sind derzeit nicht verfügbar.")).toBe(true);

});
