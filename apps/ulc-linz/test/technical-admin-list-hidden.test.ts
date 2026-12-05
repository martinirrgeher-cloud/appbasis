import { describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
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

function renderedUsers(search = "", statusFilter = "all") {
  const opening = "function renderUserAdminList() {";
  const closing = "\n}\n\nfunction closeUserAdminPasswordReset";
  const from = reviewedUserAdminUi.indexOf(opening);
  const to = reviewedUserAdminUi.indexOf(closing, from);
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
    userAdminElements: { list, count, search: { value: search }, statusFilter: { value: statusFilter } },
    userAdminAccessReadFailures: new Map(),
    document: { createElement: (tag: string) => {
      const element = node(tag); created.push(element); return element;
    }, querySelectorAll: () => [] },
  };
  runInNewContext(reviewedUserAdminUi.slice(from,to + "\n}".length) + "\nrenderUserAdminList();",ctx);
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
  });
  it("changes no permissions, sessions, API calls or admin safety mechanisms", () => {
    const before='  const filtered = userAdminUsers.filter((user) => {';
    const after=`  // The protected production bootstrap root stays accessible for emergency
  // recovery, but is not a club-managed person account. Hide exactly this
  // identity from normal user listings, counts, search and status filters.
  const visibleUsers = userAdminUsers.filter((user) =>
    !(user.sourceRole === "admin" && user.username === "ulc.production.admin"));
  const filtered = visibleUsers.filter((user) => {`;
    expect(liveUserAdminUi.split(before)).toHaveLength(2);
    let expected=liveUserAdminUi.replace(before,after)
      .replace('(filtered.length === userAdminUsers.length ? "" : " von " + userAdminUsers.length)',
        '(filtered.length === visibleUsers.length ? "" : " von " + visibleUsers.length)')
      .replace('empty.textContent = userAdminUsers.length === 0',
        'empty.textContent = visibleUsers.length === 0');
    expect(reviewedUserAdminUi).toBe(expected);
    expect(reviewedUserAdminUi).toContain('requestJson("/api/admin/users")');
    expect(reviewedUserAdminUi).toContain('changeUserAdminStatus(user, action)');
  });
});
