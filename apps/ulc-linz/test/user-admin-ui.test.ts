import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("ULC administration onboarding UI", () => {
  it("shows a mobile admin-only area linked from navigation", () => {
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="users"');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-dashboard" hidden');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-form"');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-copy"');
    expect(ULC_LINZ_APP_HTML).toContain('data-dashboard-view="users"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (section === "users") return userAdminReady;');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'card.hidden = !isAppNavigationAvailable(card.dataset.dashboardView || "")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain('section === "users" && userAdminReady');
  });

  it("exposes a separate athlete VideoLab editor and a session-bound connection check",()=>{
    expect(ULC_LINZ_APP_SCRIPT).toContain('renderAthleteVideoLabEditor(snapshot)');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/videolab-access"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('Ausgewählte Gruppen');
    expect(ULC_LINZ_APP_SCRIPT).toContain('VideoLab-Rechte speichern');
    expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/modules/videolab/link/access")');
    expect(ULC_LINZ_APP_HTML).toContain('id="vl-connect" type="button" hidden disabled');
  });

  it("offers an explicit bounded role change and confirmation",()=>{
    expect(ULC_LINZ_APP_SCRIPT).toContain('renderUserRoleChange(snapshot)');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/role-change"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('Rollenwechsel bestätigen');
    expect(ULC_LINZ_APP_SCRIPT).toContain('Modulrechte werden zurückgesetzt');
  });

  it("provisions trainer, athlete, and independent functionary identities through protected APIs", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/admin/users")');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/api/admin/trainer-users" : "/api/admin/athlete-users"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('role === "trainer"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('role === "athlete"');
    expect(ULC_LINZ_APP_HTML).toContain('<option value="functionary">Funktionär</option>');
    expect(ULC_LINZ_APP_SCRIPT).toContain('role === "functionary" ? "/api/admin/functionary-users"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.targetRow.hidden = true');
    expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/modules/athletes/masterdata")');
    expect(ULC_LINZ_APP_SCRIPT).not.toContain('POST /api/admin/users');
  });

  it("allows password reset for independent functionaries without granting admin access", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '!["trainer", "athlete", "functionary"].includes(user.sourceRole)',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'role === "functionary" ? "/api/admin/functionary-users"',
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain(
      '!["trainer", "athlete"].includes(user.sourceRole)',
    );
  });

  it("opens a rights overview for every account and edits only allowed modules", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-access-editor"');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-access-form"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('addAction(actions, "Rechte", "Modulrechte für " + user.username');
    expect(ULC_LINZ_APP_SCRIPT).toContain('select.disabled = module.editable !== true || snapshot.editable !== true');
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (!userAdminAccessHasChanges()) return;");
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-access-pending"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.accessSave.hidden = !snapshot.editable');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-profile"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('function applyUserAdminPermissionProfile()');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (!userAdminReady || userAdminBusy || !userAdminAccessSnapshot?.editable) return');
    expect(ULC_LINZ_APP_SCRIPT).toContain('encodeURIComponent(snapshot.userId) + "/access"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('expectedGrants: snapshot.expectedGrants');
    expect(ULC_LINZ_APP_SCRIPT).toContain('expectedRevokes: snapshot.expectedRevokes');
    expect(ULC_LINZ_APP_SCRIPT).toContain('resetUserAdminSessionState();');
  });

  it("shows failed rights reads on the affected account without weakening access checks", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("const userAdminAccessReadFailures = new Map()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("userAdminAccessReadFailures.get(user.identityId)");
    expect(ULC_LINZ_APP_SCRIPT).toContain('note.setAttribute("role", "alert")');
    expect(ULC_LINZ_APP_SCRIPT).toContain("userAdminAccessReadFailures.set(identityId, reason)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("userAdminAccessReadFailures.delete(identityId)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("userAdminAccessReadFailures.clear()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("Mitgliedschaft, technische Rolle und eigene Administratorrechte prüfen.");
    expect(ULC_LINZ_APP_SCRIPT).toContain("Keine passende Organisationsmitgliedschaft gefunden.");
    expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/admin/users/" +');
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("repairPrincipalAccess");
  });

  it("clears temporary invitation text on logout and never sends emails automatically", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain('resetUserAdminSessionState();');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminInviteText = ""');
    expect(ULC_LINZ_APP_SCRIPT).toContain('navigator.clipboard.writeText(userAdminInviteText)');
    expect(ULC_LINZ_APP_HTML).toContain("kein automatischer Versand");
  });
  it("uses one compact overview plus a consistent modal for each edit action", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-new"');
    expect(ULC_LINZ_APP_HTML).toContain('<dialog id="user-admin-create-dialog"');
    expect(ULC_LINZ_APP_HTML).toContain('<dialog id="user-admin-access-editor"');
    expect(ULC_LINZ_APP_HTML).toContain('<dialog id="user-admin-reset-dialog"');
    expect(ULC_LINZ_APP_HTML).toContain('<dialog id="user-admin-invitation"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.createDialog?.showModal()');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.accessEditor?.showModal()');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.invitation?.showModal()');
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("userAdminElements.accessEditor?.scrollIntoView");
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-create-cancel"');
    expect(ULC_LINZ_APP_HTML).toContain('id="user-admin-access-cancel"');
  });

  it("keeps the user overview compact and protects unsaved rights", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain('menu.className = "user-admin-actions-menu"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('addAction(actions, "Rechte"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('function userAdminAccessHasChanges()');
    expect(ULC_LINZ_APP_SCRIPT).toContain('window.confirm("Ungespeicherte Modulrechte verwerfen?")');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (userAdminBusy) event.preventDefault()');
    expect(ULC_LINZ_APP_SCRIPT).toContain('clearUserAdminInvitation();');
    expect(ULC_LINZ_APP_SCRIPT).toContain('closeUserAdminInvitation();');
    expect(ULC_LINZ_APP_SCRIPT).toContain('userAdminElements.accessEditor?.addEventListener("cancel"');
  });

});
