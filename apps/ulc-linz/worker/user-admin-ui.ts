import { ULC_FILTER_ICON_HTML } from "./design-system";

export const ULC_USER_ADMIN_HTML = `
<section class="app-section user-admin-page" data-app-section="users" id="users" hidden>
  <section class="hero user-admin-hero">
    <div class="user-admin-title-row">
      <h1>Benutzer</h1>
      <button type="button" class="button button--primary user-admin-icon-action" id="user-admin-new" title="Neuen Benutzer anlegen" aria-label="Neuen Benutzer anlegen">＋</button>
    </div>
  </section>
  <p id="user-admin-message" class="message message--error" role="alert" hidden></p>
  <p id="user-admin-success" class="message message--success" role="status" hidden></p>
  <section class="card user-admin-card">
    <div class="section-heading user-admin-list-heading">
      <h2>Benutzerkonten <span id="user-admin-count"></span></h2>
      <button type="button" class="button button--secondary user-admin-icon-action" id="user-admin-refresh" title="Benutzer aktualisieren" aria-label="Benutzer aktualisieren">↻</button>
    </div>
    <div class="user-admin-filters ulc-list-commandbar">
      <label>Suche
        <input id="user-admin-search" type="search" placeholder="Name oder Benutzername" maxlength="120" autocomplete="off" />
      </label>
      <button class="button button--secondary ulc-list-filter-toggle" id="user-admin-filter-open" type="button" aria-label="Filter" title="Filter" aria-haspopup="dialog" aria-controls="user-admin-filter-dialog">${ULC_FILTER_ICON_HTML}</button>
    </div>
    <div class="ulc-filter-chips" id="user-admin-active-filters" aria-label="Aktive Filter" hidden></div>
    <dialog class="ulc-list-dialog" id="user-admin-filter-dialog" aria-labelledby="user-admin-filter-title">
      <header class="ulc-list-dialog-header"><h2 id="user-admin-filter-title">Filter</h2><button class="button button--secondary ulc-list-close" id="user-admin-filter-close" type="button" aria-label="Filter schließen" title="Schließen">✕</button></header>
      <div class="ulc-list-dialog-body">
        <label>Rolle
          <select id="user-admin-list-role-filter">
            <option value="all">Alle Rollen</option>
            <option value="admin">Administrator</option>
            <option value="trainer">Trainer</option>
            <option value="athlete">Athlet</option>
            <option value="parent">Eltern</option>
            <option value="functionary">Funktionär</option>
          </select>
        </label>
        <label>Status
          <select id="user-admin-status-filter">
            <option value="all">Alle</option>
            <option value="active">Aktiv</option>
            <option value="inactive">Inaktiv / gesperrt</option>
          </select>
        </label>
      </div>
      <footer class="ulc-list-dialog-footer"><button class="button button--secondary" id="user-admin-filter-reset" type="button">Zurücksetzen</button><button class="button button--primary" id="user-admin-filter-apply" type="button">Anwenden</button></footer>
    </dialog>
    <div id="user-admin-list" class="user-admin-list"></div>
  </section>

  <dialog id="user-admin-create-dialog" class="user-admin-dialog" aria-labelledby="user-admin-create-title" aria-modal="true">
    <header class="user-admin-dialog__header">
      <h2 id="user-admin-create-title">Benutzer anlegen</h2>
      <button type="button" class="button button--secondary user-admin-dialog__close" id="user-admin-create-close" aria-label="Anlegen schließen" title="Schließen">✕</button>
    </header>
    <p class="settings-note">Bestehenden Trainer oder Athleten zuordnen. Bereits verknüpfte Konten – auch gesperrte oder inaktive – in der Benutzerliste verwalten, nicht erneut anlegen. Beim ersten Login muss das Passwort geändert werden.</p>
    <p id="user-admin-create-error" class="message message--error" role="alert" hidden></p>
    <form id="user-admin-form" class="form-stack">
      <label>Rolle
        <select id="user-admin-role" required>
          <option value="trainer">Trainer</option>
          <option value="athlete">Athlet</option>
          <option value="functionary">Funktionär</option>
        </select>
      </label>
      <label id="user-admin-target-row">Zuordnung
        <select id="user-admin-target" required><option value="">Bitte auswählen</option></select>
      </label>
      <label>Benutzername
        <input id="user-admin-username" minlength="3" maxlength="30" pattern="[a-z0-9._]+" autocomplete="off" required />
      </label>
      <label>Anzeigename
        <input id="user-admin-name" maxlength="120" autocomplete="off" required />
      </label>
      <label>E-Mail (optional, kein automatischer Versand)
        <input id="user-admin-email" type="email" maxlength="320" autocomplete="off" />
      </label>
      <label>Temporäres Passwort
        <input id="user-admin-password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required />
      </label>
      <div class="user-admin-dialog__footer">
        <button type="button" class="button button--secondary" id="user-admin-create-cancel">Abbrechen</button>
        <button type="submit" class="button button--primary" id="user-admin-create">Anlegen</button>
      </div>
    </form>
  </dialog>

  <dialog id="user-admin-access-editor" class="user-admin-dialog" aria-labelledby="user-admin-access-title" aria-modal="true">
    <header class="user-admin-dialog__header">
      <div>
        <h2 id="user-admin-access-title">Modulrechte</h2>
        <p id="user-admin-access-name" class="user-admin-dialog__subheading"></p>
      </div>
      <button class="button button--secondary user-admin-dialog__close" type="button" id="user-admin-access-close" aria-label="Modulrechte schließen" title="Schließen">✕</button>
    </header>
    <label id="user-admin-profile-row" class="user-admin-profile-row" hidden>Rollenvorlage
      <select id="user-admin-profile"><option value="">Individuelle Berechtigungen</option></select>
    </label>
    <p id="user-admin-profile-status" class="settings-note" aria-live="polite"></p>
    <p id="user-admin-access-scope" class="settings-note"></p>
    <p class="user-admin-access-legend">– Kein Zugriff · Auge: Lesen · Stift: Bearbeiten</p>
    <p id="user-admin-access-message" class="message message--error" role="alert" hidden></p>
    <form id="user-admin-access-form">
      <div class="user-admin-access-list" id="user-admin-access-list"></div>
      <div class="user-admin-dialog__footer user-admin-access-footer">
        <p id="user-admin-access-pending" class="settings-note" role="status"></p>
        <button class="button button--secondary" type="button" id="user-admin-access-cancel">Abbrechen</button>
        <button class="button button--primary" type="submit" id="user-admin-access-save" disabled>Speichern</button>
      </div>
    </form>
  </dialog>

  <dialog id="user-admin-reset-dialog" class="user-admin-dialog" aria-labelledby="user-admin-reset-title" aria-modal="true">
    <header class="user-admin-dialog__header">
      <h2 id="user-admin-reset-title">Passwort zurücksetzen</h2>
      <button type="button" class="button button--secondary user-admin-dialog__close" id="user-admin-reset-close" aria-label="Passwortfenster schließen" title="Schließen">✕</button>
    </header>
    <form id="user-admin-reset-form" class="form-stack">
      <p id="user-admin-reset-target" class="settings-note"></p>
      <p class="settings-note">Alle bisherigen Sitzungen werden beendet. Beim nächsten Login muss das Passwort geändert werden.</p>
      <p id="user-admin-reset-error" class="message message--error" role="alert" hidden></p>
      <label>Neues temporäres Passwort
        <input id="user-admin-reset-password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required />
      </label>
      <div class="user-admin-dialog__footer">
        <button class="button button--secondary" type="button" id="user-admin-reset-cancel">Abbrechen</button>
        <button class="button button--primary" type="submit" id="user-admin-reset-confirm">Zurücksetzen</button>
      </div>
    </form>
  </dialog>

  <dialog id="user-admin-invitation" class="user-admin-dialog" aria-labelledby="user-admin-invite-title" aria-modal="true">
    <header class="user-admin-dialog__header">
      <h2 id="user-admin-invite-title">Zugang weitergeben</h2>
      <button type="button" class="button button--secondary user-admin-dialog__close" id="user-admin-invite-close" aria-label="Einladung schließen" title="Schließen">✕</button>
    </header>
    <p class="settings-note">Zugang angelegt oder Passwort zurückgesetzt. Die Einladung enthält das temporäre Passwort – bitte nur über einen sicheren Kanal teilen. Das Passwort wird hier nicht dauerhaft gespeichert.</p>
    <p id="user-admin-invite-message" class="message message--error" role="alert" hidden></p>
    <div class="user-admin-dialog__footer user-admin-invite-actions">
      <button type="button" class="button button--primary" id="user-admin-share">Einladung teilen</button>
      <button type="button" class="button button--secondary" id="user-admin-copy">Kopieren</button>
    </div>
  </dialog>
</section>
`;

export const ULC_USER_ADMIN_CSS = `
.user-admin-page, .user-admin-card { min-width: 0; }
.user-admin-hero { margin-bottom: 10px; }
.user-admin-title-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.user-admin-title-row h1 { margin: 0; }
.user-admin-icon-action { width: 42px; min-width: 42px; min-height: 42px; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 1.35rem; line-height: 1; }
.user-admin-list-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.user-admin-list-heading h2 { margin: 0; font-size: 1.08rem; }
.user-admin-filters label { min-width: 0; font-size: .82rem; }
.user-admin-filters input { width: 100%; min-width: 0; font-size: 16px; }
.user-admin-list { display: grid; gap: 0; min-width: 0; }
.user-admin-profile-row { display: grid; gap: 5px; margin: 10px 0; }
.user-admin-profile-row select { width: 100%; min-height: 42px; font-size: 16px; }

.user-admin-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); min-width: 0; }
.user-admin-row:last-child { border-bottom: 0; }
.user-admin-row__identity { display: grid; gap: 3px; min-width: 0; overflow-wrap: anywhere; }
.user-admin-row__identity strong { font-size: 1rem; line-height: 1.2; }
.user-admin-row__meta { font-size: .81rem; color: var(--secondary); }
.user-admin-row__status { font-size: .77rem; font-weight: 600; color: var(--secondary); }
.user-admin-row__status--active { color: var(--text); }
.user-admin-row__actions { display: flex; align-items: center; gap: 5px; justify-content: flex-end; min-width: 0; }
.user-admin-row__actions .button, .user-admin-actions-menu summary { min-height: 38px; padding: 6px 9px; font-size: .88rem; white-space: nowrap; }
.user-admin-actions-menu { position: relative; }
.user-admin-actions-menu summary { display: inline-flex; align-items: center; justify-content: center; list-style: none; cursor: pointer; border: 1px solid var(--border); border-radius: var(--radius); font-size: 1.3rem; line-height: 1; min-width: 38px; }
.user-admin-actions-menu summary::-webkit-details-marker { display: none; }
.user-admin-actions-menu[open] summary { background: var(--card); }
.user-admin-actions-menu__content { position: absolute; right: 0; top: calc(100% + 3px); z-index: 15; min-width: 160px; max-width: min(260px, calc(100vw - 44px)); padding: 5px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 7px 22px rgb(0 0 0 / 16%); display: grid; gap: 3px; }
.user-admin-actions-menu__content button { display: block; width: 100%; text-align: left; min-height: 40px; }
.user-admin-dialog { width: min(510px, calc(100vw - 20px)); max-width: min(510px, calc(100vw - 20px)); max-height: calc(100dvh - 20px); padding: 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); color: var(--text); overflow-y: auto; box-sizing: border-box; }
.user-admin-dialog::backdrop { background: rgb(15 23 42 / 55%); }
.user-admin-dialog__header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; position: sticky; top: -16px; padding: 5px 0 12px; background: var(--card); z-index: 2; }
.user-admin-dialog__header h2 { margin: 0; font-size: 1.24rem; }
.user-admin-dialog__subheading { margin: 3px 0 0; color: var(--secondary); font-size: .86rem; }
.user-admin-dialog__footer { position: sticky; bottom: -16px; margin-top: 12px; padding: 12px 0 3px; display: flex; gap: 8px; justify-content: flex-end; align-items: center; flex-wrap: wrap; background: var(--card); z-index: 2; }
.user-admin-dialog__footer .button { min-height: var(--ab-touch-target); }
.user-admin-dialog .form-stack { display: grid; gap: 10px; margin-top: 0; }
.user-admin-dialog input, .user-admin-dialog select { min-width: 0; width: 100%; font-size: 16px; }
.user-admin-dialog .message { margin: 9px 0; }
.user-admin-access-list { display: grid; gap: 0; margin: 8px 0; }
.user-admin-access-group-heading { margin: 14px 0 4px; padding: 6px 8px; border-radius: 6px; background: var(--muted); font-size: .9rem; font-weight: 700; }
.user-admin-role-change-panel { margin-top: 16px; border-top: 2px solid var(--border); }
.user-admin-role-change-panel > h3 { margin-top: 0; }
.user-admin-access-group-heading:first-child { margin-top: 0; }
.user-admin-access-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; align-items: center; padding: 2px 0; border-bottom: 1px solid var(--border); }
.user-admin-access-row span { min-width: 0; overflow-wrap: anywhere; font-size: .9rem; }
.user-admin-access-row[data-changed="true"] > span { font-weight: 700; }
.user-admin-access-choices { display: grid; grid-template-columns: repeat(3, var(--ab-touch-target)); gap: 0; }
.user-admin-access-choices .button { min-width: var(--ab-touch-target); min-height: var(--ab-touch-target); padding: 2px; font-size: .72rem; white-space: nowrap; border-radius: 6px; }
.user-admin-access-choices .button[aria-pressed="true"] { font-weight: 700; }
.user-admin-access-row > select[hidden] { display: none; }
.user-admin-access-scope-field { grid-column: 1 / -1; display: grid; gap: 4px; padding: 2px 0 6px; min-width: 0; }
.user-admin-access-scope-field[hidden] { display: none; }
.user-admin-access-scope-field select { width: 100%; }
.user-admin-access-scope-field fieldset { display: grid; gap: 4px; border: 0; padding: 0; margin: 0; }
.user-admin-access-scope-field fieldset[hidden] { display: none; }
.user-admin-access-scope-field fieldset label { display: flex; gap: 8px; align-items: center; }
.user-admin-access-choices .button::before, .user-admin-access-locked::before { content: ""; display: inline-block; width: 18px; height: 18px; background: currentColor; mask: var(--user-access-icon) center / contain no-repeat; pointer-events: none; }
.user-admin-access-choices [data-user-access-choice="none"] { --user-access-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%221.8%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M5%2012h14%22%2F%3E%3C%2Fsvg%3E"); }
.user-admin-access-choices [data-user-access-choice="view"] { --user-access-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%221.8%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M2%2012s3.5-6%2010-6%2010%206%2010%206-3.5%206-10%206S2%2012%202%2012Z%22%2F%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%222.5%22%2F%3E%3C%2Fsvg%3E"); }
.user-admin-access-choices [data-user-access-choice="edit"] { --user-access-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%221.8%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m14%205%205%205M4%2020l5-1L20%208l-5-5L4%2014z%22%2F%3E%3C%2Fsvg%3E"); }
.user-admin-access-locked::before { width: 13px; height: 13px; vertical-align: middle; margin-right: 4px; --user-access-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%221.8%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Crect%20x%3D%225%22%20y%3D%2210%22%20width%3D%2214%22%20height%3D%2210%22%20rx%3D%222%22%2F%3E%3Cpath%20d%3D%22M8%2010V7a4%204%200%200%201%208%200v3%22%2F%3E%3C%2Fsvg%3E"); }
.user-admin-access-locked { text-align: right; color: var(--secondary); max-width: 146px; }
.user-admin-access-footer > p { flex: 0 0 100%; margin: 0; }
.user-admin-access-footer > .button { flex: 1; }
.user-admin-access-legend { font-size: .76rem; color: var(--secondary); margin: 6px 0; }
.user-admin-invite-actions { justify-content: flex-start; }
@media (max-width: 390px) {
  .user-admin-dialog { width: calc(100vw - 12px); max-width: calc(100vw - 12px); max-height: calc(100dvh - 12px); padding: 12px; }
  .user-admin-dialog__header { top: -12px; }
  .user-admin-dialog__footer { bottom: -12px; }
  .user-admin-row__actions .button { padding: 6px 7px; }
}
`;

export const ULC_USER_ADMIN_SCRIPT = String.raw`
const userAdminElements = Object.freeze({
  message: document.querySelector("#user-admin-message"),
  createDialog: document.querySelector("#user-admin-create-dialog"),
  newButton: document.querySelector("#user-admin-new"),
  createClose: document.querySelector("#user-admin-create-close"),
  createCancel: document.querySelector("#user-admin-create-cancel"),
  createError: document.querySelector("#user-admin-create-error"),
  accessMessage: document.querySelector("#user-admin-access-message"),
  resetError: document.querySelector("#user-admin-reset-error"),
  inviteMessage: document.querySelector("#user-admin-invite-message"),
  resetClose: document.querySelector("#user-admin-reset-close"),
  accessCancel: document.querySelector("#user-admin-access-cancel"),
  success: document.querySelector("#user-admin-success"),
  list: document.querySelector("#user-admin-list"),
  count: document.querySelector("#user-admin-count"),
  refresh: document.querySelector("#user-admin-refresh"),
  search: document.querySelector("#user-admin-search"),
  statusFilter: document.querySelector("#user-admin-status-filter"),
  listRoleFilter: document.querySelector("#user-admin-list-role-filter"),
  filterOpen: document.querySelector("#user-admin-filter-open"),
  filterDialog: document.querySelector("#user-admin-filter-dialog"),
  filterClose: document.querySelector("#user-admin-filter-close"),
  filterApply: document.querySelector("#user-admin-filter-apply"),
  filterReset: document.querySelector("#user-admin-filter-reset"),
  activeFilters: document.querySelector("#user-admin-active-filters"),
  form: document.querySelector("#user-admin-form"),
  role: document.querySelector("#user-admin-role"),
  target: document.querySelector("#user-admin-target"),
  targetRow: document.querySelector("#user-admin-target-row"),
  username: document.querySelector("#user-admin-username"),
  name: document.querySelector("#user-admin-name"),
  email: document.querySelector("#user-admin-email"),
  password: document.querySelector("#user-admin-password"),
  create: document.querySelector("#user-admin-create"),
  invitation: document.querySelector("#user-admin-invitation"),
  copy: document.querySelector("#user-admin-copy"),
  share: document.querySelector("#user-admin-share"),
  inviteClose: document.querySelector("#user-admin-invite-close"),
  resetDialog: document.querySelector("#user-admin-reset-dialog"),
  resetForm: document.querySelector("#user-admin-reset-form"),
  resetTarget: document.querySelector("#user-admin-reset-target"),
  resetPassword: document.querySelector("#user-admin-reset-password"),
  resetConfirm: document.querySelector("#user-admin-reset-confirm"),
  resetCancel: document.querySelector("#user-admin-reset-cancel"),
  accessEditor: document.querySelector("#user-admin-access-editor"),
  accessName: document.querySelector("#user-admin-access-name"),
  accessScope: document.querySelector("#user-admin-access-scope"),
  profileRow: document.querySelector("#user-admin-profile-row"),
  profile: document.querySelector("#user-admin-profile"),
  profileStatus: document.querySelector("#user-admin-profile-status"),
  accessPending: document.querySelector("#user-admin-access-pending"),
  accessList: document.querySelector("#user-admin-access-list"),
  accessForm: document.querySelector("#user-admin-access-form"),
  accessSave: document.querySelector("#user-admin-access-save"),
  accessClose: document.querySelector("#user-admin-access-close"),
});

let userAdminReady = false;
let userAdminBusy = false;
let userAdminUsers = [];
let userAdminTargets = null;
let userAdminTargetsRequest = 0;
let userAdminGeneration = 0;
let userAdminInviteText = "";
let userAdminAccessSnapshot = null;
let userAdminResetIdentityId = null;
let userAdminResetUsername = "";

userAdminElements.refresh?.addEventListener("click", () => void loadUserAdmin());
userAdminElements.newButton?.addEventListener("click", openUserAdminCreate);
userAdminElements.createClose?.addEventListener("click", () => closeUserAdminCreate());
userAdminElements.createCancel?.addEventListener("click", () => closeUserAdminCreate());
userAdminElements.createDialog?.addEventListener("cancel", (event) => {
  if (userAdminBusy) event.preventDefault();
});
userAdminElements.resetClose?.addEventListener("click", closeUserAdminPasswordReset);
userAdminElements.resetDialog?.addEventListener("cancel", (event) => {
  if (userAdminBusy) event.preventDefault();
});
userAdminElements.accessCancel?.addEventListener("click", () => closeUserAdminAccess());
userAdminElements.accessEditor?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeUserAdminAccess();
});
userAdminElements.accessEditor?.addEventListener("close", () => {
  userAdminAccessSnapshot = null;
  userAdminElements.accessList?.replaceChildren();
});
userAdminElements.invitation?.addEventListener("close", clearUserAdminInvitation);
document.addEventListener("click", (event) => {
  for (const menu of document.querySelectorAll(".user-admin-actions-menu[open]")) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
userAdminElements.search?.addEventListener("input", renderUserAdminList);
userAdminElements.statusFilter?.addEventListener("change", renderUserAdminList);
userAdminElements.listRoleFilter?.addEventListener("change", renderUserAdminList);
userAdminElements.filterOpen?.addEventListener("click", () => ulcOpenListDialog(userAdminElements.filterDialog));
userAdminElements.filterClose?.addEventListener("click", closeUserAdminListFilter);
userAdminElements.filterApply?.addEventListener("click", closeUserAdminListFilter);
userAdminElements.filterReset?.addEventListener("click", () => {
  if (userAdminElements.statusFilter) userAdminElements.statusFilter.value = "all";
  if (userAdminElements.listRoleFilter) userAdminElements.listRoleFilter.value = "all";
  renderUserAdminList();
});
function closeUserAdminListFilter() { ulcCloseListDialog(userAdminElements.filterDialog); }
userAdminElements.role?.addEventListener("change", renderUserAdminTargets);
userAdminElements.form?.addEventListener("submit", (event) => void createUserAdminAccount(event));
userAdminElements.copy?.addEventListener("click", () => void copyUserAdminInvitation());
userAdminElements.share?.addEventListener("click", () => void shareUserAdminInvitation());
userAdminElements.inviteClose?.addEventListener("click", closeUserAdminInvitation);
userAdminElements.accessClose?.addEventListener("click", () => closeUserAdminAccess());
userAdminElements.accessForm?.addEventListener("submit", (event) => void saveUserAdminAccess(event));
userAdminElements.profile?.addEventListener("change", applyUserAdminPermissionProfile);
userAdminElements.resetForm?.addEventListener("submit", (event) => void saveUserAdminPasswordReset(event));
userAdminElements.resetCancel?.addEventListener("click", closeUserAdminPasswordReset);
userAdminElements.resetDialog?.addEventListener("close", () => {
  userAdminResetIdentityId = null;
  userAdminResetUsername = "";
  if (userAdminElements.resetPassword) userAdminElements.resetPassword.value = "";
});

function clearUserAdminInvitation() {
  userAdminInviteText = "";
  showMessage(userAdminElements.inviteMessage, "");
}

function closeUserAdminInvitation() {
  if (userAdminElements.invitation?.open) userAdminElements.invitation.close();
  clearUserAdminInvitation();
}

function openUserAdminInvitation() {
  if (!userAdminInviteText || userAdminElements.invitation?.open) return;
  showMessage(userAdminElements.inviteMessage, "");
  userAdminElements.invitation?.showModal();
}

function closeUserAdminCreate(force = false) {
  if (!force && userAdminBusy) return;
  if (userAdminElements.createDialog?.open) userAdminElements.createDialog.close();
  if (userAdminElements.password) userAdminElements.password.value = "";
  showMessage(userAdminElements.createError, "");
}

function openUserAdminCreate() {
  if (!userAdminReady || userAdminBusy || userAdminElements.createDialog?.open) return;
  // Trainer/Athlete masterdata may have been added after the Users tab was opened.
  // Never reuse an earlier roster when linking a new identity.
  userAdminTargets = null;
  userAdminElements.form?.reset();
  showMessage(userAdminElements.createError, "");
  renderUserAdminTargets(); // Clear previously rendered options until the fetch succeeds.
  if (userAdminElements.target) userAdminElements.target.disabled = true;
  userAdminElements.createDialog?.showModal();
  void prepareUserAdminView();
}

function resetUserAdminSessionState() {
  userAdminGeneration += 1;
  userAdminTargetsRequest += 1;
  userAdminReady = false;
  userAdminBusy = false;
  userAdminUsers = [];
  userAdminAccessReadFailures.clear();
  userAdminTargets = null;
  closeUserAdminInvitation();
  closeUserAdminCreate(true);
  closeUserAdminAccess(true);
  closeUserAdminPasswordReset();
  userAdminElements.form?.reset();
  if (userAdminElements.search) userAdminElements.search.value = "";
  if (userAdminElements.statusFilter) userAdminElements.statusFilter.value = "all";
  if (userAdminElements.listRoleFilter) userAdminElements.listRoleFilter.value = "all";
  if (userAdminElements.activeFilters) { userAdminElements.activeFilters.replaceChildren(); userAdminElements.activeFilters.hidden = true; }
  closeUserAdminListFilter();
  userAdminElements.list?.replaceChildren();
  if (userAdminElements.count) userAdminElements.count.textContent = "";
  showMessage(userAdminElements.message, "");
  showMessage(userAdminElements.success, "");
}

async function bootstrapUserAdmin() {
  const generation = ++userAdminGeneration;
  userAdminReady = false;
  try {
    const payload = await requestJson("/api/admin/users");
    if (generation !== userAdminGeneration) return;
    if (!Array.isArray(payload?.users)) throw new Error("INVALID_USER_ADMIN_RESPONSE");
    userAdminReady = true;
    userAdminUsers = payload.users;
    userAdminAccessReadFailures.clear();
    renderUserAdminList();
  } catch (error) {
    if (generation !== userAdminGeneration) return;
    userAdminReady = false;
    userAdminUsers = [];
    if (error?.status !== 403) {
      showMessage(userAdminElements.message, "Die Benutzerverwaltung konnte nicht geladen werden.");
    }
  }
  if (generation === userAdminGeneration) refreshAppAvailability();
}

async function loadUserAdmin() {
  if (!userAdminReady || userAdminBusy) return;
  const generation = userAdminGeneration;
  userAdminBusy = true;
  updateUserAdminControls();
  try {
    const payload = await requestJson("/api/admin/users");
    if (generation !== userAdminGeneration) return;
    if (!Array.isArray(payload?.users)) throw new Error("INVALID_USER_ADMIN_RESPONSE");
    userAdminUsers = payload.users;
    renderUserAdminList();
    if (userAdminTargets !== null) renderUserAdminTargets();
    showMessage(userAdminElements.message, "");
  } catch {
    if (generation === userAdminGeneration) {
      showMessage(userAdminElements.message, "Benutzer konnten nicht aktualisiert werden.");
    }
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

// Per-account read failures remain visible next to the affected account until a retry
// or list refresh. They are never treated as permission grants or repair requests.
const userAdminAccessReadFailures = new Map();

function userAdminAccessReadError(error) {
  if (error?.status === 404) return "Keine passende Organisationsmitgliedschaft gefunden. Kontozuordnung prüfen.";
  if (error?.status === 403) return "Rechtezugriff verweigert. Mitgliedschaft, technische Rolle und eigene Administratorrechte prüfen.";
  if (error?.status === 401) return "Sitzung abgelaufen. Bitte erneut anmelden.";
  if (error?.status === 503) return "Rechteverwaltung derzeit nicht verfügbar. Bitte später erneut versuchen.";
  return "Modulrechte konnten nicht geladen werden. Bitte erneut versuchen.";
}

function renderUserAdminList() {
  const container = userAdminElements.list;
  if (!container) return;
  container.replaceChildren();
  const search = (userAdminElements.search?.value || "").trim().toLocaleLowerCase("de-AT");
  const statusFilter = userAdminElements.statusFilter?.value || "all";
  const roleFilter = userAdminElements.listRoleFilter?.value || "all";
  const isIncomplete = (user) => user.sourceRole === "trainer" &&
    String(user.subjectId || "").startsWith("ulc-unassigned-trainer:");
  const isRetired = (user) => user.sourceRole === "trainer" &&
    String(user.subjectId || "").startsWith("ulc-detached-trainer:");
  // The protected production bootstrap root stays accessible for emergency
  // recovery, but is not a club-managed person account. Hide exactly this
  // identity from normal user listings, counts, search and status filters.
  const visibleUsers = userAdminUsers.filter((user) =>
    !(user.sourceRole === "admin" && user.username === "ulc.production.admin"));
  const filtered = visibleUsers.filter((user) => {
    const active = user.active === true && user.blocked !== true &&
      !isIncomplete(user) && !isRetired(user);
    const statusMatches = statusFilter === "all" ||
      (statusFilter === "active" && active) ||
      (statusFilter === "inactive" && !active);
    const text = [user.displayName, user.username].filter(Boolean).join(" ")
      .toLocaleLowerCase("de-AT");
    return statusMatches && (roleFilter === "all" || user.sourceRole === roleFilter) && text.includes(search);
  });
  if (userAdminElements.activeFilters) ulcRenderFilterChips(userAdminElements.activeFilters, [
    [userAdminElements.listRoleFilter, "all", "Rolle"],
    [userAdminElements.statusFilter, "all", "Status"],
  ], userAdminElements.filterOpen);
  if (userAdminElements.count) {
    userAdminElements.count.textContent = "(" + filtered.length +
      (filtered.length === visibleUsers.length ? "" : " von " + visibleUsers.length) + ")";
  }
  const roles = { admin: "Administrator", trainer: "Trainer", athlete: "Athlet", parent: "Eltern", functionary: "Funktionär" };
  for (const user of filtered) {
    const incomplete = isIncomplete(user);
    const retired = isRetired(user);
    const row = document.createElement("article");
    row.className = "user-admin-row";
    const main = document.createElement("div");
    main.className = "user-admin-row__identity";
    const title = document.createElement("strong");
    title.textContent = String(user.displayName || user.username || "");
    const meta = document.createElement("span");
    meta.className = "user-admin-row__meta";
    meta.textContent = String(user.username || "") + " · " + (roles[user.sourceRole] || "Unbekannt");
    const status = document.createElement("span");
    status.className = "user-admin-row__status";
    status.textContent = incomplete ? "Einrichtung unvollständig" :
      retired ? "Ehemaliger Testzugang" :
      user.blocked ? "Gesperrt" : user.active ? "Aktiv" : "Inaktiv";
    if (user.active && !user.blocked && !incomplete && !retired) {
      status.classList.add("user-admin-row__status--active");
    }
    main.append(title, meta, status);
    const accessFailure = userAdminAccessReadFailures.get(user.identityId);
    if (accessFailure) {
      const note = document.createElement("small");
      note.className = "user-admin-row__meta";
      note.setAttribute("role", "alert");
      note.textContent = "Rechte: " + accessFailure;
      main.append(note);
    }
    if (incomplete) {
      const note = document.createElement("small");
      note.className = "user-admin-row__meta";
      note.textContent = "Trainerzuordnung fehlt. Konto nicht als Testzugang verwenden.";
      main.append(note);
    }
    const actions = document.createElement("div");
    actions.className = "user-admin-row__actions";
    const addAction = (parent, text, description, handler) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button--secondary";
      button.textContent = text;
      button.setAttribute("aria-label", description);
      button.addEventListener("click", () => {
        const menu = button.closest(".user-admin-actions-menu");
        if (menu) menu.open = false;
        handler();
      });
      parent.append(button);
    };
    // All identities have a rights overview; only authorized, active roles
    // may modify their bounded module permissions.
    addAction(actions, "Rechte", "Modulrechte für " + user.username,
      () => void openUserAdminAccess(user.identityId));
    const supportsAccountActions = (user.sourceRole === "trainer" || user.sourceRole === "athlete" ||
      user.sourceRole === "functionary") &&
      !incomplete && !retired;
    const canLink = user.active && !user.blocked && !incomplete && !retired;
    if (canLink || supportsAccountActions) {
      const menu = document.createElement("details");
      menu.className = "user-admin-actions-menu";
      const summary = document.createElement("summary");
      summary.textContent = "⋯";
      summary.setAttribute("aria-label", "Weitere Aktionen für " + user.username);
      summary.setAttribute("title", "Weitere Aktionen");
      const panel = document.createElement("div");
      panel.className = "user-admin-actions-menu__content";
      if (canLink) {
        addAction(panel, "Link teilen", "Anmeldelink für " + user.username + " teilen",
          () => void shareExistingUserAdminLogin(user.username));
      }
      if (supportsAccountActions) {
        if (user.active && !user.blocked) {
          addAction(panel, "Passwort zurücksetzen", "Passwort für " + user.username + " zurücksetzen",
            () => openUserAdminPasswordReset(user));
        }
        const action = user.blocked ? "unblock" : !user.active ? "reactivate" : "block";
        const label = action === "block" ? "Sperren" :
          action === "unblock" ? "Entsperren" : "Reaktivieren";
        addAction(panel, label, label + ": " + user.username,
          () => void changeUserAdminStatus(user, action));
      }
      menu.append(summary, panel);
      menu.addEventListener("toggle", () => {
        if (!menu.open) return;
        for (const other of container.querySelectorAll(".user-admin-actions-menu[open]")) {
          if (other !== menu) other.open = false;
        }
      });
      actions.append(menu);
    }
    row.append(main, actions);
    container.append(row);
  }
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = visibleUsers.length === 0
      ? "Noch keine Benutzer vorhanden."
      : "Keine Benutzer entsprechen der Suche.";
    container.append(empty);
  }
}

function closeUserAdminPasswordReset() {
  if (userAdminElements.resetDialog?.open) userAdminElements.resetDialog.close();
  userAdminResetIdentityId = null;
  userAdminResetUsername = "";
  if (userAdminElements.resetPassword) userAdminElements.resetPassword.value = "";
}

function openUserAdminPasswordReset(user) {
  if (!userAdminReady || userAdminBusy || userAdminElements.resetDialog?.open) return;
  if (!user?.active || user?.blocked || !["trainer", "athlete", "functionary"].includes(user.sourceRole)) return;
  userAdminResetIdentityId = user.identityId;
  userAdminResetUsername = user.username;
  if (userAdminElements.resetTarget) userAdminElements.resetTarget.textContent =
    String(user.displayName || user.username) + " (" + user.username + ")";
  if (userAdminElements.resetPassword) userAdminElements.resetPassword.value = "";
  showMessage(userAdminElements.resetError, "");
  userAdminElements.resetDialog?.showModal();
  userAdminElements.resetPassword?.focus();
}

async function saveUserAdminPasswordReset(event) {
  event.preventDefault();
  if (!userAdminReady || userAdminBusy || !userAdminResetIdentityId ||
    !userAdminElements.resetForm?.reportValidity()) return;
  const generation = userAdminGeneration;
  const identityId = userAdminResetIdentityId;
  const username = userAdminResetUsername;
  const password = userAdminElements.resetPassword?.value || "";
  if (!window.confirm("Passwort für " + username +
    " zurücksetzen und alle bisherigen Sitzungen beenden?")) return;
  userAdminBusy = true;
  updateUserAdminControls();
  showMessage(userAdminElements.message, "");
  clearUserAdminInvitation();
  try {
    await requestJson("/api/admin/users/" + encodeURIComponent(identityId) + "/password-reset", {
      method: "POST",
      body: JSON.stringify({ temporaryPassword: password }),
    });
    if (generation !== userAdminGeneration) return;
    userAdminInviteText =
      "ULC Linz neuer Testzugang\n" +
      "App: " + window.location.origin + "\n" +
      "Benutzername: " + username + "\n" +
      "Temporäres Passwort: " + password + "\n" +
      "Beim nächsten Login das Passwort ändern.";
    closeUserAdminPasswordReset();
    openUserAdminInvitation();
    showMessage(userAdminElements.success,
      "Passwort zurückgesetzt. Alle bisherigen Sitzungen beendet. Zugang jetzt sicher teilen.");
  } catch (error) {
    if (generation === userAdminGeneration) {
      showMessage(userAdminElements.resetError, error?.status === 403
        ? "Dieses Konto darf nicht zurückgesetzt werden."
        : error?.status === 409 ? "Der Kontostand hat sich verändert. Bitte Liste aktualisieren."
          : "Passwort konnte nicht zurückgesetzt werden.");
    }
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

async function changeUserAdminStatus(user, action) {
  if (!userAdminReady || userAdminBusy || !user?.identityId) return;
  const verbs = { block: "sperren", unblock: "entsperren", reactivate: "reaktivieren" };
  if (!verbs[action] || !window.confirm(user.username + " wirklich " + verbs[action] + "?")) return;
  const generation = userAdminGeneration;
  userAdminBusy = true;
  updateUserAdminControls();
  showMessage(userAdminElements.message, "");
  try {
    await requestJson("/api/admin/users/" + encodeURIComponent(user.identityId) + "/status", {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    if (generation !== userAdminGeneration) return;
    const payload = await requestJson("/api/admin/users");
    if (generation !== userAdminGeneration) return;
    if (!Array.isArray(payload?.users)) throw new Error("INVALID_USERS");
    userAdminUsers = payload.users;
    renderUserAdminList();
    showMessage(userAdminElements.success,
      user.username + " wurde " +
      (action === "block" ? "gesperrt" : action === "unblock" ? "entsperrt" : "reaktiviert") +
      ". Alte Sitzungen wurden beendet.");
  } catch (error) {
    if (generation === userAdminGeneration) {
      showMessage(userAdminElements.message, error?.status === 403
        ? "Dieses Konto oder die verknüpfte Person ist nicht für die Aktion freigegeben."
        : error?.status === 409 ? "Kontostand geändert – bitte Liste aktualisieren."
          : "Kontostatus konnte nicht geändert werden.");
    }
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

function userAdminAccessChoices() {
  return new Map(
    [...(userAdminElements.accessList?.querySelectorAll("[data-user-access-module]") || [])]
      .map(select => [select.dataset.userAccessModule, select.value]),
  );
}

function userAdminAccessChangeCount() {
  const snapshot = userAdminAccessSnapshot;
  if (!snapshot) return 0;
  if(snapshot.unified)return JSON.stringify(unifiedAccessPayload(snapshot))===JSON.stringify(snapshot.unifiedBaseline)?0:1;
  const choices = userAdminAccessChoices();
  return snapshot.modules.filter(module => choices.has(module.key) &&
    choices.get(module.key) !== module.level).length;
}

function userAdminAccessHasChanges() {
  return userAdminAccessChangeCount() > 0;
}

function matchingUserAdminProfile(snapshot, choices) {
  const editable = snapshot.modules.filter(module => module.editable);
  if(snapshot.unified){
    // Templates specify levels, not data scope. A scoped configuration is individual.
    const payload=unifiedAccessPayload(snapshot);
    if(payload.videoLab.connection||payload.modules.some(m=>m.scope)||payload.videoLab.statistics.scope)return null;
    editable.push({key:"videolab_statistics",editable:true});
  }
  if (!snapshot.editable || !editable.length) return null;
  const matches = (snapshot.profiles || []).filter(profile => {
    if (profile.sourceRole !== snapshot.sourceRole) return false;
    const levels = new Map(profile.modules.map(module => [module.key, module.level]));
    return editable.every(module => levels.has(module.key) &&
      choices.get(module.key) === levels.get(module.key));
  });
  return matches.length === 1 ? matches[0] : null;
}

function updateUserAdminAccessDraft() {
  const snapshot = userAdminAccessSnapshot;
  const choices = userAdminAccessChoices();
  const count = userAdminAccessChangeCount();
  const profile = snapshot ? matchingUserAdminProfile(snapshot, choices) : null;
  if (userAdminElements.profileStatus) {
    userAdminElements.profileStatus.textContent = !snapshot?.editable ? "" :
      (count ? "Entwurf: " : "Aktuell: ") + (profile ? profile.name : "Individuelle Berechtigungen");
  }
  if (userAdminElements.accessPending) {
    userAdminElements.accessPending.textContent = !snapshot?.editable ? "" :
      count ? count + (count === 1 ? " Änderung" : " Änderungen") + " · noch nicht gespeichert" :
        "Keine ungespeicherten Änderungen";
  }
  if (userAdminElements.accessSave) userAdminElements.accessSave.disabled =
    userAdminBusy || !snapshot?.editable || count === 0;
  if (userAdminElements.profile) {
    userAdminElements.profile.disabled = userAdminBusy || !snapshot?.editable;
    userAdminElements.profile.value = profile?.id || "";
  }
  for(const field of userAdminElements.accessList?.querySelectorAll("[data-unified-scope-field] select, [data-unified-scope-field] input")||[])field.disabled=userAdminBusy||!snapshot?.editable;
  for (const select of userAdminElements.accessList?.querySelectorAll("[data-user-access-module]") || []) {
    const module = snapshot?.modules.find(item => item.key === select.dataset.userAccessModule) ||
      (snapshot?.unified&&select.dataset.userAccessModule==="videolab_statistics"?{level:snapshot.videoLab.statistics.level,editable:true}:null);
    if (!module) continue;
    const row = select.parentElement;
    if (!row) continue;
    row.dataset.changed = String(select.value !== module.level);
    for (const button of row.querySelectorAll("[data-user-access-choice]")) {
      const active = button.dataset.userAccessChoice === select.value;
      button.setAttribute("aria-pressed", String(active));
      button.className = "button button--" + (active ? "primary" : "secondary");
      button.disabled = userAdminBusy || !snapshot.editable || !module.editable;
    }
  }
}

function closeUserAdminAccess(force = false) {
  if (!force && userAdminBusy) return;
  if (!force && (userAdminAccessHasChanges() || userAdminAccessSnapshot?.videoLabDraftDirty || userAdminAccessSnapshot?.delegationDraftDirty) &&
    !window.confirm("Ungespeicherte Modulrechte verwerfen?")) return;
  if (userAdminElements.accessEditor?.open) userAdminElements.accessEditor.close();
  userAdminAccessSnapshot = null;
  userAdminElements.accessList?.replaceChildren();
  showMessage(userAdminElements.accessMessage, "");
  updateUserAdminAccessDraft();
}

async function openUserAdminAccess(identityId) {
  if (!userAdminReady || userAdminBusy || typeof identityId !== "string" ||
    userAdminElements.accessEditor?.open) return;
  const generation = userAdminGeneration;
  userAdminBusy = true;
  updateUserAdminControls();
  closeUserAdminAccess(true);
  showMessage(userAdminElements.message, "");
  try {
    const payload = await requestJson("/api/admin/users/" +
      encodeURIComponent(identityId) + "/access");
    if (generation !== userAdminGeneration) return;
    if (!Array.isArray(payload?.permissions?.modules)) throw new Error("INVALID_ACCESS");
    userAdminAccessSnapshot = payload.permissions;
    if (!payload.permissions.unified && payload.permissions.sourceRole === "athlete" && payload.permissions.editable) {
      try {
        const video = await requestJson("/api/admin/users/" + encodeURIComponent(identityId) + "/videolab-access");
        if (generation !== userAdminGeneration) return;
        userAdminAccessSnapshot.videoLab = video;
      } catch (error) {
        if (generation !== userAdminGeneration) return;
        userAdminAccessSnapshot.videoLabUnavailable = true;
      }
      try {
        const configuration = await requestJson("/api/admin/users/" + encodeURIComponent(identityId) + "/module-delegation");
        if (generation !== userAdminGeneration) return;
        if (["configuration-only","module-configuration"].includes(configuration?.status) && Array.isArray(configuration.modules) && Array.isArray(configuration.groups))
          userAdminAccessSnapshot.delegation = configuration;
      } catch {
        if (generation !== userAdminGeneration) return;
        // V27 or unavailable schema: leave the current effective rights UI unchanged.
      }
    }
    userAdminAccessReadFailures.delete(identityId);
    renderUserAdminList();
    renderUserAdminAccess();
    showMessage(userAdminElements.accessMessage, "");
    userAdminElements.accessEditor?.showModal();
  } catch (error) {
    if (generation === userAdminGeneration) {
      const reason = userAdminAccessReadError(error);
      userAdminAccessReadFailures.set(identityId, reason);
      renderUserAdminList();
      showMessage(userAdminElements.message, "Modulrechte für den ausgewählten Benutzer: " + reason);
    }
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

function renderUserAdminAccess() {
  const snapshot = userAdminAccessSnapshot;
  if (!snapshot || !userAdminElements.accessList) return;
  const labels = { admin: "Administrator", trainer: "Trainer", athlete: "Athlet", parent: "Eltern", functionary: "Funktionär" };
  if (userAdminElements.accessName) {
    userAdminElements.accessName.textContent =
      String(snapshot.username || "") + " · " + (labels[snapshot.sourceRole] || "Rolle unbekannt");
  }
  if (userAdminElements.accessScope) {
    userAdminElements.accessScope.textContent = !snapshot.editable
      ? "Nur Ansicht: Inaktive oder gesperrte Konten können nicht geändert werden."
      : snapshot.sourceRole === "admin"
        ? "Technische Administratorrechte bleiben geschützt. App-Modulrechte können angepasst und im Zweifel über dieses Menü wiederhergestellt werden."
        : snapshot.sourceRole === "athlete" || snapshot.sourceRole === "parent"
          ? "Persönlicher Datenzugriff bleibt eingeschränkt. Nicht verfügbare Module sind gesperrt."
          : "Individuelle Anpassungen gelten nur für diese Person. Technische Rolle und Systemrechte bleiben unverändert.";
  }
  if(snapshot.unified && userAdminElements.accessScope) userAdminElements.accessScope.textContent = "Modulrechte und Datenbereiche für diese Person.";
  if (userAdminElements.accessSave) userAdminElements.accessSave.hidden = !snapshot.editable;
  if (userAdminElements.profileRow) {
    userAdminElements.profileRow.hidden = !snapshot.editable || !snapshot.profiles?.length;
  }
  const profileSelect = userAdminElements.profile;
  if (profileSelect) {
    profileSelect.replaceChildren();
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "Individuelle Berechtigungen";
    profileSelect.append(empty);
    for (const profile of snapshot.profiles || []) {
      const option = document.createElement("option");
      option.value = String(profile.id);
      option.textContent = String(profile.name) + " – " + String(profile.description);
      profileSelect.append(option);
    }
    const match = matchingUserAdminProfile(snapshot, new Map(snapshot.modules.map(module => [module.key, module.level])));
    profileSelect.value = match?.id || "";
  }
  userAdminElements.accessList.replaceChildren();
  // Presentation only: keep every server-provided module and its individual rights.
  const groups = [
    { label: "Anwesenheit", keys: ["kindertraining", "u12", "u14", "irrgeher"] },
    { label: "Training", keys: ["exercise_catalog", "training_blocks", "training_planning", "training_documentation", "countdown"] },
    { label: "Organisation", keys: ["athletes"] },
    { label: "VideoLab", keys: ["videolab_statistics"] },
  ];
  const groupFor = key => groups.find(group => group.keys.includes(key))?.label || "Weitere Module";
  const displayModules = snapshot.unified ? [...snapshot.modules,
    {key:"videolab_statistics",label:"Zeitmessungsstatistik",level:snapshot.videoLab.statistics.level,scope:snapshot.videoLab.statistics.scope,
      scopeOptions:snapshot.sourceRole==="athlete"?["own","groups","organization"]:["groups","organization"],editable:true}] : snapshot.modules;
  const orderedModules = [...displayModules].sort((a, b) => {
    const rank = key => { const index = groups.findIndex(group => group.keys.includes(key)); return index < 0 ? groups.length : index; };
    return rank(a.key) - rank(b.key);
  });
  let previousSection = null;
  for (const module of orderedModules) {
    const section = groupFor(module.key);
    if (section !== previousSection) {
      const heading = document.createElement("h3");
      heading.className = "user-admin-access-group-heading";
      heading.textContent = section;
      if (section === "VideoLab" && snapshot.sourceRole === "athlete" && snapshot.videoLab?.config &&
          orderedModules.filter(item => groupFor(item.key) === section).every(item => item.key === "videolab_statistics")) heading.hidden = true;
      userAdminElements.accessList.append(heading);
      if(snapshot.unified&&section==="VideoLab"){
        const connectionRow=document.createElement("div");connectionRow.className="user-admin-access-row";
        const label=document.createElement("span");label.textContent="VideoLab verbinden";connectionRow.append(label);
        const field=unifiedScopeField(snapshot,"videolab",snapshot.sourceRole==="athlete"?["own","groups","organization"]:["groups","organization"],snapshot.videoLab.connection,true);
        connectionRow.append(field);userAdminElements.accessList.append(connectionRow);
      }
      previousSection = section;
    }
    const row = document.createElement("div");
    row.className = "user-admin-access-row";
    if(!snapshot.unified&&snapshot.sourceRole==="athlete"&&snapshot.videoLab?.config&&module.key==="videolab_statistics")row.hidden=true;
    const name = document.createElement("span");
    name.textContent = String(module.label || module.key);
    const select = document.createElement("select");
    select.dataset.userAccessModule = String(module.key);
    for (const [value, label] of [
      ["none", "Kein Zugriff"],
      ["view", "Lesen"],
      ["edit", "Bearbeiten"],
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    select.value = module.level;
    select.disabled = module.editable !== true || snapshot.editable !== true;
    if (select.disabled) select.title = "Durch Rolle oder Kontostatus geschützt";
    select.hidden = true;
    row.append(name, select);
    if (select.disabled) {
      const locked = document.createElement("span");
      locked.className = "user-admin-access-locked";
      const unavailable = snapshot.sourceRole === "parent" && module.key === "training_documentation";
      const levelLabel = { none: "Kein Zugriff", view: "Lesen", edit: "Bearbeiten" };
      locked.textContent = unavailable ? "Nicht verfügbar" : (levelLabel[module.level] || "Unbekannt") + " · geschützt";
      locked.title = unavailable ? "Eltern-Doku serverseitig nicht verfügbar" : "Durch Rolle oder Kontostatus geschützt";
      row.append(locked);
    } else {
      const choices = document.createElement("div");
      choices.className = "user-admin-access-choices";
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", name.textContent);
      for (const [value, label] of [
        ["none", "Kein Zugriff"],
        ["view", "Lesen"],
        ["edit", "Bearbeiten"],
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.userAccessChoice = value;

        button.title = label;
        button.setAttribute("aria-label", name.textContent + ": " + label);
        button.addEventListener("click", () => {
          if (userAdminBusy || select.disabled || userAdminAccessSnapshot !== snapshot) return;
          select.value = value;
          if(snapshot.unified)syncUnifiedScopeVisibility();
          updateUserAdminAccessDraft();
        });
        choices.append(button);
      }
      row.append(choices);
    }
    if(snapshot.unified&&module.scopeOptions?.length) {
      row.append(unifiedScopeField(snapshot,module.key,module.scopeOptions,module.scope,false));
    }
    userAdminElements.accessList.append(row);
  }
  if(snapshot.unified){
    syncUnifiedScopeVisibility();
    snapshot.unifiedBaseline=unifiedAccessPayload(snapshot);
  }
  if (!snapshot.unified && snapshot.sourceRole === "athlete" && snapshot.editable) {
    renderAthleteDelegationEditor(snapshot);
    renderAthleteVideoLabEditor(snapshot);
  }
  if (snapshot.editable && ["athlete","trainer"].includes(snapshot.sourceRole)) renderUserRoleChange(snapshot);
  updateUserAdminAccessDraft();
}

function unifiedScopeField(snapshot,key,options,initial,connection) {
  const panel=document.createElement("div");panel.className="user-admin-access-scope-field";
  panel.dataset.unifiedScopeField=key;
  const label=document.createElement("label");label.textContent=connection?"Datenfreigabe":"Datenbereich";
  const select=document.createElement("select");select.dataset.unifiedScope=key;
  const choices=[["",connection?"Kein Zugriff":"Bitte auswählen"],...options.map(k=>[k,k==="own"?"Eigene Daten":k==="groups"?(key==="training_planning"||key==="training_documentation"?"Trainingsgruppe Irrgeher":"Ausgewählte Gruppen"):"Gesamter Verein"])];
  for(const [value,title] of choices){const option=document.createElement("option");option.value=value;option.textContent=title;select.append(option);}
  select.value=initial?.kind||"";label.append(select);panel.append(label);
  if(key!=="training_planning"&&key!=="training_documentation"){
    const fieldset=document.createElement("fieldset");fieldset.dataset.unifiedGroupList=key;
    for(const group of snapshot.groups){
      const entry=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.value=group.id;
      check.checked=(initial?.groupIds||[]).includes(group.id);entry.append(check,document.createTextNode(String(group.name)));fieldset.append(entry);
    }
    panel.append(fieldset);
  }
  panel.addEventListener("change",()=>{syncUnifiedScopeVisibility();updateUserAdminAccessDraft();});
  return panel;
}
function syncUnifiedScopeVisibility(){
  const levels=userAdminAccessChoices();
  for(const panel of userAdminElements.accessList?.querySelectorAll("[data-unified-scope-field]")||[]){
    const key=panel.dataset.unifiedScopeField,select=panel.querySelector("select");
    panel.hidden=key!=="videolab"&&levels.get(key)==="none";
    const fieldset=panel.querySelector("fieldset");if(fieldset)fieldset.hidden=panel.hidden||select.value!=="groups";
  }
}
function unifiedAccessPayload(snapshot){
  const levels=userAdminAccessChoices();
  const readScope=(key)=>{
    const panel=[...(userAdminElements.accessList?.querySelectorAll("[data-unified-scope-field]")||[])].find(el=>el.dataset.unifiedScopeField===key);
    const kind=panel?.querySelector("select")?.value;
    if(!kind)return null;
    if(kind==="groups")return {kind,groupIds:key==="training_planning"||key==="training_documentation"?["ulc-linz-irg"]:
      [...(panel.querySelectorAll("input:checked")||[])].map(el=>el.value).sort()};
    return {kind};
  };
  return {roleRevision:snapshot.roleRevision,modules:snapshot.modules.map(m=>{
    const level=levels.get(m.key)||m.level;return {moduleKey:m.key,revision:m.revision,level,scope:level==="none"?null:readScope(m.key)};
  }),videoLab:{revision:snapshot.videoLab.revision,connection:readScope("videolab"),statistics:{level:levels.get("videolab_statistics")||"none",
    scope:levels.get("videolab_statistics")==="none"?null:readScope("videolab_statistics")}}};
}

function renderUserRoleChange(snapshot) {
  const panel = document.createElement("div"); panel.className = "card user-admin-role-change-panel";
  const heading = document.createElement("h3"); heading.textContent = "Rolle ändern"; panel.append(heading);
  const open = document.createElement("button"); open.type = "button"; open.className = "button button--secondary";
  open.textContent = snapshot.sourceRole === "athlete" ? "Zum Trainer wechseln" : "Zum Athleten wechseln";
  panel.append(open); userAdminElements.accessList.append(panel);
  const path = "/api/admin/users/" + encodeURIComponent(snapshot.userId) + "/role-change";
  const clean = () => !userAdminAccessHasChanges() && !snapshot.videoLabDraftDirty && !snapshot.delegationDraftDirty;
  open.addEventListener("click", async () => {
    if (userAdminBusy || userAdminAccessSnapshot !== snapshot) return;
    if (!clean()) { showMessage(userAdminElements.accessMessage, "Bitte zuerst die offenen Rechteänderungen speichern oder verwerfen."); return; }
    const generation = userAdminGeneration; userAdminBusy = true; open.disabled = true; updateUserAdminControls();
    try {
      const current = await requestJson(path);
      if (generation !== userAdminGeneration || userAdminAccessSnapshot !== snapshot) return;
      if (current.previousRole !== snapshot.sourceRole || !Array.isArray(current.candidates)) throw new Error("STALE");
      const label = document.createElement("label"); label.textContent = current.nextRole === "trainer" ? "Trainer-Stammdatensatz" : "Athleten-Stammdatensatz";
      const choice = document.createElement("select"), blank = document.createElement("option"); blank.value = ""; blank.textContent = "Bitte auswählen"; choice.append(blank);
      for (const candidate of current.candidates) {
        const option = document.createElement("option"); option.value = candidate.id;
        option.textContent = String(candidate.last_name) + ", " + String(candidate.first_name) + " (" + String(candidate.id) + ")"; choice.append(option);
      }
      label.append(choice); panel.append(label);
      const note = document.createElement("p"); note.textContent = "Konto, Passwort und Historie bleiben bestehen. Die Modulrechte werden zurückgesetzt. Bitte danach die Rechte der neuen Rolle vergeben. Der Benutzer muss sich neu anmelden."; panel.append(note);
      const save = document.createElement("button"); save.type = "button"; save.className = "button button--primary"; save.textContent = "Rollenwechsel bestätigen"; save.disabled = true;
      choice.addEventListener("change", () => { save.disabled = !choice.value; });
      panel.append(save); open.hidden = true;
      if (!current.candidates.length) showMessage(userAdminElements.accessMessage, "Kein freier, aktiver passender Stammdatensatz vorhanden.");
      save.addEventListener("click", async () => {
        if (userAdminBusy || userAdminAccessSnapshot !== snapshot || !choice.value || !clean()) return;
        if (!window.confirm("Rolle wirklich ändern? Alle bisherigen Modulrechte werden zurückgesetzt.")) return;
        userAdminBusy = true; save.disabled = true; updateUserAdminControls();
        try {
          const {candidates, ...expected} = current;
          await requestJson(path, {method:"POST",body:JSON.stringify({...expected,nextSubject:choice.value})});
          if (generation !== userAdminGeneration) return;
          closeUserAdminAccess(true);
          userAdminBusy = false;
          await loadUserAdmin();
          if (generation === userAdminGeneration) showMessage(userAdminElements.success, "Rolle geändert. Bitte Modulrechte der neuen Rolle vergeben.");
        } catch (error) {
          if (generation === userAdminGeneration) showMessage(userAdminElements.accessMessage, "Rollenwechsel fehlgeschlagen. Bitte Benutzer erneut öffnen und aktuelle Daten prüfen.");
        } finally { if (generation === userAdminGeneration) { userAdminBusy = false; save.disabled = false; updateUserAdminControls(); } }
      });
    } catch (error) {
      if (generation === userAdminGeneration) showMessage(userAdminElements.accessMessage, "Rollenwechsel derzeit nicht verfügbar.");
    } finally { if (generation === userAdminGeneration) { userAdminBusy = false; open.disabled = false; updateUserAdminControls(); } }
  });
}

function renderAthleteDelegationEditor(snapshot) {
  const data = snapshot.delegation;
  if (!data || !["configuration-only","module-configuration"].includes(data.status) || !data.modules.length) return;
  const panel = document.createElement("section"); panel.className = "card";
  const heading = document.createElement("h3"); heading.textContent = data.status==="module-configuration"?"Individuelle Athletenrechte":"Erweiterte Athletenrechte · Entwurf"; panel.append(heading);
  const note = document.createElement("p");
  note.textContent = data.status==="module-configuration"?"Modul und Datenbereich gemeinsam festlegen. Nicht zugelassene Module bleiben Entwürfe.":"Diese Einstellungen sind noch nicht aktiv. Die bisherigen Modulrechte bleiben unverändert.";
  panel.append(note);
  function selectField(parent,labelText,options) {
    const label = document.createElement("label"), select = document.createElement("select");
    label.textContent = labelText;
    for (const [key,text] of options) {
      const option = document.createElement("option"); option.value=key; option.textContent=text; select.append(option);
    }
    label.append(select); parent.append(label); return select;
  }
  const modules = data.modules;
  // Scope choices come from the server policy, not a second browser module list.
  if (!modules.every(m=>Array.isArray(m.scopeOptions)&&m.scopeOptions.length&&m.scopeOptions.every(k=>["own","groups","organization","shared","personal"].includes(k)))) return;
  const moduleSelect = selectField(panel,"Modul",modules.map(m=>[m.moduleKey,m.label || m.moduleKey]));
  const fields = document.createElement("fieldset"); panel.append(fields);
  let current = modules[0];
  function renderFields() {
    fields.replaceChildren();
    const state=document.createElement("p");state.textContent=current.active?"Gespeicherte Rechte: "+({none:"Kein Zugriff",view:"Lesen",edit:"Bearbeiten"}[current.effectiveLevel]||"Kein Zugriff"):current.activationAvailable?"Noch keine individuelle Freigabe.":"Nur Entwurf möglich.";fields.append(state);
    const level = selectField(fields,"Zugriff",[["none","Kein Zugriff"],["view","Lesen"],["edit","Bearbeiten"]]);
    level.value=current.level;
    const scopeLabels={own:"Eigene Daten",groups:"Ausgewählte Gruppen",organization:"Gesamter Verein",shared:"Gemeinsamer Katalog",personal:"Persönlich"};
    const fixedScope=current.scopeOptions.length===1;
    const scope=selectField(fields,"Datenbereich",current.scopeOptions.map(key=>[key,scopeLabels[key]]));
    scope.value=current.scope?.kind || current.scopeOptions[0];
    const groups = document.createElement("fieldset");
    const legend = document.createElement("legend"); legend.textContent="Trainingsgruppen"; groups.append(legend);
    const checks=[];
    for(const group of data.groups){
      const label=document.createElement("label"), checkbox=document.createElement("input");
      checkbox.type="checkbox";checkbox.value=group.id;checkbox.checked=(current.scope?.groupIds||[]).includes(group.id);
      label.append(checkbox,document.createTextNode(String(group.name)));groups.append(label);checks.push(checkbox);
    }
    fields.append(groups);
    function visibility(){scope.disabled=level.value==="none"||fixedScope;groups.hidden=level.value==="none"||scope.value!=="groups";}
    visibility(); level.addEventListener("change",visibility); scope.addEventListener("change",visibility);
    const save=document.createElement("button");save.type="button";save.className="button button--primary";save.textContent=current.activationAvailable?"Rechte speichern":"Entwurf speichern";
    save.addEventListener("click",async()=>{
      if(userAdminBusy||userAdminAccessSnapshot!==snapshot)return;
      if(userAdminAccessHasChanges()||snapshot.videoLabDraftDirty){showMessage(userAdminElements.accessMessage,"Bitte andere Rechteänderungen zuerst speichern oder verwerfen.");return;}
      if(current.activationAvailable&&level.value==="edit"&&scope.value==="own"&&["u12","u14","kindertraining","irrgeher"].includes(current.moduleKey)){showMessage(userAdminElements.accessMessage,"Für die Bearbeitung einer Anwesenheitsliste ist eine Gruppenfreigabe erforderlich.");return;}
      const selectedScope=level.value==="none"?null:scope.value==="groups"?{kind:"groups",groupIds:checks.filter(c=>c.checked).map(c=>c.value)}:{kind:scope.value};
      if(selectedScope?.kind==="groups"&&!selectedScope.groupIds.length){showMessage(userAdminElements.accessMessage,"Bitte mindestens eine Gruppe auswählen.");return;}
      const generation=userAdminGeneration;userAdminBusy=true;fields.disabled=true;moduleSelect.disabled=true;updateUserAdminControls();
      try{
        const result=await requestJson("/api/admin/users/"+encodeURIComponent(snapshot.userId)+"/module-delegation",{method:"POST",body:JSON.stringify({moduleKey:current.moduleKey,revision:current.revision,roleRevision:current.roleRevision,level:level.value,scope:selectedScope})});
        if(generation!==userAdminGeneration)return;
        const saved=result?.modules?.find(m=>m.moduleKey===current.moduleKey);
        closeUserAdminAccess(true);showMessage(userAdminElements.success,saved?.active?"Rechte und Datenbereich gespeichert.":"Entwurf gespeichert. Die bisherigen Rechte bleiben unverändert.");
      }catch(error){if(generation===userAdminGeneration)showMessage(userAdminElements.accessMessage,error?.status===409?"Rechte wurden inzwischen geändert. Bitte erneut öffnen.":"Rechte konnten nicht gespeichert werden.");}
      finally{if(generation===userAdminGeneration){userAdminBusy=false;fields.disabled=false;moduleSelect.disabled=false;updateUserAdminControls();}}
    });
    fields.append(save);
  }
  fields.addEventListener("change",()=>{snapshot.delegationDraftDirty=true;});
  moduleSelect.addEventListener("change",()=>{
    if(userAdminBusy||userAdminAccessSnapshot!==snapshot){moduleSelect.value=current.moduleKey;return;}
    if(snapshot.delegationDraftDirty&&!window.confirm("Ungespeicherten Entwurf verwerfen?")){moduleSelect.value=current.moduleKey;return;}
    const next=modules.find(m=>m.moduleKey===moduleSelect.value);if(!next){moduleSelect.value=current.moduleKey;return;}
    snapshot.delegationDraftDirty=false;current=next;renderFields();
  });
  renderFields(); userAdminElements.accessList.append(panel);
}

function renderAthleteVideoLabEditor(snapshot) {
  const heading = document.createElement("h3");
  heading.className = "user-admin-access-group-heading";
  heading.textContent = "VideoLab · individuelle Datenfreigabe";
  userAdminElements.accessList.append(heading);
  const data = snapshot.videoLab;
  if (!data?.config || !Array.isArray(data.groups)) {
    const notice = document.createElement("p");
    notice.textContent = "VideoLab-Berechtigungen sind derzeit nicht verfügbar.";
    userAdminElements.accessList.append(notice);
    return;
  }
  const panel = document.createElement("div");
  panel.className = "card";
  function selectField(labelText, options, value) {
    const label = document.createElement("label"), select = document.createElement("select");
    label.textContent = labelText;
    for (const [key, text] of options) {
      const option = document.createElement("option"); option.value = key; option.textContent = text; select.append(option);
    }
    select.value = value; label.append(select); panel.append(label); return select;
  }
  function scopeField(label, initial, none) {
    const options = [["own","Eigene Daten"],["groups","Ausgewählte Gruppen"],["organization","Gesamter Verein"]];
    if (none) options.unshift(["none","Kein Zugriff"]);
    const select = selectField(label, options, initial?.kind || (none ? "none" : "own"));
    const groups = document.createElement("fieldset");
    const legend = document.createElement("legend"); legend.textContent = "Trainingsgruppen"; groups.append(legend);
    const checks = [];
    for (const group of data.groups) {
      const entry = document.createElement("label"), input = document.createElement("input");
      input.type = "checkbox"; input.value = group.id; input.checked = (initial?.groupIds || []).includes(group.id);
      entry.append(input, document.createTextNode(String(group.name))); groups.append(entry); checks.push(input);
    }
    function visibility() { groups.hidden = select.value !== "groups"; }
    select.addEventListener("change", visibility); visibility(); panel.append(groups);
    return { select, groups, read() {
      if (select.value === "none") return null;
      if (select.value === "groups") return {kind:"groups",groupIds:checks.filter(c=>c.checked).map(c=>c.value)};
      return {kind:select.value};
    }};
  }
  const connection = scopeField("VideoLab verbinden", data.config.connection, true);
  const level = selectField("Zeitmessungsstatistik",[["none","Kein Zugriff"],["view","Lesen"],["edit","Bearbeiten / veröffentlichen"]],data.config.statistics.level);
  const stats = scopeField("Datenbereich Statistik",data.config.statistics.scope,false);
  function statsVisibility(){stats.select.disabled=level.value==="none";stats.groups.hidden=level.value==="none"||stats.select.value!=="groups";}
  level.addEventListener("change",statsVisibility);stats.select.addEventListener("change",statsVisibility);statsVisibility();
  const note = document.createElement("p"); note.textContent="Nur ausdrücklich freigegebene Athleten sind sichtbar. Änderungen beenden bestehende VideoLab-Verbindungen."; panel.append(note);
  const save = document.createElement("button");save.type="button";save.className="button button--primary";save.textContent="VideoLab-Rechte speichern";
  save.addEventListener("click",async()=>{
    if(userAdminBusy||userAdminAccessSnapshot!==snapshot)return;
    if(userAdminAccessHasChanges() || snapshot.delegationDraftDirty){showMessage(userAdminElements.accessMessage,"Bitte andere Modulrechte zuerst speichern oder verwerfen.");return;}
    const a=connection.read(), b=level.value==="none"?null:stats.read();
    if([a,b].some(s=>s?.kind==="groups"&&!s.groupIds.length)){showMessage(userAdminElements.accessMessage,"Bitte mindestens eine Gruppe auswählen.");return;}
    const generation=userAdminGeneration;userAdminBusy=true;save.disabled=true;updateUserAdminControls();
    try{
      await requestJson("/api/admin/users/"+encodeURIComponent(snapshot.userId)+"/videolab-access",{method:"POST",body:JSON.stringify({revision:data.config.revision,connection:a,statistics:{level:level.value,scope:b}})});
      if(generation!==userAdminGeneration)return;
      closeUserAdminAccess(true);showMessage(userAdminElements.success,"VideoLab-Rechte gespeichert. Bestehende Verbindungen wurden beendet.");
    }catch(error){if(generation===userAdminGeneration)showMessage(userAdminElements.accessMessage,error?.status===409?"VideoLab-Rechte wurden geändert. Bitte erneut öffnen.":"VideoLab-Rechte konnten nicht gespeichert werden.");}
    finally{if(generation===userAdminGeneration){userAdminBusy=false;save.disabled=false;updateUserAdminControls();}}
  });
  panel.addEventListener("change",()=>{snapshot.videoLabDraftDirty=true;});
  panel.append(save);userAdminElements.accessList.append(panel);
}

function applyUserAdminPermissionProfile() {
  const snapshot = userAdminAccessSnapshot;
  if (!snapshot?.editable || userAdminBusy) return;
  const profile = snapshot.profiles?.find(item => item.id === userAdminElements.profile?.value);
  if (!profile || profile.sourceRole !== snapshot.sourceRole) {
    updateUserAdminAccessDraft();
    return;
  }
  const selections = new Map(profile.modules.map(item => [item.key, item.level]));
  for (const select of userAdminElements.accessList?.querySelectorAll("[data-user-access-module]") || []) {
    if (!select.disabled && selections.has(select.dataset.userAccessModule)) {
      select.value = selections.get(select.dataset.userAccessModule);
    }
  }
  if(snapshot.unified)syncUnifiedScopeVisibility();
  updateUserAdminAccessDraft();
}

async function saveUserAdminAccess(event) {
  event.preventDefault();
  if (!userAdminReady || userAdminBusy || !userAdminAccessSnapshot?.editable) return;
  if (!userAdminAccessHasChanges()) return;
  if((userAdminAccessSnapshot.videoLabDraftDirty || userAdminAccessSnapshot.delegationDraftDirty) && !window.confirm("Ungespeicherte individuelle Datenfreigaben verwerfen und übrige Modulrechte speichern?"))return;
  const snapshot = userAdminAccessSnapshot;
  const generation = userAdminGeneration;
  const selects = [...(userAdminElements.accessList?.querySelectorAll("[data-user-access-module]") || [])];
  const modules = selects.map((select) => ({
    key: select.dataset.userAccessModule,
    level: select.value,
  }));
  const unifiedInput=snapshot.unified?unifiedAccessPayload(snapshot):null;
  if(unifiedInput){
    const missing=unifiedInput.modules.some(m=>m.level!=="none"&&snapshot.modules.find(x=>x.key===m.moduleKey)?.scopeOptions?.length&&!m.scope)
      || (unifiedInput.videoLab.statistics.level!=="none"&&!unifiedInput.videoLab.statistics.scope);
    const emptyGroups=[...unifiedInput.modules.map(m=>m.scope),unifiedInput.videoLab.connection,unifiedInput.videoLab.statistics.scope].some(scope=>scope?.kind==="groups"&&!scope.groupIds.length);
    if(missing||emptyGroups){showMessage(userAdminElements.accessMessage,"Bitte einen Datenbereich und gegebenenfalls mindestens eine Gruppe auswählen.");return;}
  }
  userAdminBusy = true;
  updateUserAdminControls();
  showMessage(userAdminElements.message, "");
  showMessage(userAdminElements.success, "");
  try {
    const payload = await requestJson("/api/admin/users/" +
      encodeURIComponent(snapshot.userId) + "/access", {
      method: "POST",
      body: JSON.stringify(unifiedInput || {
        modules,
        expectedGrants: snapshot.expectedGrants,
        expectedRevokes: snapshot.expectedRevokes,
      }),
    });
    if (generation !== userAdminGeneration) return;
    if (!Array.isArray(payload?.permissions?.modules)) throw new Error("INVALID_ACCESS");
    userAdminAccessSnapshot = payload.permissions;
    closeUserAdminAccess(true);
    showMessage(userAdminElements.success,
      "Modulrechte gespeichert. Der Benutzer sollte sich für die Übernahme neu anmelden.");
  } catch (error) {
    if (generation === userAdminGeneration) {
      showMessage(userAdminElements.accessMessage,
        error?.status === 409
          ? "Die Rechte wurden zwischenzeitlich verändert. Schließen und erneut öffnen."
          : error?.status === 403
            ? "Du darfst diese Modulrechte nicht bearbeiten."
            : "Modulrechte konnten nicht gespeichert werden.");
    }
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

async function prepareUserAdminView() {
  if (!userAdminReady || userAdminBusy) return;
  if (userAdminTargets !== null) {
    renderUserAdminTargets();
    return;
  }
  const generation = userAdminGeneration;
  const requestId = ++userAdminTargetsRequest;
  try {
    const payload = await requestJson("/api/modules/athletes/masterdata");
    if (generation !== userAdminGeneration || requestId !== userAdminTargetsRequest) return;
    const masterdata = payload?.masterdata;
    if (!Array.isArray(masterdata?.athletes) || !Array.isArray(masterdata?.trainers)) {
      throw new Error("INVALID_USER_ADMIN_TARGETS");
    }
    userAdminTargets = masterdata;
    if (userAdminElements.target) userAdminElements.target.disabled = false;
    renderUserAdminTargets();
  } catch {
    if (generation === userAdminGeneration && requestId === userAdminTargetsRequest) {
      showMessage(userAdminElements.createError, "Trainer und Athleten konnten nicht geladen werden.");
    }
  }
}

function renderUserAdminTargets() {
  const select = userAdminElements.target;
  if (!select) return;
  const role = userAdminElements.role?.value || "trainer";
  if (role === "functionary") {
    if (userAdminElements.targetRow) userAdminElements.targetRow.hidden = true;
    select.required = false;
    select.replaceChildren();
    return;
  }
  if (userAdminElements.targetRow) userAdminElements.targetRow.hidden = false;
  select.required = true;
  const previous = select.value;
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "Bitte auswählen";
  select.append(empty);
  const targets = role === "athlete" ? userAdminTargets?.athletes : userAdminTargets?.trainers;
  for (const item of targets || []) {
    if (item.isActive === false) continue;
    const label = role === "athlete"
      ? [item.firstName, item.lastName].filter(Boolean).join(" ")
      : [item.firstName, item.lastName].filter(Boolean).join(" ");
    const option = document.createElement("option");
    option.value = item.id;
    // Each linked identity, including inactive/blocked accounts, must be
    // managed through its existing row. Creating a second account for the
    // same person would fail at the server and confuse invited testers.
    const existing = userAdminUsers.find(user =>
      user.sourceRole === role && user.subjectId === item.id);
    const existingStatus = existing?.blocked ? "gesperrt" :
      existing?.active === false ? "inaktiv" : "aktiv";
    option.textContent = existing
      ? (label || item.name || item.id) + " – Konto " + existingStatus +
        " (" + existing.username + "; in der Benutzerliste verwalten)"
      : (label || item.name || item.id);
    option.disabled = Boolean(existing);
    select.append(option);
  }
  if ([...select.options].some((option) => option.value === previous && !option.disabled)) {
    select.value = previous;
  } else {
    select.value = "";
  }
}

function updateUserAdminControls() {
  if (userAdminElements.refresh) userAdminElements.refresh.disabled = userAdminBusy;
  if (userAdminElements.create) userAdminElements.create.disabled = userAdminBusy;
  if (userAdminElements.newButton) userAdminElements.newButton.disabled = userAdminBusy;
  if (userAdminElements.createCancel) userAdminElements.createCancel.disabled = userAdminBusy;
  if (userAdminElements.createClose) userAdminElements.createClose.disabled = userAdminBusy;
  if (userAdminElements.accessCancel) userAdminElements.accessCancel.disabled = userAdminBusy;
  if (userAdminElements.accessClose) userAdminElements.accessClose.disabled = userAdminBusy;
  if (userAdminElements.resetClose) userAdminElements.resetClose.disabled = userAdminBusy;
  if (userAdminElements.share) userAdminElements.share.disabled = userAdminBusy;
  if (userAdminElements.copy) userAdminElements.copy.disabled = userAdminBusy;
  updateUserAdminAccessDraft();
  if (userAdminElements.resetConfirm) userAdminElements.resetConfirm.disabled = userAdminBusy;
  if (userAdminElements.resetCancel) userAdminElements.resetCancel.disabled = userAdminBusy;
}

async function createUserAdminAccount(event) {
  event.preventDefault();
  if (!userAdminReady || userAdminBusy || !userAdminElements.form?.reportValidity()) return;
  const role = userAdminElements.role?.value;
  if (role !== "trainer" && role !== "athlete" && role !== "functionary") return;
  const generation = userAdminGeneration;
  const username = userAdminElements.username?.value || "";
  const temporaryPassword = userAdminElements.password?.value || "";
  const body = {
    username,
    displayName: userAdminElements.name?.value?.trim() || "",
    temporaryPassword,
    ...(userAdminElements.email?.value.trim() ? { contactEmail: userAdminElements.email.value.trim() } : {}),
    ...(role === "functionary" ? {} :
      role === "trainer" ? { trainerId: userAdminElements.target?.value || "" }
        : { athleteId: userAdminElements.target?.value || "" }),
  };
  userAdminBusy = true;
  updateUserAdminControls();
  clearUserAdminInvitation();
  showMessage(userAdminElements.message, "");
  showMessage(userAdminElements.success, "");
  try {
    await requestJson(role === "functionary" ? "/api/admin/functionary-users" :
      role === "trainer" ? "/api/admin/trainer-users" : "/api/admin/athlete-users", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (generation !== userAdminGeneration) return;
    // No automatic email is sent. The admin can share or copy this one-time message.
    userAdminInviteText =
      "ULC Linz Testzugang\n" +
      "App: " + window.location.origin + "\n" +
      "Benutzername: " + username + "\n" +
      "Temporäres Passwort: " + temporaryPassword + "\n" +
      "Beim ersten Login bitte das Passwort ändern.";
    closeUserAdminCreate(true);
    openUserAdminInvitation();
    userAdminElements.form?.reset();
    if (userAdminElements.password) userAdminElements.password.value = "";
    renderUserAdminTargets();
    showMessage(userAdminElements.success, "Benutzer angelegt. Einladung jetzt teilen oder kopieren.");
    userAdminTargets = null;
    try {
      const payload = await requestJson("/api/admin/users");
      if (generation === userAdminGeneration && Array.isArray(payload?.users)) {
        userAdminUsers = payload.users;
        renderUserAdminList();
      }
    } catch {
      if (generation === userAdminGeneration) {
        showMessage(userAdminElements.success,
          "Benutzer angelegt. Die Liste konnte nicht aktualisiert werden; die Einladung kann trotzdem geteilt oder kopiert werden.");
      }
    }
  } catch (error) {
    if (generation !== userAdminGeneration) return;
    showMessage(userAdminElements.createError,
      error?.status === 409
        ? (role === "functionary"
          ? "Funktionär kann noch nicht angelegt werden: Schema/Rolle nicht bereit oder Benutzername bereits vorhanden."
          : "Der Benutzername oder die Zuordnung ist bereits vergeben.")
        : error?.status === 403
          ? "Keine Berechtigung zum Anlegen von Benutzern."
          : "Benutzer konnte nicht angelegt werden. Bitte Angaben prüfen.");
  } finally {
    if (generation === userAdminGeneration) {
      userAdminBusy = false;
      updateUserAdminControls();
    }
  }
}

async function shareUserAdminText(text, title) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
      // Browser denied share; offer clipboard as a fallback.
    }
  }
  if (typeof navigator.clipboard?.writeText !== "function") return "unavailable";
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "unavailable";
  }
}

async function shareUserAdminInvitation() {
  if (!userAdminInviteText) return;
  const generation = userAdminGeneration;
  const result = await shareUserAdminText(userAdminInviteText, "ULC Linz Testzugang");
  if (generation !== userAdminGeneration) return;
  if (result === "shared" || result === "copied") {
    showMessage(userAdminElements.success, result === "shared"
      ? "Einladung geteilt. Bitte sicheren Empfänger prüfen."
      : "Einladung kopiert. Bitte über einen sicheren Kanal weitergeben.");
    closeUserAdminInvitation();
  } else if (result === "unavailable") {
    showMessage(userAdminElements.inviteMessage, "Teilen oder Kopieren ist hier nicht verfügbar.");
  }
}

async function shareExistingUserAdminLogin(username) {
  if (!userAdminReady || typeof username !== "string" || !username) return;
  // Existing credentials are never accessible: share only app URL + username.
  const text = "ULC Linz Anmeldung\n" +
    "App: " + window.location.origin + "\n" +
    "Benutzername: " + username + "\n" +
    "Bitte mit deinem bestehenden Passwort anmelden. Falls du es nicht kennst, den Administrator kontaktieren.";
  const generation = userAdminGeneration;
  const result = await shareUserAdminText(text, "ULC Linz Anmeldung");
  if (generation !== userAdminGeneration) return;
  if (result === "shared" || result === "copied") {
    showMessage(userAdminElements.success, result === "shared"
      ? "Anmeldelink geteilt (ohne Passwort)."
      : "Anmeldelink kopiert (ohne Passwort).");
  } else if (result === "unavailable") {
    showMessage(userAdminElements.message, "Teilen oder Kopieren ist hier nicht verfügbar.");
  }
}

async function copyUserAdminInvitation() {
  if (!userAdminInviteText) return;
  try {
    await navigator.clipboard.writeText(userAdminInviteText);
    showMessage(userAdminElements.success, "Einladungstext kopiert. Bitte sicher übermitteln.");
    closeUserAdminInvitation();
  } catch {
    showMessage(userAdminElements.inviteMessage, "Kopieren nicht möglich. Bitte Browser-Berechtigung prüfen.");
  }
}
`;
