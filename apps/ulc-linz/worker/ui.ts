import {
  ULC_USER_ADMIN_HTML,
  ULC_USER_ADMIN_CSS,
  ULC_USER_ADMIN_SCRIPT,
} from "./user-admin-ui";
import {
  ULC_EXERCISE_CATALOG_CSS,
  ULC_EXERCISE_CATALOG_HTML,
  ULC_EXERCISE_CATALOG_SCRIPT,
} from "./exercise-catalog-ui";
import {
  ULC_EXERCISE_OPTIONS_MASTER_HTML,
  ULC_EXERCISE_OPTIONS_CSS,
  ULC_EXERCISE_OPTIONS_SCRIPT,
} from "./exercise-catalog-options-ui";
import {
  ULC_TRAINING_BLOCKS_CSS,
  ULC_TRAINING_BLOCKS_HTML,
  ULC_TRAINING_BLOCKS_SCRIPT,
} from "./training-blocks-ui";
import {
  ULC_TRAINING_PLANS_CSS,
  ULC_TRAINING_PLANS_HTML,
  ULC_TRAINING_PLANS_SCRIPT,
} from "./training-plans-ui";
import {
  ULC_TRAINING_DOCUMENTATION_CSS,
  ULC_TRAINING_DOCUMENTATION_HTML,
  ULC_TRAINING_DOCUMENTATION_SCRIPT,
} from "./training-documentation-ui";
import {
  ULC_YOUTH_CATEGORY_HTML,
  ULC_YOUTH_CATEGORY_CSS,
  ULC_YOUTH_CATEGORY_SCRIPT,
} from "./youth-category-ui";
import {
  ULC_U12_HTML,
  ULC_U12_CSS,
  ULC_U12_SCRIPT,
} from "./u12-ui";
import {
  ULC_U14_HTML, ULC_U14_CSS, ULC_U14_SCRIPT,
  ULC_KIDS_HTML, ULC_KIDS_CSS, ULC_KIDS_SCRIPT,
} from "./youth-attendance-ui";
import { ULC_START_HELP_CSS } from "./start-help-ui";
import { ULC_HELP_CENTER_HTML, ULC_HELP_CENTER_CSS, ULC_HELP_CENTER_SCRIPT } from "./help-center-ui";
import { ULC_VIDEOLAB_CSS, ULC_VIDEOLAB_SCRIPT } from "./videolab-ui";
import { ULC_VIDEOLAB_CATALOG_HTML, ULC_VIDEOLAB_CATALOG_CSS, ULC_VIDEOLAB_CATALOG_SCRIPT } from "./videolab-catalog-ui";
import { ULC_AP15_ADMIN_HTML, ULC_AP15_ADMIN_CSS, ULC_AP15_ADMIN_SCRIPT } from "./ap15-admin-ui";
import { ULC_ROLE_PROFILE_HTML, ULC_ROLE_PROFILE_CSS, ULC_ROLE_PROFILE_SCRIPT } from "./role-profile-ui";
import { ULC_NETWORK_STATUS_HTML, ULC_NETWORK_STATUS_CSS, ULC_NETWORK_STATUS_SCRIPT } from "./network-status-ui";
import { generatedPwaResponse } from "./pwa";
import { ULC_LINZ_PRIVACY_HTML } from "./privacy-info-ui";
import { ULC_ENVIRONMENT_HTML, ULC_ENVIRONMENT_CSS, ULC_ENVIRONMENT_SCRIPT } from "./environment-indicator-ui";
import { ULC_DESIGN_SYSTEM_CSS, ULC_DIALOG_CSS, ULC_PAGE_LAYOUT_CSS, ULC_LIST_INTERACTION_CSS, ULC_LIST_INTERACTION_SCRIPT, ULC_FILTER_ICON_HTML, ULC_TRAINING_PAGE_HEADER_CSS } from "./design-system";
import { ULC_REGISTRATION_CALENDAR_CSS, ULC_REGISTRATION_CALENDAR_SCRIPT } from "./registration-calendar-ui";
import { ULC_PERFORMANCE_SCRIPT } from "./performance-metrics";
import { ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT } from "./self-registration-controller-script";
import { ULC_IRG_WEEKLY_CONTROLLER_SCRIPT } from "./irrgeher-weekly-controller-script";
import { ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT } from "./masterdata-catalog-controller-script";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "./masterdata-editor-controller-script";
import { ULC_YOUTH_SHARED_SCRIPT } from "./youth-shared-script";

function renderMasterdataListControls(prefix: "athlete" | "trainer" | "group", inactiveLabel: string): string {
  return `
    <div class="ulc-list-commandbar">
      <label>Suche <input type="search" id="${prefix}-list-search" placeholder="Suchen …" maxlength="160" autocomplete="off" /></label>
      <button class="button button--secondary ulc-list-filter-toggle" id="${prefix}-list-filter-open" type="button" aria-label="Filter" title="Filter" aria-haspopup="dialog" aria-controls="${prefix}-list-filter-dialog">${ULC_FILTER_ICON_HTML}</button>
    </div>
    <div class="ulc-filter-chips" id="${prefix}-list-active-filters" aria-label="Aktive Filter" hidden></div>
    <dialog class="ulc-list-dialog" id="${prefix}-list-filter-dialog" aria-labelledby="${prefix}-list-filter-title">
      <header class="ulc-list-dialog-header"><h2 id="${prefix}-list-filter-title">Filter</h2><button class="button button--secondary ulc-list-close" id="${prefix}-list-filter-close" type="button" aria-label="Filter schließen" title="Schließen">✕</button></header>
      <div class="ulc-list-dialog-body">
        ${prefix !== "group" ? `<label>Trainingsgruppe<select id="${prefix}-list-group-filter"><option value="">Alle Gruppen</option></select></label>` : ""}
        <label class="masterdata-inactive-toggle"><input id="${prefix}-show-inactive" type="checkbox" /> ${inactiveLabel}</label>
      </div>
      <footer class="ulc-list-dialog-footer"><button class="button button--secondary" id="${prefix}-list-filter-reset" type="button">Zurücksetzen</button><button class="button button--primary" id="${prefix}-list-filter-apply" type="button">Anwenden</button></footer>
    </dialog>
  `;
}

export const ULC_LINZ_APP_HTML = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="color-scheme" content="light" />
    <meta name="theme-color" content="#147a46" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="ULC Linz" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <title>ULC Linz</title>
    <link rel="stylesheet" href="/app.css" />
  </head>
  <body>
    <div class="app-shell">
      <header class="app-header">
        <a class="app-brand" href="/" aria-label="ULC Linz Startseite">
          <img class="app-brand__mark" src="/icon-192.png" alt="" aria-hidden="true" width="40" height="40" />
          <span class="app-brand__copy"><strong>ULC Linz</strong><small>Vereins-App</small></span>
        </a>
        <div class="app-header__actions">
          <button id="app-install" class="app-install" type="button" hidden>App installieren</button>
          <button id="app-header-sign-out" class="app-header__signout" type="button" hidden aria-label="Abmelden oder Benutzer wechseln">Abmelden</button>
        </div>
      </header>

      ${ULC_ENVIRONMENT_HTML}

      <main class="gate-shell" id="login-view">
        <section class="card gate-card">
          <p class="eyebrow">Anmeldung</p>
          <h1>Willkommen.</h1>
          <p class="summary">Melde dich mit deinem ULC-Benutzer an.</p>
          <form class="form-stack" id="login-form">
            <label>Benutzername<input id="login-username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required /></label>
            <label>Passwort<input id="login-password" type="password" autocomplete="current-password" required /></label>
            <p class="message message--error" id="login-message" role="alert" hidden></p>
            <button class="button button--primary" type="submit">Anmelden</button>
          </form>
          <p class="summary"><a href="/datenschutz">Datenschutzinformation</a></p>
        </section>
      </main>

      <main class="gate-shell" id="password-view" hidden>
        <section class="card gate-card">
          <p class="eyebrow">Passwortwechsel erforderlich</p>
          <h1>Neues Passwort festlegen.</h1>
          <p class="summary">Das temporäre Passwort muss vor der Nutzung ersetzt werden.</p>
          <form class="form-stack" id="password-form">
            <label>Aktuelles Passwort<input id="current-password" type="password" autocomplete="current-password" required /></label>
            <label>Neues Passwort<input id="new-password" type="password" autocomplete="new-password" required /></label>
            <label>Neues Passwort wiederholen<input id="confirm-password" type="password" autocomplete="new-password" required /></label>
            <p class="message message--error" id="password-message" role="alert" hidden></p>
            <button class="button button--primary" type="submit">Passwort ändern</button>
            <button class="button button--secondary" id="password-sign-out" type="button">Abmelden / Benutzer wechseln</button>
          </form>
        </section>
      </main>

      <div id="app-view" hidden>
        <p class="message message--error app-session-message" id="app-session-message" role="alert" hidden></p>
        <div class="app-background-save-status" id="app-background-save-status" role="status" aria-live="polite" aria-atomic="true" hidden>
          <span class="app-background-save-status__message" id="app-background-save-message"></span>
          <button class="button button--secondary app-background-save-return" id="app-background-save-return" type="button" hidden>Bereich öffnen</button>
        </div>
        <nav class="app-nav" aria-label="Hauptnavigation">
          <div class="app-nav__primary" id="app-nav-primary">
            <button class="app-nav__link is-active" type="button" data-nav-view="home" data-nav-priority="0">Start</button>
            <button class="app-nav__link" id="app-nav-attendance" type="button" data-nav-view="attendance" data-nav-priority="2" aria-expanded="false" aria-controls="app-nav-attendance-menu" aria-haspopup="true" disabled>Anwesenheit</button>
            <button class="app-nav__link" type="button" data-nav-view="training-documentation" data-nav-priority="4" disabled>Doku</button>
            <button class="app-nav__link app-nav__more" id="app-nav-more" type="button" aria-expanded="false" aria-controls="app-nav-overflow" aria-haspopup="true">Mehr</button>
          </div>
          <div class="app-nav__attendance-menu" id="app-nav-attendance-menu" aria-label="Anwesenheit nach Gruppe" hidden>
            <button class="app-nav__attendance-item" type="button" data-attendance-target="kids" hidden disabled>
              <strong>Kindertraining</strong>
            </button>
            <button class="app-nav__attendance-item" type="button" data-attendance-target="u12" hidden disabled>
              <strong>U12</strong>
            </button>
            <button class="app-nav__attendance-item" type="button" data-attendance-target="u14" hidden disabled>
              <strong>U14</strong>
            </button>
            <button class="app-nav__attendance-item" type="button" data-attendance-group="irrgeher" data-attendance-target="registration" hidden disabled>
              <strong>Gruppe Irrgeher</strong>
            </button>
            <button class="app-nav__attendance-item" id="attendance-calendar-open" type="button" hidden disabled>
              <strong>Trainingskalender</strong>
            </button>
          </div>
          <dialog id="attendance-calendar-dialog" aria-labelledby="attendance-calendar-title">
            <h2 id="attendance-calendar-title">Trainingskalender</h2>
            <label>Trainingsgruppe<select id="attendance-calendar-group"></select></label>
            <p id="attendance-calendar-message" class="message message--error" role="alert" hidden></p>
            <div id="attendance-calendar-host"></div>
            <button class="button button--secondary" type="button" id="attendance-calendar-close">Schließen</button>
          </dialog>
          ${ULC_YOUTH_CATEGORY_HTML}
          <div class="app-nav__overflow" id="app-nav-overflow" aria-label="Weitere Bereiche" hidden>
            <button class="app-nav__link" type="button" data-nav-view="training-plans" data-nav-priority="3" hidden disabled>Planung</button>
            <section class="app-nav__group" data-nav-group="training" aria-label="Trainingsinhalte" hidden>
              <h3 class="app-nav__group-title">Trainingsinhalte</h3>
              <div class="app-nav__group-list">
                <button class="app-nav__link" type="button" data-nav-view="exercise-catalog" data-nav-priority="5" hidden disabled>Übungen</button>
                <button class="app-nav__link" type="button" data-nav-view="training-blocks" data-nav-priority="6" hidden disabled>Blöcke</button>
              </div>
            </section>
            <section class="app-nav__group" data-nav-group="administration" aria-label="Verwaltung" hidden>
              <h3 class="app-nav__group-title">Verwaltung</h3>
              <div class="app-nav__group-list">
                <button class="app-nav__link" type="button" data-nav-view="masterdata" data-nav-priority="7" hidden disabled>Stammdaten</button>
                <button class="app-nav__link" type="button" data-nav-view="users" data-nav-priority="9" hidden disabled>Benutzer</button>
              </div>
            </section>
            <button class="app-nav__link" type="button" data-nav-view="countdown" data-nav-priority="11" hidden disabled>Countdown</button>
            <button class="app-nav__link" type="button" data-nav-view="useful" data-nav-priority="8" hidden disabled>VideoLab</button>
            <button class="app-nav__link" type="button" data-nav-view="video-statistics" data-nav-priority="10" hidden disabled>Statistik · Zeitmessung</button>
            <div class="app-nav__overflow-footer">
              <button class="app-nav__link" type="button" id="ulc-help-menu" aria-haspopup="dialog" aria-controls="ulc-help-center">Hilfe</button>
              <a class="app-nav__link" href="/datenschutz">Datenschutzinformation</a>
              <button class="app-nav__link" id="app-performance-open" type="button">Ladezeiten anzeigen</button>
              <button class="app-nav__link app-nav__signout" id="app-sign-out" type="button">Abmelden / Benutzer wechseln</button>
            </div>
          </div>
        </nav>
${ULC_HELP_CENTER_HTML}

        <dialog id="app-performance-dialog" aria-labelledby="app-performance-heading">
          <h2 id="app-performance-heading">Ladezeiten (lokale Diagnose)</h2>
          <p>Nur gruppierte Zeiten und Aufrufzahlen dieser Sitzung, keine Namen, IDs oder Trainingsinhalte. Bei Bedarf die Werte kopieren und an die Entwicklung weitergeben.</p>
          <label for="app-performance-output">Messwerte (Millisekunden)</label>
          <textarea id="app-performance-output" rows="12" readonly spellcheck="false"></textarea>
          <div class="masterdata-form-actions">
            <button type="button" class="button button--secondary" id="app-performance-copy">Werte kopieren</button>
            <button type="button" class="button button--primary" id="app-performance-close">Schließen</button>
          </div>
        </dialog>
${ULC_NETWORK_STATUS_HTML}
        <main class="content">
          <section class="app-section" data-app-section="home" id="start">
            <section class="hero">
              <p class="eyebrow" id="welcome-eyebrow">Angemeldet</p>
              <h1>ULC Linz</h1>
              <p class="summary">Dein Vereinsbereich für Training und Organisation.</p>
            </section>

            ${ULC_AP15_ADMIN_HTML}
            <section class="dashboard-grid" aria-label="ULC Linz Funktionen">
              <article class="card dashboard-card dashboard-card--primary" id="registration-dashboard" data-dashboard-view="registration" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Meine Trainingsanmeldung</h2>
                  <p>Für deine Trainingsgruppe anmelden, absagen oder „vielleicht“ auswählen.</p>
                </div>
                <button class="button button--primary dashboard-action" id="registration-quick-action" type="button" data-open-view="registration" disabled>Anmeldung öffnen</button>
                <small id="registration-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="attendance" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Anwesenheit</h2>
                  <p>Wähle deine Gruppe und erfasse die Anwesenheit direkt im Training.</p>
                </div>
                <button class="button button--primary dashboard-action" id="attendance-quick-action" type="button" data-open-attendance-menu disabled>Gruppe auswählen</button>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="training-plans" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Trainingsplanung</h2>
                  <p>Gruppen- und Athletenpläne erstellen – Änderungen werden automatisch gespeichert.</p>
                </div>
                <button class="button button--primary dashboard-action" id="training-plan-quick-action" type="button" data-open-view="training-plans" disabled>Trainingsplanung öffnen</button>
                <small id="training-plan-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="training-documentation" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Trainingsdokumentation</h2>
                  <p>Training durchführen, speichern und abschließen.</p>
                </div>
                <button class="button button--primary dashboard-action" id="training-documentation-quick-action" type="button" data-open-view="training-documentation" disabled>Dokumentation öffnen</button>
                <small id="training-documentation-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="exercise-catalog" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Übungskatalog</h2>
                  <p>Übungen, Favoriten und Planungsparameter zentral verwalten.</p>
                </div>
                <button class="button button--primary dashboard-action" id="exercise-catalog-quick-action" type="button" data-open-view="exercise-catalog" disabled>Übungskatalog öffnen</button>
                <small id="exercise-catalog-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="training-blocks" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Trainingsblöcke</h2>
                  <p>Vorlagen erstellen, bearbeiten und vergleichen.</p>
                </div>
                <button class="button button--primary dashboard-action" id="training-block-quick-action" type="button" data-open-view="training-blocks" disabled>Trainingsblöcke öffnen</button>
                <small id="training-block-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card" data-dashboard-view="countdown" hidden>
                <div>
                  <p class="eyebrow">Training</p>
                  <h2>Intervall-Countdown</h2>
                  <p>Belastungs- und Pausenintervalle direkt am Smartphone steuern.</p>
                </div>
                <button class="button button--primary dashboard-action" id="countdown-quick-action" type="button" data-open-view="countdown" disabled>Countdown öffnen</button>
                <small id="countdown-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card" data-dashboard-view="useful" hidden>
                <div>
                  <p class="eyebrow">Videoanalyse</p>
                  <h2>VideoLab</h2>
                  <p>VideoLab verbinden, Messungen oder Stammdaten öffnen.</p>
                </div>
                <button class="button button--primary dashboard-action" type="button" data-open-view="useful">VideoLab öffnen</button>
              </article>

              <article class="card dashboard-card dashboard-card--primary" data-dashboard-view="masterdata" hidden>
                <div>
                  <p class="eyebrow">Organisation</p>
                  <h2>Stammdaten</h2>
                  <p>Athleten, Trainer, Gruppen und Zuordnungen pflegen.</p>
                </div>
                <button class="button button--primary dashboard-action" id="masterdata-quick-action" type="button" data-open-view="masterdata" disabled>Stammdaten öffnen</button>
                <small id="masterdata-access-label">Berechtigung wird geprüft …</small>
              </article>

              <article class="card dashboard-card dashboard-card--primary" id="user-admin-dashboard" hidden data-dashboard-view="users">
                <div>
                  <p class="eyebrow">Organisation</p>
                  <h2>Benutzerverwaltung</h2>
                  <p>Konten anlegen, Berechtigungen verwalten und Zugänge prüfen.</p>
                </div>
                <button class="button button--primary dashboard-action" type="button" data-open-view="users">Benutzer öffnen</button>
              </article>

            </section>

          </section>

          <section class="app-section" data-app-section="masterdata" id="masterdata" hidden>
            <section class="hero masterdata-hero">
              <div><p class="eyebrow">Organisation</p><h1>Stammdaten</h1><p class="summary">Athleten, Trainer und Trainingsgruppen deiner Organisation.</p></div>
              <button class="button button--secondary ulc-list-more" id="masterdata-actions-open" type="button" aria-label="Weitere Aktionen" title="Weitere Aktionen" aria-haspopup="dialog" aria-controls="masterdata-actions-dialog">⋯</button>
            </section>
            <dialog class="ulc-list-dialog" id="masterdata-actions-dialog" aria-labelledby="masterdata-actions-title">
              <header class="ulc-list-dialog-header"><h2 id="masterdata-actions-title">Weitere Aktionen</h2><button class="button button--secondary ulc-list-close" id="masterdata-actions-close" type="button" aria-label="Weitere Aktionen schließen" title="Schließen">✕</button></header>
              <div class="ulc-list-dialog-body masterdata-exchange-actions">
                <input id="masterdata-import-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden />
                <button class="button button--secondary" id="masterdata-export" type="button" disabled>Athleten exportieren</button>
                <button class="button button--secondary" id="masterdata-import-open" type="button" disabled>Athleten importieren</button>
                <button class="button button--secondary" id="masterdata-template" type="button" disabled>Vorlage herunterladen</button>
              </div>
            </dialog>

            <p class="message message--error" id="masterdata-message" role="alert" hidden></p>
            <p class="message message--success" id="masterdata-success" role="status" hidden></p>
            <p class="app-save-state" id="masterdata-save-state" data-state="saved" role="status" aria-live="polite" aria-atomic="true" hidden></p>

            <div class="masterdata-tabs" role="tablist" aria-label="Stammdatenbereiche">
              <button class="masterdata-tab is-active" type="button" role="tab" aria-selected="true" data-masterdata-tab="athletes">Athleten</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="trainers">Trainer</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="groups">Gruppen</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="options" hidden>Auswahllisten</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="video-disciplines">Disziplinen</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="video-schemas">Intervallschemas</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="video-distance-schemas">Distanzschemas</button>
              <button class="masterdata-tab" type="button" role="tab" aria-selected="false" data-masterdata-tab="role-profiles" hidden>Rollenvorlagen</button>
            </div>

            ${ULC_VIDEOLAB_CATALOG_HTML}
            ${ULC_ROLE_PROFILE_HTML}
            <section class="masterdata-panel" data-masterdata-panel="options" hidden>
              <h2>Gemeinsame Auswahllisten</h2>
              <p class="settings-note">Hier werden die Auswahllisten des Übungskatalogs zentral gepflegt. Für diese Ansicht gelten ausschließlich die Stammdatenrechte.</p>
              ${ULC_EXERCISE_OPTIONS_MASTER_HTML}
            </section>

            <section class="masterdata-panel" data-masterdata-panel="athletes">
              <div class="section-heading masterdata-list-heading">
                <div><p class="eyebrow">Athleten</p><h2>Athleten <span class="masterdata-inline-count" id="athlete-count">(0)</span></h2></div>
                <div class="masterdata-heading-actions">
                  <button class="button button--primary masterdata-icon-action" id="athlete-new" type="button" aria-label="Athlet anlegen" title="Athlet anlegen">
                    <span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">Athlet</span>
                  </button>
                </div>
              </div>
              <p class="settings-note masterdata-list-hint">Athlet antippen, um Details, Kontakte und Gruppenzuordnung zu öffnen.</p>
              ${renderMasterdataListControls("athlete", 'Inaktive anzeigen <span id="athlete-inactive-count">(0)</span>')}
              <div class="masterdata-list" id="athlete-list" aria-live="polite"></div>

              <div class="masterdata-athlete-backdrop" id="athlete-overlay" hidden>
                <section class="masterdata-athlete-dialog" role="dialog" aria-modal="true" aria-labelledby="athlete-overlay-title">
                  <header class="masterdata-athlete-header">
                    <div>
                      <p class="eyebrow">Athlet</p>
                      <h2 id="athlete-overlay-title">Athlet</h2>
                      <p class="settings-note" id="athlete-overlay-meta"></p>
                    </div>
                    <button class="button button--secondary masterdata-overlay-close" id="athlete-overlay-close" type="button" aria-label="Athletenfenster schließen" title="Schließen">✕</button>
                  </header>

                  <div class="masterdata-athlete-body">
                    <section id="athlete-detail">
                      <p class="masterdata-athlete-note" id="athlete-detail-notes" hidden></p>
                      <label class="setting-checkbox vl-athlete-setting">
                        <input id="vl-athlete-enabled" type="checkbox" disabled />
                        <span>Für VideoLab freigeben</span>
                      </label>
                      <p class="settings-note" id="vl-athlete-selection-status" role="status"></p>
                      <div id="athlete-detail-groups" class="masterdata-detail-groups" aria-label="Aktive Trainingsgruppen"></div>
                      <div class="masterdata-athlete-actions" id="athlete-detail-actions">
                        <button class="button button--secondary" id="athlete-detail-edit" type="button"><span aria-hidden="true">✎</span> Bearbeiten</button>
                        <button class="button button--secondary" id="athlete-detail-contact-new" type="button"><span aria-hidden="true">＋</span> Kontakt</button>
                        <button class="button button--secondary" id="athlete-detail-group-new" type="button"><span aria-hidden="true">＋</span> Gruppe</button>
                        <button class="button button--secondary" id="athlete-detail-user" type="button"><span aria-hidden="true">👤</span> Benutzer</button>
                        <button class="button button--danger" id="athlete-detail-deactivate" type="button"><span aria-hidden="true">⏸</span> Deaktivieren</button>
                         <button class="button button--primary" id="athlete-detail-reactivate" type="button" hidden>Wieder aktivieren</button>
                      </div>
                      <section class="masterdata-athlete-contacts">
                        <div class="section-heading">
                          <div><p class="eyebrow">Kontakte</p><h3>Kontaktpersonen</h3></div>
                        </div>
                        <div class="masterdata-list" id="athlete-contact-list" aria-live="polite"></div>
                      </section>
                    </section>

                    <form class="card masterdata-form masterdata-overlay-form" id="athlete-form" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Stammdaten</p><h2 id="athlete-form-title">Athlet anlegen</h2></div></div>
                      <div class="settings-grid">
                        <label>Vorname<input id="athlete-first-name" maxlength="80" required /></label>
                        <label>Nachname<input id="athlete-last-name" maxlength="80" required /></label>
                        <label>Jahrgang<input id="athlete-birth-year" type="number" min="1900" max="2100" inputmode="numeric" /></label>
                        <label>Notiz<input id="athlete-notes" maxlength="3000" /></label>
                      </div>
                      <fieldset class="athlete-create-extras" id="athlete-create-extras">
                        <legend>Gruppe und Kontakte direkt anlegen</legend>
                        <div class="settings-grid">
                          <label>Trainingsgruppe (optional)
                            <select id="athlete-create-group"><option value="">Ohne Gruppe</option></select>
                          </label>
                          <label>Gruppenzugehörigkeit ab
                            <input type="date" id="athlete-create-started-on" />
                          </label>
                        </div>
                        <div class="athlete-create-contacts-head">
                          <strong>Kontaktpersonen</strong>
                          <button class="button button--secondary" id="athlete-create-contact-add" type="button">＋ Kontaktperson</button>
                        </div>
                        <div id="athlete-create-contacts" class="athlete-create-contacts"></div>
                        <p class="settings-note">Kontaktpersonen können gleich mitgespeichert werden; weitere sind später bearbeitbar.</p>
                      </fieldset>
                      <p class="message message--error" role="alert" id="athlete-create-message" hidden></p>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" id="athlete-submit-button" type="submit">Athlet anlegen</button>
                        <button class="button button--secondary" id="athlete-edit-cancel" type="button">Zurück</button>
                      </div>
                    </form>

                    <form class="card masterdata-form masterdata-overlay-form" id="athlete-contact-form" hidden>
                      <div class="section-heading">
                        <div><p class="eyebrow">Kontakt</p><h2 id="athlete-contact-form-title">Kontakt anlegen</h2></div>
                      </div>
                      <div class="settings-grid">
                        <label class="masterdata-athlete-fixed-owner">Athlet<select id="athlete-contact-athlete" required></select></label>
                        <label>Name<input id="athlete-contact-name" maxlength="120" required /></label>
                        <label>Beziehung<input id="athlete-contact-relationship" maxlength="80" placeholder="z. B. Mutter, Vater" /></label>
                        <label>Telefon<input id="athlete-contact-phone" maxlength="80" minlength="3" inputmode="tel" required /></label>
                        <label>Priorität<input id="athlete-contact-priority" type="number" min="1" max="1000" value="1" inputmode="numeric" required /></label>
                        <label class="setting-checkbox">
                          <input id="athlete-contact-emergency" type="checkbox" checked />
                          <span>Notfallkontakt</span>
                        </label>
                        <label>Notiz<input id="athlete-contact-notes" maxlength="3000" /></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" id="athlete-contact-submit-button" type="submit">Kontakt anlegen</button>
                        <button class="button button--secondary" id="athlete-contact-edit-cancel" type="button">Zurück</button>
                      </div>
                    </form>

                    <form class="card masterdata-form masterdata-overlay-form" id="athlete-group-form" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Gruppe</p><h2>Athlet zuordnen</h2></div></div>
                      <div class="settings-grid">
                        <label class="masterdata-athlete-fixed-owner">Athlet<select id="athlete-group-athlete" required></select></label>
                        <label>Trainingsgruppe<select id="athlete-group-group" required></select></label>
                        <label>Beginn<input id="athlete-group-started-on" type="date" required /></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" type="submit">Zuordnung anlegen</button>
                        <button class="button button--secondary" id="athlete-group-cancel" type="button">Zurück</button>
                      </div>
                    </form>

                    <form class="card masterdata-form masterdata-overlay-form" id="athlete-user-form" hidden>
                      <div class="section-heading">
                        <div><p class="eyebrow">Benutzer</p><h2>Athleten-Benutzer anlegen</h2></div>
                      </div>
                      <p class="settings-note">Der Benutzer wird direkt mit diesem Athleten verknüpft. Beim ersten Login muss das temporäre Passwort geändert werden.</p>
                      <p class="message message--error" id="athlete-user-message" role="alert" hidden></p>
                      <p class="message message--success" id="athlete-user-success" role="status" hidden></p>
                      <div class="settings-grid">
                        <label>Benutzername<input id="athlete-user-username" minlength="3" maxlength="30" pattern="[a-z0-9._]+" autocomplete="off" required /></label>
                        <label>Anzeigename<input id="athlete-user-display-name" maxlength="120" autocomplete="off" required /></label>
                        <label>E-Mail optional<input id="athlete-user-email" type="email" maxlength="320" autocomplete="off" /></label>
                        <label>Temporäres Passwort<input id="athlete-user-password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required /></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" type="submit">Benutzer anlegen</button>
                        <button class="button button--secondary" id="athlete-user-cancel" type="button">Zurück</button>
                      </div>
                    </form>
                  </div>
                </section>
              </div>
            </section>

            <section class="masterdata-panel" data-masterdata-panel="trainers" hidden>
              <div class="section-heading masterdata-list-heading">
                <div><p class="eyebrow">Trainer</p><h2>Aktuelle Trainer <span class="masterdata-inline-count" id="trainer-count">(0)</span></h2></div>
                <button class="button button--primary masterdata-icon-action" id="trainer-new" type="button" aria-label="Trainer anlegen" title="Trainer anlegen">
                  <span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">Trainer</span>
                </button>
              </div>
              <p class="settings-note masterdata-list-hint">Trainer antippen, um Details, Gruppen- und Benutzerzuordnung zu öffnen.</p>
              ${renderMasterdataListControls("trainer", 'Inaktive anzeigen')}
              <div class="masterdata-list" id="trainer-list" aria-live="polite"></div>

              <div class="masterdata-athlete-backdrop" id="trainer-overlay" hidden>
                <section class="masterdata-athlete-dialog" role="dialog" aria-modal="true" aria-labelledby="trainer-overlay-title">
                  <header class="masterdata-athlete-header">
                    <div>
                      <p class="eyebrow">Trainer</p>
                      <h2 id="trainer-overlay-title">Trainer</h2>
                      <p class="settings-note" id="trainer-overlay-meta"></p>
                    </div>
                    <button class="button button--secondary masterdata-overlay-close" id="trainer-overlay-close" type="button" aria-label="Trainerfenster schließen" title="Schließen">✕</button>
                  </header>
                  <div class="masterdata-athlete-body">
                    <section id="trainer-detail">
                      <p class="masterdata-athlete-note" id="trainer-detail-notes" hidden></p>
                      <div class="masterdata-athlete-actions">
                        <button class="button button--secondary" id="trainer-detail-edit" type="button"><span aria-hidden="true">✎</span> Bearbeiten</button>
                        <button class="button button--secondary" id="trainer-detail-group" type="button"><span aria-hidden="true">＋</span> Gruppe</button>
                        <button class="button button--secondary" id="trainer-detail-user" type="button"><span aria-hidden="true">👤</span> Benutzer</button>
                        <button class="button button--danger" id="trainer-detail-deactivate" type="button"><span aria-hidden="true">⏸</span> Deaktivieren</button>
                         <button class="button button--primary" id="trainer-detail-reactivate" type="button" hidden>Wieder aktivieren</button>
                      </div>
                    </section>

                    <form class="card masterdata-form masterdata-overlay-form" id="trainer-form" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Stammdaten</p><h2 id="trainer-form-title">Trainer anlegen</h2></div></div>
                      <div class="settings-grid">
                        <label>Vorname<input id="trainer-first-name" maxlength="80" required /></label>
                        <label>Nachname<input id="trainer-last-name" maxlength="80" required /></label>
                        <label>Telefon<input id="trainer-phone" maxlength="80" inputmode="tel" /></label>
                        <label>E-Mail<input id="trainer-email" type="email" maxlength="320" /></label>
                        <label id="trainer-create-group-field" hidden>Trainingsgruppe<select id="trainer-create-group"></select></label>
                        <label>Notiz<input id="trainer-notes" maxlength="3000" /></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" id="trainer-submit-button" type="submit">Trainer anlegen</button>
                        <button class="button button--secondary" id="trainer-edit-cancel" type="button">Zurück</button>
                      </div>
                    </form>

                    <form class="card masterdata-form masterdata-overlay-form" id="trainer-group-form" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Gruppe</p><h2>Trainer zuordnen</h2></div></div>
                      <div class="settings-grid">
                        <label class="masterdata-athlete-fixed-owner">Trainer<select id="trainer-group-trainer" required></select></label>
                        <label>Trainingsgruppe<select id="trainer-group-group" required></select></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" type="submit">Zuordnung anlegen</button>
                        <button class="button button--secondary" id="trainer-group-cancel" type="button">Zurück</button>
                      </div>
                    </form>

                    <section class="card masterdata-form masterdata-overlay-form" id="trainer-identity-admin" hidden>
                      <div class="section-heading">
                        <div><p class="eyebrow">Benutzer</p><h2>Trainer-Benutzer</h2></div>
                        <button class="button button--secondary" id="trainer-identity-load" type="button">Verwalten</button>
                      </div>
                      <p class="settings-note">Nur für Administratoren. Die Zuordnung wird erst auf ausdrücklichen Aufruf geladen. Ein neu angelegter Trainer-Benutzer muss beim ersten Login das temporäre Passwort ändern.</p>
                      <p class="message message--error" id="trainer-identity-message" role="alert" hidden></p>
                      <p class="message message--success" id="trainer-identity-success" role="status" hidden></p>
                      <div id="trainer-identity-workspace" hidden>
                        <form id="trainer-user-form">
                          <div class="section-heading"><div><p class="eyebrow">Neu</p><h3>Trainer-Benutzer anlegen</h3></div></div>
                          <div class="settings-grid">
                            <label>Benutzername<input id="trainer-user-username" minlength="3" maxlength="30" pattern="[a-z0-9._]+" autocomplete="off" required /></label>
                            <label>Anzeigename<input id="trainer-user-display-name" maxlength="120" autocomplete="off" required /></label>
                            <label>E-Mail optional<input id="trainer-user-email" type="email" maxlength="320" autocomplete="off" /></label>
                            <label>Temporäres Passwort<input id="trainer-user-password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required /></label>
                            <label class="masterdata-athlete-fixed-owner">Trainer<select id="trainer-user-trainer" required></select></label>
                          </div>
                          <button class="button button--primary" type="submit">Benutzer anlegen</button>
                        </form>
                        <div class="masterdata-list masterdata-trainer-identity-list" id="trainer-identity-list" aria-live="polite"></div>
                        <form id="trainer-identity-form">
                          <div class="section-heading"><div><p class="eyebrow">Bestehend</p><h3>Benutzer diesem Trainer zuordnen</h3></div></div>
                          <div class="settings-grid">
                            <label>Benutzer<select id="trainer-identity-identity" required></select></label>
                            <label class="masterdata-athlete-fixed-owner">Trainer<select id="trainer-identity-trainer" required></select></label>
                          </div>
                          <button class="button button--secondary" type="submit">Zuordnung speichern</button>
                        </form>
                      </div>
                      <div class="masterdata-form-actions">
                        <span></span>
                        <button class="button button--secondary" id="trainer-identity-close" type="button">Zurück</button>
                      </div>
                    </section>
                  </div>
                </section>
              </div>
            </section>

            <section class="masterdata-panel" data-masterdata-panel="groups" hidden>
              <div class="section-heading masterdata-list-heading">
                <div><p class="eyebrow">Trainingsgruppen</p><h2>Aktuelle Gruppen <span class="masterdata-inline-count" id="group-count">(0)</span></h2></div>
                <button class="button button--primary masterdata-icon-action" id="group-new" type="button" aria-label="Trainingsgruppe anlegen" title="Trainingsgruppe anlegen">
                  <span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">Gruppe</span>
                </button>
              </div>
              <p class="settings-note masterdata-list-hint">Gruppe antippen, um Details und Bearbeitung zu öffnen.</p>
              ${renderMasterdataListControls("group", 'Inaktive anzeigen')}
              <div class="masterdata-list" id="group-list" aria-live="polite"></div>

              <div class="masterdata-athlete-backdrop" id="group-overlay" hidden>
                <section class="masterdata-athlete-dialog" role="dialog" aria-modal="true" aria-labelledby="group-overlay-title">
                  <header class="masterdata-athlete-header">
                    <div>
                      <p class="eyebrow">Trainingsgruppe</p>
                      <h2 id="group-overlay-title">Gruppe</h2>
                      <p class="settings-note" id="group-overlay-meta"></p>
                    </div>
                    <button class="button button--secondary masterdata-overlay-close" id="group-overlay-close" type="button" aria-label="Gruppenfenster schließen" title="Schließen">✕</button>
                  </header>
                  <div class="masterdata-athlete-body">
                    <section id="group-detail">
                      <p class="masterdata-athlete-note" id="group-detail-description" hidden></p>
                      <div class="masterdata-athlete-actions masterdata-group-actions">
                        <button class="button button--secondary" id="group-detail-edit" type="button"><span aria-hidden="true">✎</span> Bearbeiten</button>
                        <button class="button button--secondary" id="group-calendar-open" type="button" hidden>Trainingskalender</button>
                      </div>
                    </section>
                    <form class="card masterdata-form masterdata-overlay-form" id="group-form" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Stammdaten</p><h2 id="group-form-title">Trainingsgruppe anlegen</h2></div></div>
                      <div class="settings-grid">
                        <label>Name<input id="group-name" minlength="2" maxlength="100" required /></label>
                        <label>Kurzname<input id="group-short-name" maxlength="20" /></label>
                        <label>Beschreibung<input id="group-description" maxlength="1000" /></label>
                        <label>Anwesenheit
                          <select id="group-attendance-mode">
                            <option value="trainer_roll_call">Trainer-Erfassung</option>
                            <option value="self_registration">Selbstanmeldung</option>
                          </select>
                        </label>
                        <label>Sortierung<input id="group-sort-order" type="number" min="0" max="10000" value="100" inputmode="numeric" /></label>
                      </div>
                      <div class="masterdata-form-actions">
                        <button class="button button--primary" id="group-submit-button" type="submit">Gruppe anlegen</button>
                        <button class="button button--secondary" id="group-edit-cancel" type="button">Zurück</button>
                      </div>
                    </form>
                    <section class="card masterdata-form masterdata-overlay-form" id="group-calendar-panel" hidden>
                      <div class="section-heading"><div><p class="eyebrow">Trainingsgruppe</p><h3>Trainingskalender</h3></div></div>
                      <p class="registration-calendar-summary" id="group-calendar-rule-intro">Lege die wöchentlichen Trainingstage deiner Gruppe fest.</p>
                      <p class="registration-calendar-summary" id="group-calendar-status" role="status">Lade Gruppenregeln …</p>
                      <p class="message message--error" id="group-calendar-message" role="alert" hidden></p>
                      <p class="message message--success" id="group-calendar-success" role="status" hidden></p>
                      <form id="group-calendar-form">
                        <fieldset class="registration-calendar-weekdays" id="group-calendar-weekdays">
                          <legend>Regelmäßige Trainingstage</legend>
                          <label class="registration-calendar-day" title="Montag"><input type="checkbox" value="1" data-calendar-weekday="true" aria-label="Montag" /><span>Mo</span></label>
                            <label class="registration-calendar-day" title="Dienstag"><input type="checkbox" value="2" data-calendar-weekday="true" aria-label="Dienstag" /><span>Di</span></label>
                            <label class="registration-calendar-day" title="Mittwoch"><input type="checkbox" value="3" data-calendar-weekday="true" aria-label="Mittwoch" /><span>Mi</span></label>
                            <label class="registration-calendar-day" title="Donnerstag"><input type="checkbox" value="4" data-calendar-weekday="true" aria-label="Donnerstag" /><span>Do</span></label>
                            <label class="registration-calendar-day" title="Freitag"><input type="checkbox" value="5" data-calendar-weekday="true" aria-label="Freitag" /><span>Fr</span></label>
                            <label class="registration-calendar-day" title="Samstag"><input type="checkbox" value="6" data-calendar-weekday="true" aria-label="Samstag" /><span>Sa</span></label>
                            <label class="registration-calendar-day" title="Sonntag"><input type="checkbox" value="7" data-calendar-weekday="true" aria-label="Sonntag" /><span>So</span></label>
                        </fieldset>
                        <details class="registration-calendar-details" id="group-calendar-registration-settings">
                          <summary>Anmeldeeinstellungen <small>Nur für Gruppen mit Selbstanmeldung</small></summary>
                          <div class="registration-calendar-details-body"><div class="settings-grid">
                          <label>Wochen im Voraus
                            <input id="group-calendar-weeks-ahead" type="number" min="0" max="26" step="1" value="4" required inputmode="numeric" />
                          </label>
                          <label>Nachmeldungen
                            <select id="group-calendar-late-mode">
                              <option value="allow">Erlauben</option>
                              <option value="block">Nach Frist sperren</option>
                            </select>
                          </label>
                          <label><input id="group-calendar-deadline-enabled" type="checkbox" /> Anmeldeschluss verwenden</label>
                          <label>Tage vor Training
                            <input id="group-calendar-deadline-days" type="number" min="0" max="14" step="1" value="1" inputmode="numeric" />
                          </label>
                          <label>Uhrzeit (Wien)
                            <input id="group-calendar-deadline-time" type="time" value="18:00" />
                          </label>
                        </div>
                        <p class="registration-calendar-summary">Ohne Anmeldeschluss ist die Anmeldung bis zum Trainingstag möglich.</p>
                          </div>
                        </details>
                        <div class="masterdata-form-actions">
                          <button class="button button--primary" type="submit" id="group-calendar-save">Trainingstage speichern</button>
                        </div>
                      </form>
                      <details class="registration-calendar-details">
                        <summary>Einzeltermine <small>Zusatztraining oder Ausfall erfassen</small></summary>
                        <div class="registration-calendar-details-body">
                      <form id="group-calendar-exception">
                        <div class="settings-grid">
                          <label>Datum<input id="group-calendar-exception-date" type="date" required /></label>
                          <label>Terminstatus
                            <select id="group-calendar-exception-kind">
                              <option value="none">Keine Abweichung</option>
                              <option value="extra">Zusatztraining</option>
                              <option value="cancelled">Abgesagt</option>
                            </select>
                          </label>
                        </div>
                        <p class="message message--error" id="group-calendar-exception-message" role="alert" hidden></p>
                        <p class="message message--success" id="group-calendar-exception-success" role="status" hidden></p>
                        <div class="masterdata-form-actions">
                          <button class="button button--primary" type="submit" id="group-calendar-exception-save">Einzeltermin speichern</button>
                        </div>
                      </form>
                        </div>
                      </details>
                      <div class="masterdata-form-actions">
                        <button class="button button--secondary" id="group-calendar-back" type="button">Zurück zur Gruppe</button>
                      </div>
                    </section>
                  </div>
                </section>
              </div>
            </section>
          </section>

          <div class="masterdata-import-overlay" id="masterdata-import-preview" hidden>
            <section class="masterdata-import-dialog" role="dialog" aria-modal="true" aria-labelledby="masterdata-import-title">
              <header class="masterdata-import-header">
                <div>
                  <p class="eyebrow">Athleten · XLSX</p>
                  <h2 id="masterdata-import-title">Import prüfen</h2>
                </div>
                <button class="button button--secondary" id="masterdata-import-close" type="button" aria-label="Importvorschau schließen" title="Schließen">✕</button>
              </header>
              <div class="masterdata-import-body">
                <p class="masterdata-import-notice" id="masterdata-import-notice">Vorschau: Erst nach ausdrücklicher Bestätigung werden gültige Athleten und neue Gruppenzuordnungen angewendet.</p>
                <div class="masterdata-import-summary" id="masterdata-import-summary"></div>
                <div class="masterdata-import-issues" id="masterdata-import-issues"></div>
                <div class="masterdata-import-rows" id="masterdata-import-rows"></div>
              </div>
              <footer class="masterdata-import-footer">
                <button class="button button--secondary" id="masterdata-import-log" type="button" hidden>Protokoll herunterladen</button>
                <button class="button button--primary" id="masterdata-import-apply" type="button" disabled>Import anwenden</button>
              </footer>
            </section>
          </div>

          <section class="app-section" data-app-section="registration" id="registration" hidden>
            <section class="hero ab-training-page-header">
              <p class="eyebrow">Training</p>
              <h1>Trainingsanmeldung</h1>
              <p class="summary">Gib für deine Trainingsgruppen an, ob du kommst.</p>
            </section>

            <p class="message message--error" id="registration-message" role="alert" hidden></p>
            <p class="message message--success" id="registration-success" role="status" hidden></p>

            <section class="card registration-week-toolbar">
              <div class="registration-week-nav ulc-date-nav">
                <button class="button button--secondary registration-week-arrow" id="registration-week-prev" type="button" aria-label="Vorherige Woche">‹</button>
                <div class="registration-week-title ulc-week-title">
                  <strong id="registration-week-label" role="status" aria-live="polite" aria-atomic="true">Diese Woche</strong>
                  <small>Montag bis Sonntag</small>
                </div>
                <button class="button button--secondary registration-week-arrow" id="registration-week-next" type="button" aria-label="Nächste Woche">›</button>
              </div>
              <div class="registration-week-actions ulc-week-actions">
                <button class="button button--secondary" id="registration-week-current" type="button">Aktuelle Woche</button>
                <button class="button button--secondary" id="registration-reload" type="button">↻ Neu laden</button>
              </div>
            </section>

            <div class="registration-list" id="registration-list" aria-live="polite"></div>
            <dialog class="registration-proxy-dialog" id="registration-proxy-dialog" aria-labelledby="registration-proxy-title">
              <div class="registration-proxy-header">
                <h2 id="registration-proxy-title">Für Kollegen anmelden</h2>
                <button class="button button--secondary" id="registration-proxy-close" type="button" aria-label="Stellvertretung schließen">✕</button>
              </div>
              <p id="registration-proxy-context" class="settings-note"></p>
              <p id="registration-proxy-error" class="message message--error" role="alert" hidden></p>
              <label class="registration-proxy-athlete-label">Kollegin oder Kollege
                <select id="registration-proxy-athlete"></select>
              </label>
              <p id="registration-proxy-current" class="settings-note" role="status"></p>
              <label class="registration-proxy-note-label">Hinweis für diesen Trainingstag (optional)
                <input id="registration-proxy-note" type="text" maxlength="160" placeholder="z. B. komme 15 Minuten später" />
              </label>
              <button class="button button--secondary" id="registration-proxy-note-save" type="button">Hinweis speichern</button>
              <small class="registration-proxy-hint">Max. 160 Zeichen. Für Gruppenmitglieder mit Stellvertretungszugang und Trainer sichtbar; keine Gesundheitsdaten eingeben.</small>
              <div class="registration-actions" id="registration-proxy-actions">
                <button class="button button--secondary registration-action" type="button" data-registration-proxy-intention="attending">Komme</button>
                <button class="button button--secondary registration-action" type="button" data-registration-proxy-intention="maybe">Vielleicht</button>
                <button class="button button--secondary registration-action" type="button" data-registration-proxy-intention="not_attending">Absage</button>
                <button class="button button--secondary registration-action" type="button" data-registration-proxy-intention="unknown">Offen</button>
              </div>
              <small class="registration-proxy-hint">Änderungen werden dem ausführenden Benutzer zugeordnet. Nur Mitglieder derselben Gruppe können vertreten werden.</small>
            </dialog>
          </section>

${ULC_U12_HTML}
${ULC_U14_HTML}
${ULC_KIDS_HTML}
          <section class="app-section" data-app-section="kindertraining" id="kindertraining" hidden>
            <header class="kindertraining-head">
              <h1>Anwesenheit</h1>
              <button class="app-category-shortcut" type="button" id="kindertraining-categories" data-youth-category-area="kindertraining" hidden disabled
                aria-label="Kindertraining-Kategorien bearbeiten" title="Kindertraining-Kategorien">⚙</button>
            </header>

            <p class="message message--error" id="kindertraining-message" role="alert" hidden></p>
            <p class="message message--success" id="kindertraining-success" role="status" hidden></p>

            <section class="card kindertraining-week-toolbar">
              <label>Trainingsgruppe
                <select id="kindertraining-group" required>
                  <option value="">Gruppe wählen</option>
                </select>
              </label>
              <div class="kindertraining-week-nav ulc-date-nav">
                <button class="button button--secondary kindertraining-week-arrow" id="kindertraining-week-prev" type="button" aria-label="Vorherige Woche">‹</button>
                <div class="kindertraining-week-title ulc-week-title">
                  <strong id="kindertraining-week-label">Diese Woche</strong>
                  <small>Montag bis Sonntag</small>
                </div>
                <button class="button button--secondary kindertraining-week-arrow" id="kindertraining-week-next" type="button" aria-label="Nächste Woche">›</button>
              </div>
              <div class="kindertraining-week-actions ulc-week-actions">
                <button class="button button--secondary" id="kindertraining-week-current" type="button">Aktuelle Woche</button>
                <button class="button button--secondary" id="kindertraining-week-reload" type="button">↻ Neu laden</button>
              </div>
            </section>

            <section class="kindertraining-week" id="kindertraining-week" hidden>
              <div class="card kindertraining-week-savebar">
                <div>
                  <strong id="kindertraining-week-state" class="app-save-state" data-state="saved" role="status" aria-live="polite" aria-atomic="true">Gespeichert</strong>
                  <small>Änderungen werden automatisch gespeichert.</small>
                </div>
                <button class="button button--secondary" id="kindertraining-week-save" type="button" disabled>💾 Jetzt speichern</button>
              </div>
              <div class="kindertraining-matrix-togglebar">
                <button class="button button--secondary" id="kindertraining-matrix-toggle" type="button" aria-expanded="false" aria-controls="kindertraining-registration-matrix" hidden>Wochenmatrix anzeigen</button>
              </div>
              <section class="card kindertraining-registration-matrix" id="kindertraining-registration-matrix" aria-label="Wochenmatrix der Voranmeldungen" hidden>
                <div class="kindertraining-registration-matrix__heading">
                  <strong>Voranmeldungen – Wochenmatrix</strong>
                  <small>Nur zur Übersicht. Die tatsächliche Anwesenheit wird weiterhin tageweise erfasst.</small>
                </div>
                <div class="kindertraining-registration-matrix__scroll" id="kindertraining-registration-matrix-scroll" role="region" aria-label="Horizontale Wochenmatrix" tabindex="0"></div>
                <small class="kindertraining-registration-matrix__legend">Ja = kommt · ? = vielleicht · Nein = abgesagt · Offen = keine Anmeldung · – = nicht zugeordnet oder nicht geladen</small>
              </section>
              <div class="kindertraining-week-days" id="kindertraining-week-days" aria-live="polite"></div>
            </section>
          </section>

          ${ULC_EXERCISE_CATALOG_HTML}
${ULC_TRAINING_BLOCKS_HTML}
${ULC_TRAINING_PLANS_HTML}
${ULC_TRAINING_DOCUMENTATION_HTML}

          <section class="app-section" data-app-section="useful" id="useful" hidden>
            <section class="hero">
              <p class="eyebrow">Videoanalyse</p>
              <h1>VideoLab</h1>
            </section>
            <section class="utility-grid">
            <article class="card utility-card">
              <div><h2>Zeitmessung</h2>
                <p>Videos bleiben am Gerät. Nur ausdrücklich bestätigte Messungen freigegebener Athleten werden in die Vereinsstatistik aufgenommen.</p>
              </div>
              <button class="button button--primary" id="vl-connect" type="button" hidden disabled>VideoLab verbinden und öffnen</button>
              <small id="vl-connect-status" role="status" hidden>Die Verbindung ist 24 Stunden gültig.</small>
              <button class="button button--secondary" type="button" data-open-view="video-statistics" hidden disabled>Messungen ansehen</button>
              <button class="button button--secondary" id="vl-masterdata" type="button" hidden disabled>VideoLab-Stammdaten</button>
            </article>
          </section>
        </section>
        <section class="app-section" data-app-section="video-statistics" id="video-statistics" hidden>
          <section class="hero"><p class="eyebrow">Statistik</p><h1>Zeitmessung</h1>
            <p class="summary">Ausdrücklich in die Statistik aufgenommene Zeitmessungen.</p>
          </section>
          <div class="vl-filters">
            <label>Von <input id="vl-stats-from" type="date" /></label>
            <label>Bis <input id="vl-stats-to" type="date" /></label>
            <label>Athlet <select id="vl-stats-athlete"><option value="">Alle Athleten</option></select></label>
            <label>Disziplin <select id="vl-stats-discipline"><option value="">Alle Disziplinen</option></select></label>
            <button class="button button--primary" id="vl-stats-load" type="button">Aktualisieren</button>
            <p id="vl-stats-status" class="vl-hint" role="status">Noch keine Messungen geladen.</p>
          </div>
          <div id="vl-stats-results"></div>
        </section>

          ${ULC_USER_ADMIN_HTML}

          <section class="app-section" data-app-section="countdown" id="countdown" hidden>
            <section class="hero countdown-hero">
              <div class="countdown-hero__title">
                <p class="eyebrow">Training</p>
                <h1>Intervall-Countdown</h1>
              </div>
              <div class="countdown-hero__actions">
                <button class="button button--secondary countdown-icon-action" type="button" data-open-view="home" aria-label="Zurück zur Startseite" title="Zurück zur Startseite">←</button>
                <button class="button button--secondary countdown-icon-action" id="countdown-settings-open" type="button" aria-label="Countdown-Einstellungen öffnen" aria-haspopup="dialog" aria-controls="countdown-settings-dialog" title="Einstellungen">⚙</button>
              </div>
            </section>

            <p class="message message--error" id="app-message" role="alert" hidden></p>

            <section class="countdown-layout">
              <section class="timer-stage card" id="timer-stage" data-phase="idle" aria-live="polite">
                <div class="timer-topline">
                  <span id="phase-label">Bereit</span>
                  <span id="round-label">Übung 1 / 1</span>
                </div>
                <div class="timer-value" id="timer-value">00:30</div>
                <p class="timer-hint" id="timer-hint">Einstellungen prüfen und starten.</p>
              </section>

              <div class="timer-actions" aria-label="Countdown-Steuerung">
                <button class="button button--start" id="start-button" type="button">Start</button>
                <button class="button button--pause" id="pause-button" type="button" hidden>Pause</button>
                <button class="button button--stop" id="stop-button" type="button" hidden>Stop</button>
                <button class="button button--reset" id="reset-button" type="button" disabled>Reset</button>
              </div>
            </section>

            <dialog class="countdown-settings-dialog" id="countdown-settings-dialog" aria-labelledby="settings-title" aria-modal="true">
              <header class="countdown-settings-dialog__header">
                <strong>Einstellungen</strong>
                <button class="button button--secondary countdown-icon-action" id="countdown-settings-close" type="button" aria-label="Einstellungen schließen" title="Schließen">✕</button>
              </header>
              <section class="settings-panel" id="settings" aria-labelledby="settings-title">
                <div class="section-heading">
                  <div>
                    <p class="eyebrow">Countdown</p>
                    <h2 id="settings-title">Training konfigurieren</h2>
                  </div>
                  <span id="total-duration">Gesamt: 0:00</span>
                </div>

                <form class="settings-grid" id="settings-form">
                  <label>Übungen / Durchgänge
                    <input id="rounds" type="number" min="1" max="1000" step="1" inputmode="numeric" required />
                  </label>
                  <label>Belastung (Sekunden)
                    <input id="work-seconds" type="number" min="1" max="86400" step="1" inputmode="numeric" required />
                  </label>
                  <label>Pause (Sekunden)
                    <input id="rest-seconds" type="number" min="0" max="86400" step="1" inputmode="numeric" required />
                  </label>
                  <label>Ansage Belastung alle … Sek.
                    <input id="work-interval" type="number" min="0" max="86400" step="1" inputmode="numeric" required />
                  </label>
                  <label>Ansage Pause alle … Sek.
                    <input id="rest-interval" type="number" min="0" max="86400" step="1" inputmode="numeric" required />
                  </label>
                  <label class="toggle-label">
                    <input id="speech-enabled" type="checkbox" />
                    <span>Sprachausgabe</span>
                  </label>
                </form>
                <p class="settings-note">0 bei den Ansageintervallen bedeutet: nur die letzten fünf Sekunden werden einzeln angesagt.</p>
                <button class="button button--primary countdown-settings-dialog__done" id="countdown-settings-done" type="button">Fertig</button>
              </section>
            </dialog>
          </section>
        </main>
      </div>
    </div>
    <script type="module" src="/app.js"></script>
  </body>
</html>
`;

/** B06: CSS required only by an opened view. All original rules stay in the legacy /app.css contract. */
const ULC_LINZ_DEFERRED_CSS_MARKERS = Object.freeze({
  catalog: "/* ulc-b06-css-slot-catalog-do-not-remove */",
  training: "/* ulc-b06-css-slot-training-do-not-remove */",
  users: "/* ulc-b06-css-slot-users-do-not-remove */",
  youth: "/* ulc-b06-css-slot-youth-do-not-remove */",
});
export const ULC_LINZ_DEFERRED_CSS = Object.freeze({
  catalog: `${ULC_EXERCISE_CATALOG_CSS}
${ULC_EXERCISE_OPTIONS_CSS}`,
  training: `${ULC_TRAINING_BLOCKS_CSS}
${ULC_TRAINING_PLANS_CSS}
${ULC_TRAINING_DOCUMENTATION_CSS}`,
  users: `${ULC_USER_ADMIN_CSS}`,
  youth: `${ULC_U12_CSS}
${ULC_U14_CSS}
${ULC_KIDS_CSS}`,
});
export const ULC_LINZ_APP_CORE_CSS = `${ULC_DESIGN_SYSTEM_CSS}
:root {
  --accent: var(--ab-brand-primary);
  --accent-foreground: var(--ab-brand-contrast);
  --page: var(--ab-surface-page);
  --card: var(--ab-surface-card);
  --muted: #f1f5f9;
  --text: var(--ab-text-primary);
  --secondary: var(--ab-text-secondary);
  --border: var(--ab-border-default);
  --border-strong: #cbd5e1;
  --danger: #b91c1c;
  --danger-surface: #fee2e2;
  --work: #b91c1c;
  --rest: #15803d;
  --prepare: #1d4ed8;
  --finished: #0f172a;
  --radius: 14px;
  --control-radius: 10px;
  --touch: 44px;
  --ui-space: 12px;
  --ui-panel-padding: 14px;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: var(--text);
  background: var(--page);
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; min-width: 320px; min-height: 100vh; background: var(--page); }
button, input, select, textarea { font: inherit; }
[hidden] { display: none !important; }
/* B06: keep the target view hidden while its own CSS arrives; never block CAS navigation. */
[data-app-section][data-css-pending] > * { visibility: hidden !important; }
[data-app-section][data-css-pending]::before {
  content: "Ansicht wird geladen…";
  display: block;
  padding: 18px;
  color: var(--secondary);
  font-size: .95rem;
}
.app-shell { min-height: 100vh; }
#app-performance-dialog { width: min(94vw, 42rem); max-height: 85dvh; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; background: var(--card); color: var(--text); }
#app-performance-dialog::backdrop { background: rgb(15 23 42 / 45%); }
#app-performance-dialog h2 { margin: 0 0 8px; }
#app-performance-dialog p { font-size: .85rem; color: var(--secondary); }
#app-performance-dialog label { display: block; margin: 10px 0 6px; font-size: .82rem; }
#app-performance-output { display: block; width: 100%; min-height: 15rem; margin-bottom: 12px; font: .78rem/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; resize: vertical; }
.app-header {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  min-height: 56px;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  background: rgb(255 255 255 / 94%);
  backdrop-filter: blur(12px);
}
.app-header__actions { display: flex; align-items: center; gap: 6px; }
.app-header__signout { min-height: 44px; border: 1px solid var(--border-strong); border-radius: 9px; padding: 0 10px; background: white; color: var(--text); font-size: .78rem; font-weight: 750; cursor: pointer; }
.app-header__signout[hidden] { display: none !important; }
.app-install { min-height: 36px; border: 1px solid var(--border-strong); border-radius: 9px; padding: 0 9px; background: white; color: var(--text); font-size: .76rem; font-weight: 750; cursor: pointer; }
.app-brand { display: flex; min-height: var(--touch); align-items: center; gap: 8px; color: var(--text); text-decoration: none; }
.app-brand__mark {
  display: block;
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  border-radius: var(--ab-radius-control);
  object-fit: contain;
}
.app-brand__copy { display: grid; line-height: 1.12; }
.app-brand__copy strong { font-size: .96rem; }
.app-brand__copy small { margin-top: 3px; color: #64748b; font-size: .68rem; }
.card {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  box-shadow: 0 1px 2px rgb(15 23 42 / 4%), 0 10px 30px rgb(15 23 42 / 5%);
}
.gate-shell { display: grid; min-height: calc(100vh - 64px); place-items: start center; padding: 24px 16px 48px; }
.gate-card { width: min(100%, 32rem); margin-top: clamp(16px, 8vh, 5rem); padding: 24px; }
.eyebrow { margin: 0 0 5px; color: var(--accent); font-size: .72rem; font-weight: 850; letter-spacing: .09em; text-transform: uppercase; }
h1, h2, p { margin-top: 0; }
h1 { margin-bottom: 8px; font-size: clamp(1.7rem, 8vw, 2.5rem); line-height: 1.03; letter-spacing: -.04em; }
h2 { margin-bottom: 0; font-size: 1.15rem; }
.summary { margin-bottom: 0; color: var(--secondary); font-size: .9rem; line-height: 1.4; }
.form-stack { display: grid; gap: 12px; margin-top: 20px; }
label { display: grid; gap: 4px; color: var(--secondary); font-size: .78rem; font-weight: 750; }
input, select, textarea {
  width: 100%;
  min-height: var(--touch);
  border: 1px solid var(--border-strong);
  border-radius: var(--control-radius);
  background: white;
  color: var(--text);
  padding: 0 10px;
  font-size: 16px;
}
/* Native checkboxes keep a compact square, not the generic full-width text-input geometry. */
input[type="checkbox"]:not([data-calendar-weekday]) {
  width: 18px; max-width: 18px; min-height: 18px; height: 18px;
  padding: 0; flex: 0 0 18px; accent-color: var(--accent);
}
.setting-checkbox { display: flex; align-items: center; gap: 7px; min-height: 32px; }
.vl-athlete-setting { width: fit-content; margin: 4px 0; }
#vl-athlete-selection-status:empty { display: none; }
.masterdata-detail-groups { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 8px; }
.masterdata-detail-groups > span { display: inline-flex; gap: 5px; align-items: center; border: 1px solid var(--border); border-radius: 6px; padding: 3px 6px; }
.masterdata-detail-groups button { min-width: 32px; min-height: 32px; padding: 0 5px; }
textarea {
  min-height: 72px;
  padding-block: 9px;
  resize: vertical;
}
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, a:focus-visible, summary:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--accent) 35%, white);
  outline-offset: 2px;
}
.button {
  min-height: var(--touch);
  border: 1px solid transparent;
  border-radius: var(--control-radius);
  padding: 0 14px;
  cursor: pointer;
  font-weight: 800;
}
.button:disabled { cursor: not-allowed; opacity: .5; }
.button--primary { background: var(--accent); color: var(--accent-foreground); }
.button--secondary { border-color: var(--border-strong); background: white; color: var(--secondary); }
.message { margin: 8px 0 0; padding: 9px 10px; border-radius: var(--control-radius); font-size: .84rem; }
.message--error { background: var(--danger-surface); color: var(--danger); }
.message--success { background: #dcfce7; color: #166534; }
/* Highlight only after an attempted form submission, not on fresh forms. */
.ulc-validation-attempted :is(input, select, textarea):invalid {
  border-color: #ca8a04;
  background: #fef9c3;
  box-shadow: 0 0 0 2px rgb(234 179 8 / 18%);
}
.ulc-validation-summary {
  margin: 0 0 10px;
  padding: 9px 11px;
  border: 1px solid #eab308;
  border-radius: var(--control-radius);
  background: #fefce8;
  color: #854d0e;
  font-size: .86rem;
  line-height: 1.4;
}
.app-background-save-status {
  position: fixed;
  right: 12px;
  bottom: calc(72px + env(safe-area-inset-bottom));
  left: 12px;
  z-index: 29;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  width: max-content;
  max-width: min(calc(100% - 24px), 36rem);
  margin: 0 auto;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  color: var(--foreground);
  font-size: .85rem;
  font-weight: 600;
  box-shadow: 0 5px 16px rgb(15 23 42 / 12%);
  pointer-events: none;
}
.app-background-save-status__message { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
.app-background-save-status[data-state="failed"] { pointer-events: auto; }
.app-background-save-return { min-height: 44px; flex: 0 0 auto; padding: 6px 10px; white-space: normal; }
/* F1.2: one save-state visual contract for Stammdaten, Blocks, Plans,
   Documentation and the three attendance views; writer/CAS logic unchanged. */
.app-save-state {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-height: 28px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--muted);
  color: var(--secondary);
  font-size: .75rem;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.app-save-state[hidden] { display: none !important; }
.app-save-state[data-state="dirty"],
.app-save-state[data-state="draft"],
.app-save-state[data-state="offline"] { background: #fef3c7; color: #92400e; }
.app-save-state[data-state="saving"] { background: #dbeafe; color: #1d4ed8; }
.app-save-state[data-state="saved"] { background: #dcfce7; color: #166534; }
.app-save-state[data-state="error"],
.app-save-state[data-state="conflict"] { background: var(--danger-surface); color: var(--danger); }
.app-background-save-status[data-state="failed"] {
  color: #991b1b;
  border-color: #fca5a5;
  background: #fff7f7;
}
.app-background-save-status[hidden] { display: none; }
.app-session-message {
  position: fixed;
  right: 12px;
  bottom: 66px;
  left: 12px;
  z-index: 30;
  width: min(calc(100% - 24px), 52rem);
  margin: 0 auto;
  box-shadow: 0 8px 24px rgb(15 23 42 / 16%);
}
.app-nav {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 25;
  padding: 4px 8px max(4px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
  background: white;
}
.app-nav__primary {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 2px;
}
.app-nav__overflow {
  position: absolute;
  right: 8px;
  bottom: calc(100% + 6px);
  display: grid;
  width: min(320px, calc(100vw - 16px));
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: white;
  box-shadow: 0 12px 36px rgb(15 23 42 / 18%);
}
.app-nav__overflow[hidden], .app-nav__link[hidden], .app-nav__group[hidden] { display: none !important; }
.app-nav__overflow { max-height: min(72dvh, 620px); overflow-y: auto; overscroll-behavior: contain; }
.app-nav__primary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.app-nav__group { min-width:0; padding:4px 0 8px; }
.app-nav__group-title { margin:0; padding:8px 12px 5px; font-size:.76rem; font-weight:800; color:var(--secondary); }
.app-nav__group.is-active .app-nav__group-title { color:var(--ab-brand-primary); }
.app-nav__group-list { display:grid; gap:2px; margin:0 5px 0 14px; padding:0 0 0 9px; border-left:2px solid var(--border-strong); }
.app-nav__group-list .app-nav__link { border-radius:8px; min-height:var(--ab-touch-target); }
.app-nav__overflow-footer { padding-top: 6px; border-top: 1px solid var(--border); }
.app-nav__overflow-footer .app-nav__link { width: 100%; }
.app-nav__more[aria-expanded="true"] { background: var(--ab-brand-soft); color: var(--ab-brand-primary); }
.app-nav__link {
  display: inline-flex;
  min-height: var(--touch);
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--control-radius);
  background: transparent;
  color: #64748b;
  cursor: pointer;
  padding: 4px;
  font-size: .7rem;
  font-weight: 800;
  line-height: 1.15;
}
.app-nav__overflow .app-nav__link {
  justify-content: flex-start;
  min-height: 44px;
  padding-inline: 12px;
  font-size: .8rem;
}
.app-nav__more { font-weight: 900; }
.app-nav__link.is-active { background: var(--ab-brand-soft); color: var(--ab-brand-primary); }
.app-nav__link:disabled { cursor: not-allowed; opacity: .45; }
.content { width: min(100%, 52rem); margin: 0 auto; padding: 12px 12px 86px; }
.app-section[hidden] { display: none !important; }
.hero { padding: 2px 0 12px; }
/* Shared ULC page hierarchy; editor dialogs keep their existing layout. */
.app-section,
.app-section > .hero,
.app-section > .hero > div,
.section-heading > div,
.card { min-width: 0; }
.app-section > .hero h1 {
  margin-bottom: 6px;
  font-size: var(--ab-page-title-size);
  line-height: 1.12;
  letter-spacing: -.03em;
  overflow-wrap: anywhere;
}
.app-section > .hero .summary {
  max-width: 62ch;
  line-height: 1.45;
}
.app-section > .hero .eyebrow { margin-bottom: 4px; }
.section-heading h2,
.section-heading h3 { line-height: 1.2; overflow-wrap: anywhere; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
}
.dashboard-grid { display: grid; gap: 8px; }
/* A10: compact role-sensitive home – visibility remains entirely permission-derived. */
#start .dashboard-grid { align-items: stretch; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
#start .dashboard-grid > .dashboard-card { min-width: 0; min-height: 0; align-content: space-between; padding: 12px; gap: 9px; }
#start .dashboard-grid > .dashboard-card h2 { font-size: .98rem; line-height: 1.24; overflow-wrap: anywhere; }
#start .dashboard-grid .dashboard-card .eyebrow { margin-bottom: 4px; font-size: .67rem; }
#start .dashboard-grid .dashboard-card p:not(.eyebrow) { font-size: .77rem; line-height: 1.38; }
#start .dashboard-grid .dashboard-action { min-width: 0; min-height: 42px; white-space: normal; overflow-wrap: anywhere; font-size: .79rem; line-height: 1.2; }
#start .dashboard-grid .dashboard-card small { overflow-wrap: anywhere; }
@media (max-width: 360px) {
  #start .dashboard-grid { grid-template-columns: minmax(0, 1fr); }
  #start .dashboard-grid > .dashboard-card { padding: 11px; }
}
@media (min-width: 700px) {
  #start .dashboard-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

.dashboard-card { display: grid; gap: 9px; padding: 13px; }
.dashboard-card h2 { margin-bottom: 4px; }
.dashboard-card p:not(.eyebrow) { margin-bottom: 0; color: var(--secondary); font-size: .86rem; line-height: 1.35; }
.dashboard-card--primary { border-color: color-mix(in srgb, var(--accent) 28%, var(--border)); }
.dashboard-action { width: 100%; }
.dashboard-card small { color: #64748b; font-size: .72rem; line-height: 1.3; }
.dashboard-status {
  width: fit-content;
  padding: 6px 10px;
  border-radius: 999px;
  background: var(--muted);
  color: var(--secondary);
  font-size: .74rem;
  font-weight: 800;
}
.masterdata-exchange-actions { margin-top: 0; }
.masterdata-import-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  align-items: end;
  background: rgba(15, 23, 42, .54);
}
.masterdata-import-overlay[hidden] { display: none; }
.masterdata-import-dialog {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  width: min(100%, 52rem);
  max-height: min(92vh, 54rem);
  margin: 0 auto;
  background: var(--card);
  border-radius: 18px 18px 0 0;
  box-shadow: 0 -18px 50px rgba(15, 23, 42, .22);
  overflow: hidden;
}
.masterdata-import-header,
.masterdata-import-footer {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid var(--border);
}
.masterdata-import-footer {
  justify-content: flex-end;
  border-top: 1px solid var(--border);
  border-bottom: 0;
}
.masterdata-import-body {
  overflow: auto;
  padding: 12px;
}
.masterdata-import-notice {
  margin: 0 0 10px;
  font-size: .82rem;
}
.masterdata-import-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 10px;
}
.masterdata-import-summary > div {
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--muted);
}
.masterdata-import-summary strong,
.masterdata-import-summary span {
  display: block;
}
.masterdata-import-summary span { font-size: .7rem; }
.masterdata-import-issues {
  display: grid;
  gap: 6px;
  margin-bottom: 10px;
}
.masterdata-import-issue {
  padding: 8px;
  border-radius: 10px;
  background: var(--muted);
  font-size: .78rem;
}
.masterdata-import-issue[data-level="error"] { font-weight: 800; }
.masterdata-import-rows {
  display: grid;
  gap: 7px;
}
.masterdata-import-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: start;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
}
.masterdata-import-row__main,
.masterdata-import-row__meta {
  display: block;
}
.masterdata-import-row__meta {
  margin-top: 3px;
  font-size: .72rem;
  color: var(--secondary);
}
.masterdata-import-action {
  padding: 4px 7px;
  border-radius: 999px;
  background: var(--muted);
  font-size: .68rem;
  font-weight: 800;
  white-space: nowrap;
}
.masterdata-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  margin-bottom: 10px;
}
.masterdata-tab {
  min-height: var(--touch);
  border: 1px solid var(--border-strong);
  border-radius: var(--control-radius);
  background: white;
  color: var(--secondary);
  cursor: pointer;
  font-weight: 800;
}
[data-masterdata-tab="options"][hidden] { display: none !important; }
.masterdata-tab.is-active {
  border-color: var(--accent);
  background: var(--ab-brand-soft);
  color: var(--accent);
}
.masterdata-panel { display: grid; gap: 10px; }
.masterdata-list { display: grid; }
.masterdata-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 8px;
  align-items: center;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: var(--control-radius);
  background: white;
}
.masterdata-row strong { min-width: 0; font-size: .9rem; }
.masterdata-row span { min-width: 0; color: var(--secondary); font-size: .74rem; line-height: 1.3; }
.masterdata-row__right {
  grid-column: 2;
  grid-row: 1;
  max-width: 48vw;
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.masterdata-row__secondary {
  grid-column: 1 / -1;
  grid-row: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.masterdata-inline-count {
  color: var(--secondary);
  font-size: .78em;
  font-weight: 700;
}
.masterdata-row__actions { grid-column: 2; grid-row: 1 / 3; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; padding: 0; }
.masterdata-form-actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.masterdata-heading-actions { display: flex; align-items: center; gap: 8px; }
.masterdata-icon-action { min-height: 38px; padding: 7px 10px; }
.masterdata-list-hint { margin: -4px 0 8px; }
.masterdata-row--interactive { cursor: pointer; transition: background .15s ease, transform .15s ease; }
.masterdata-row--interactive:hover { background: var(--surface-soft); }
.masterdata-row--interactive:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.masterdata-athlete-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  align-items: end;
  background: rgb(15 23 42 / 48%);
  backdrop-filter: blur(6px);
}
.masterdata-athlete-backdrop[hidden] { display: none; }
.masterdata-athlete-dialog {
  width: min(760px, 100%);
  max-height: min(92vh, 900px);
  margin: 0 auto;
  overflow: auto;
  border-radius: 22px 22px 0 0;
  background: var(--page);
  box-shadow: 0 -18px 50px rgb(15 23 42 / 18%);
}
.masterdata-athlete-header {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  background: rgb(255 255 255 / 96%);
  backdrop-filter: blur(10px);
}
.masterdata-athlete-header h2 { margin: 2px 0 0; }
.masterdata-overlay-close { min-width: 42px; width: 42px; padding-inline: 0; font-size: 1rem; }
.masterdata-athlete-body {
  display: grid;
  gap: 12px;
  padding: 12px 12px max(16px, env(safe-area-inset-bottom));
}
.masterdata-athlete-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}
.masterdata-athlete-note {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--surface-soft);
  white-space: pre-wrap;
}
.masterdata-group-actions { grid-template-columns: minmax(0, 180px); }
.masterdata-trainer-identity-list { margin: 10px 0; }
.masterdata-athlete-contacts { display: grid; gap: 8px; }
.masterdata-athlete-contacts h3 { margin: 0; }
.masterdata-overlay-form { margin: 0; }
.masterdata-athlete-fixed-owner { display: none !important; }
body.masterdata-athlete-overlay-open { overflow: hidden; }

.masterdata-row__action {
  min-height: var(--touch);
  border: 1px solid #fecaca;
  border-radius: 10px;
  background: #fff;
  color: var(--danger);
  padding: 0 8px;
  cursor: pointer;
  font-size: .72rem;
  font-weight: 800;
}
.masterdata-row__action--edit {
  border-color: var(--border-strong);
  color: var(--accent);
}
.masterdata-empty {
  padding: 12px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--control-radius);
  color: #64748b;
  text-align: center;
}
.masterdata-form {
  display: grid;
  gap: 10px;
  margin-top: 4px;
  padding: 12px;
}
.masterdata-form .button { width: 100%; }
.masterdata-form .settings-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
#trainer-form .settings-grid label:last-child,
#athlete-group-form .settings-grid label:last-child {
  grid-column: 1 / -1;
}
#trainer-identity-workspace { display: grid; gap: 12px; }
#trainer-identity-workspace[hidden] { display: none; }
#trainer-user-form,
#trainer-identity-form { display: grid; gap: 10px; }
#trainer-user-form {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}
.kindertraining-week-toolbar,
.registration-week-toolbar {
  display: grid;
  gap: 8px;
  margin-bottom: 10px;
  padding: 10px;
}
.ulc-date-nav {
  display: grid;
  grid-template-columns: var(--ab-touch-target) minmax(0, 1fr) var(--ab-touch-target);
  min-width: 0;
  align-items: center;
  gap: var(--ab-space-1);
}
.ulc-date-nav > button {
  min-width: var(--ab-touch-target);
  min-height: var(--ab-touch-target);
  padding-inline: 0;
  font-size: 1.15rem;
}
.ulc-date-nav > button:not(:nth-child(2)) {
  border: 0;
  border-radius: var(--control-radius);
  background: var(--muted);
  color: var(--text);
  cursor: pointer;
}
.ulc-date-nav > button:nth-child(2) { font-size: .85rem; }
.ulc-week-title { min-width: 0; text-align: center; }
.ulc-week-title strong,
.ulc-week-title small { display: block; }
.ulc-week-title small { margin-top: 2px; color: var(--secondary); font-size: .7rem; }
.ulc-week-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.ulc-week-actions .button { min-height: var(--ab-touch-target); padding: 5px 8px; font-size: .8rem; }
.registration-list { display: grid; gap: 12px; grid-template-columns:minmax(0,1fr) }
.compact-week { display:grid; gap:6px; grid-template-columns:minmax(0,1fr) auto; align-items:center; min-width:0 }
.compact-week > strong,.compact-day,.compact-matrix { grid-column:1/-1 }
.compact-week select { min-width:0; width:100% }
.compact-week > button { padding:7px; font-size:.78rem }
.compact-day { display:grid; grid-template-columns:auto minmax(0,1fr); gap:4px; background:white; align-items:center; border-radius:10px; padding:6px; font-size:.78rem }
.compact-day > :is(input,details),.compact-status + input + small { grid-column:1/-1; overflow-wrap:anywhere; min-width:0 }
.compact-day details { font-size:.7rem; color:#465164 }
.compact-status { display:grid; grid-template-columns:1fr 1.18fr .8fr 32px; gap:3px }
.compact-overlay { width:min(94vw,680px); max-height:90dvh; padding:12px; border:0; border-radius:16px }
.compact-overlay::backdrop { background:rgb(15 23 42 / .52) }
.compact-overlay header { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:8px }
.compact-overlay header button { min-width:44px; min-height:44px }
.compact-matrix { overflow:auto; max-height:68dvh; overscroll-behavior:contain }
.compact-matrix th:first-child { position:sticky; left:0; z-index:1; background:var(--card); min-width:92px }
.compact-matrix button { min-width:40px; min-height:40px }
.compact-day > small { grid-column:1/-1; overflow-wrap:anywhere }
.compact-save:empty { display:none }
.compact-save button { margin-left:6px }
.compact-matrix button[aria-busy="true"] { outline:2px dashed currentColor }
.compact-matrix table { width:100%; font-size:.78rem }
.compact-matrix th { text-align:left; overflow-wrap:anywhere; min-width:64px }
.compact-matrix tr:first-child th { min-width:32px }
[data-rsvp] { border-radius:7px; border:0; color:#293344; background:#e8ebef; padding:3px; font-size:.75rem; font-weight:650 }
button[data-rsvp] { min-height:38px; width:100%; padding:0; min-width:0 }
[data-rsvp="attending"] { background:#bcf0ce; color:#10522c }
[data-rsvp="maybe"] { background:#ffe491; color:#634000 }
[data-rsvp="not_attending"] { background:#ffd0d0; color:#841f2e }
@media(max-width:370px) { .compact-day > strong,.compact-status { grid-column:1/-1 } }
.registration-day { min-width: 0; }
.registration-day > .registration-card { margin-bottom: var(--ab-space-1); }
.registration-day__head {
  display: flex;
  align-items: center;
  min-height: var(--ab-touch-target);
  padding: 0 2px;
}
.registration-day__head strong { font-size: .88rem; }
.registration-day__head span { margin-left: auto; color: var(--secondary); font-size: .72rem; }
.registration-card {
  display: grid;
  gap: 10px;
  padding: 12px;
}
.registration-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.registration-card__head strong { display: block; }
.registration-card__head small {
  display: block;
  margin-top: 2px;
  color: var(--secondary);
}
.registration-current {
  border-radius: 999px;
  padding: 4px 8px;
  background: var(--muted);
  color: var(--secondary);
  font-size: .72rem;
  font-weight: 800;
  white-space: nowrap;
}
.registration-current[data-intention="attending"] {
  background: #dcfce7;
  color: #166534;
}
.registration-current[data-intention="not_attending"] {
  background: #fee2e2;
  color: #991b1b;
}
.registration-current[data-intention="maybe"] {
  background: #fef3c7;
  color: #92400e;
}
.registration-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.registration-action {
  min-height: 44px;
  padding: 6px 4px;
  font-size: .72rem;
}
.registration-action[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--ab-brand-soft);
  color: var(--accent);
}
.registration-action[data-intention="attending"][aria-pressed="true"] {
  border-color: #86efac;
  background: #dcfce7;
  color: #166534;
}
.registration-action[data-intention="not_attending"][aria-pressed="true"] {
  border-color: #fecaca;
  background: #fee2e2;
  color: #991b1b;
}
.registration-action[data-intention="maybe"][aria-pressed="true"] {
  border-color: #fde68a;
  background: #fef3c7;
  color: #92400e;
}
.registration-cancelled {
  color: var(--danger);
  font-weight: 750;
}
.registration-empty {
  padding: 18px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--control-radius);
  color: #64748b;
  text-align: center;
}
.kindertraining-selector .settings-grid {
  grid-template-columns: minmax(0, 1.25fr) minmax(120px, .75fr);
  gap: 8px;
}
.kindertraining-session-card .settings-grid {
  grid-template-columns: minmax(104px, .55fr) minmax(0, 1.45fr);
  gap: 8px;
}
.kindertraining-note-label textarea {
  min-height: 44px;
  height: 44px;
  padding-block: 9px;
}
.kindertraining-selector,
.kindertraining-session-card,
.kindertraining-attendance-card {
  display: grid;
  gap: 10px;
  padding: 12px;
}
.kindertraining-selector { margin-bottom: 10px; }
.kindertraining-selector .button { width: 100%; }
.kindertraining-session { display: grid; gap: 10px; }
.kindertraining-note-label { grid-column: auto; }
.kindertraining-summary {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.kindertraining-summary__item {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 6px 4px;
  border-radius: 10px;
  background: var(--muted);
  text-align: center;
}
.kindertraining-summary__item strong { font-size: 1rem; }
.kindertraining-summary__item span { color: var(--secondary); font-size: .68rem; }
.kindertraining-bulk-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.kindertraining-participants {
  display: grid;
  border: 1px solid var(--border);
  border-radius: var(--ab-radius-card);
  background: var(--card);
}
.kindertraining-participant {
  display: grid;
  gap: var(--ab-space-2);
  padding: var(--ab-space-2);
  min-width: 0;
  overflow-wrap: anywhere;
}
.kindertraining-participant + .kindertraining-participant { border-top: 1px solid var(--border); }
.kindertraining-participant__identity { display: grid; gap: 3px; }
.kindertraining-participant__identity strong { font-size: .9rem; }
.kindertraining-participant__identity span { color: var(--secondary); font-size: .72rem; }
.kindertraining-registration {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 4px;
  border-radius: 999px;
  padding: 3px 7px;
  background: var(--muted);
  color: var(--secondary);
  font-size: .7rem;
  font-weight: 750;
}
.kindertraining-registration[data-intention="attending"] {
  background: #dcfce7;
  color: #166534;
}
.kindertraining-registration[data-intention="not_attending"] {
  background: #fee2e2;
  color: #991b1b;
}
.kindertraining-registration[data-intention="maybe"] {
  background: #fef3c7;
  color: #92400e;
}
.kindertraining-statuses {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.kindertraining-status {
  min-height: 44px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: white;
  color: var(--secondary);
  cursor: pointer;
  padding: 5px 4px;
  font-size: .72rem;
  font-weight: 800;
}
.kindertraining-status[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--ab-brand-soft);
  color: var(--accent);
}
.kindertraining-status[data-status="present"][aria-pressed="true"] {
  border-color: #86efac;
  background: #dcfce7;
  color: #166534;
}
.kindertraining-status[data-status="excused"][aria-pressed="true"] {
  border-color: #fde68a;
  background: #fef3c7;
  color: #92400e;
}
.kindertraining-status[data-status="absent"][aria-pressed="true"] {
  border-color: #fecaca;
  background: #fee2e2;
  color: var(--danger);
}
.kindertraining-empty {
  padding: 18px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--control-radius);
  color: #64748b;
  text-align: center;
}
.kindertraining-save { width: 100%; min-height: 48px; }

.countdown-layout { display: grid; gap: 12px; }
.timer-stage {
  display: grid;
  min-height: min(58vh, 470px);
  align-content: center;
  padding: 24px;
  overflow: hidden;
  text-align: center;
  transition: background .2s ease, color .2s ease, border-color .2s ease;
}
.timer-stage[data-phase="prepare"] { border-color: var(--prepare); background: var(--prepare); color: white; }
.timer-stage[data-phase="work"] { border-color: var(--work); background: var(--work); color: white; }
.timer-stage[data-phase="rest"] { border-color: var(--rest); background: var(--rest); color: white; }
.timer-stage[data-phase="finished"] { border-color: var(--finished); background: var(--finished); color: white; }
.timer-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
  font-size: clamp(.86rem, 4vw, 1rem);
  font-weight: 850;
  letter-spacing: .02em;
}
.timer-value {
  font-variant-numeric: tabular-nums;
  font-size: clamp(5rem, 28vw, 10.5rem);
  font-weight: 900;
  line-height: .9;
  letter-spacing: -.07em;
}
.timer-hint { margin: 22px 0 0; color: currentColor; font-size: .92rem; opacity: .8; }
.timer-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@media (min-width: 620px) {
  .timer-actions { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.timer-stage[data-mode="stopped"] {
  background: var(--muted);
  border-color: var(--border-strong);
  color: var(--text);
}
.timer-actions .button { min-height: 58px; font-size: 1rem; }

/* The training timer occupies the viewport between the real app header and
   bottom navigation. Other app sections retain their normal document scroll. */
body.countdown-screen-active { overflow: hidden; }
body.countdown-screen-active #countdown {
  position: fixed;
  top: var(--countdown-top-inset, 56px);
  bottom: var(--countdown-bottom-inset, 56px);
  left: 0;
  right: 0;
  z-index: 1;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 8px;
  width: min(100%, 52rem);
  min-width: 0;
  margin: 0 auto;
  padding: 8px 12px;
  overflow: hidden;
}
body.countdown-screen-active #countdown > .countdown-hero {
  min-height: 40px;
  padding: 0;
}
body.countdown-screen-active #countdown .countdown-hero .eyebrow { display: none; }
body.countdown-screen-active #countdown .countdown-hero h1 { margin: 0; }
body.countdown-screen-active #countdown .countdown-layout {
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 0;
  gap: 8px;
}
body.countdown-screen-active #countdown .timer-stage {
  min-height: 0;
  height: 100%;
  padding: clamp(8px, 2dvh, 24px);
}
body.countdown-screen-active #countdown .timer-topline {
  margin-bottom: clamp(4px, 1.5dvh, 12px);
  font-size: clamp(.75rem, 3vw, 1rem);
}
body.countdown-screen-active #countdown .timer-value {
  font-size: clamp(3rem, min(22vw, 17dvh), 9rem);
}
body.countdown-screen-active #countdown .timer-hint {
  margin-top: clamp(5px, 1.5dvh, 12px);
  margin-bottom: 0;
  font-size: clamp(.73rem, 2.9vw, .92rem);
}
body.countdown-screen-active #countdown .timer-actions {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 78px), 1fr));
  gap: 6px;
}
body.countdown-screen-active #countdown .timer-actions .button {
  grid-column: auto;
  min-height: clamp(44px, 7dvh, 58px);
  padding: 0 4px;
  font-size: clamp(.8rem, 3.3vw, 1rem);
}
@media (max-height: 520px) {
  body.countdown-screen-active #countdown { gap: 4px; padding-block: 4px; }
  body.countdown-screen-active #countdown .countdown-layout { gap: 4px; }
  body.countdown-screen-active #countdown .timer-topline { margin-bottom: 3px; }
  body.countdown-screen-active #countdown .timer-hint { margin-top: 3px; }
}
@media (max-height: 350px) {
  /* Avoid clipping vital controls at extreme zoom or tiny landscape heights. */
  body.countdown-screen-active { overflow: auto; }
  body.countdown-screen-active #countdown {
    position: static;
    min-height: calc(100dvh - var(--countdown-top-inset, 56px) - var(--countdown-bottom-inset, 56px));
    overflow: visible;
  }
  body.countdown-screen-active #countdown .timer-stage { min-height: 140px; }
}
.button--start { background: #0f172a; color: white; }
.button--pause { border-color: #f59e0b; background: #fef3c7; color: #92400e; }
.button--stop { border-color: #fca5a5; background: #fee2e2; color: #991b1b; }
.button--reset { border-color: var(--border-strong); background: white; color: var(--secondary); }
.utility-grid { display: grid; gap: 12px; }
.utility-card { display: grid; gap: 12px; padding: 16px; }
.countdown-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.countdown-hero__title { min-width: 0; flex: 1 1 auto; }
.countdown-hero h1 { font-size: clamp(1.2rem, 5vw, 1.8rem); overflow-wrap: anywhere; }
.countdown-hero__actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
.countdown-icon-action {
  display: inline-flex;
  width: 40px;
  min-width: 40px;
  height: 40px;
  min-height: 40px;
  padding: 0;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  font-size: 1.25rem;
}
.countdown-settings-dialog {
  box-sizing: border-box;
  width: min(480px, calc(100vw - 24px));
  max-width: 480px;
  max-height: calc(100dvh - 24px);
  margin: auto;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  color: var(--text);
  overflow-y: auto;
  box-shadow: 0 20px 70px rgba(15,23,42,.24);
}
.countdown-settings-dialog::backdrop { background: rgba(15,23,42,.55); }
.countdown-settings-dialog__header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.countdown-settings-dialog__done { width: 100%; min-height: 44px; margin-top: 16px; }
.settings-panel { margin-top: 0; padding: 16px; scroll-margin-top: 80px; }
.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.section-heading > span { color: #64748b; font-size: .8rem; white-space: nowrap; }
.settings-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.toggle-label {
  display: flex;
  min-height: var(--touch);
  align-items: center;
  gap: 10px;
  grid-column: 1 / -1;
  border: 1px solid var(--border);
  border-radius: var(--control-radius);
  padding: 0 12px;
  background: var(--muted);
}
.toggle-label input { width: 20px; min-height: 20px; height: 20px; padding: 0; }
.settings-note { margin: 14px 0 0; color: #64748b; font-size: .78rem; line-height: 1.45; }
.settings-panel.is-locked { opacity: .68; }
@media (max-width: 480px) {
  .settings-grid { grid-template-columns: 1fr; }
  .countdown-hero { align-items: center; flex-direction: row; }
  .masterdata-form .settings-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .masterdata-overlay-form .settings-grid { grid-template-columns: 1fr; }
  .masterdata-athlete-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .masterdata-athlete-actions .button { min-height: 42px; padding: 8px 9px; font-size: .82rem; }
  .masterdata-icon-action__label { display: none; }
  .masterdata-icon-action { min-width: 40px; width: 40px; padding-inline: 0; font-size: 1.1rem; }
  .kindertraining-selector .settings-grid {
    grid-template-columns: minmax(0, 1.25fr) minmax(120px, .75fr);
  }
  .kindertraining-session-card .settings-grid {
    grid-template-columns: minmax(104px, .55fr) minmax(0, 1.45fr);
  }
  .toggle-label { grid-column: auto; }
  .timer-actions { grid-template-columns: 1fr 1fr; }
  .button--start { grid-column: 1 / -1; }
  .timer-stage { min-height: 48vh; }
}
@media (max-width: 359px) {
  .masterdata-row { grid-template-columns: 1fr; }
  .masterdata-row__actions {
    grid-column: 1;
    grid-row: auto;
    justify-content: flex-start;
    padding-top: 4px;
  }
  .masterdata-form .settings-grid,
  .registration-selector,
  .kindertraining-selector .settings-grid,
  .kindertraining-session-card .settings-grid {
    grid-template-columns: 1fr;
  }
  #trainer-form .settings-grid label:last-child,
  #athlete-group-form .settings-grid label:last-child {
    grid-column: auto;
  }
}
@media (min-width: 640px) {
  .app-header { padding-inline: 20px; }
  .gate-card { padding: 28px; }
  .content { padding-inline: 20px; }
  .dashboard-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .settings-panel { padding: 20px; }
}
${ULC_LINZ_DEFERRED_CSS_MARKERS.catalog}
${ULC_LINZ_DEFERRED_CSS_MARKERS.training}
${ULC_TRAINING_PAGE_HEADER_CSS}
${ULC_NETWORK_STATUS_CSS}
${ULC_START_HELP_CSS}
${ULC_HELP_CENTER_CSS}
${ULC_VIDEOLAB_CSS}
${ULC_VIDEOLAB_CATALOG_CSS}
${ULC_AP15_ADMIN_CSS}
${ULC_ROLE_PROFILE_CSS}

.kindertraining-week {
  display: grid;
  gap: 10px;
}

.kindertraining-week-savebar {
  position: sticky;
  top: 6px;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 9px;
}

.kindertraining-week-savebar > div { min-width: 0; }
.kindertraining-week-savebar small {
  display: block;
  margin-top: 2px;
  color: var(--secondary);
  font-size: .7rem;
}

.kindertraining-week-savebar .button {
  flex: 0 0 auto;
}

.kindertraining-week-days {
  display: grid;
  gap: 8px;
}

.kindertraining-week-day {
  overflow: hidden;
  padding: 0;
}

.kindertraining-day-toggle {
  width: 100%;
  display: grid;
  grid-template-columns: 14px minmax(92px, .7fr) minmax(0, 1.8fr);
  align-items: center;
  gap: 8px;
  border: 0;
  background: white;
  color: inherit;
  padding: 11px 12px;
  text-align: left;
  cursor: pointer;
}

.kindertraining-day-title strong,
.kindertraining-day-title small {
  display: block;
}

.kindertraining-day-title small {
  margin-top: 2px;
  color: var(--secondary);
  font-size: .7rem;
}

.kindertraining-day-registration-summary {
  min-width: 0;
  color: var(--secondary);
  font-size: .72rem;
  line-height: 1.35;
}

.kindertraining-day-details {
  display: grid;
  gap: 10px;
  padding: 0 12px 12px;
  border-top: 1px solid var(--border);
}

.kindertraining-day-details > :first-child {
  margin-top: 10px;
}

.kindertraining-day-session-controls {
  display: grid;
  grid-template-columns: minmax(100px, .6fr) minmax(0, 1.4fr);
  gap: 8px;
}

.kindertraining-day-session-controls label {
  display: grid;
  gap: 4px;
  color: var(--secondary);
  font-size: .72rem;
  font-weight: 700;
}

.kindertraining-day-session-controls input,
.kindertraining-day-session-controls select {
  width: 100%;
}

.kindertraining-week-empty {
  padding: 18px;
  color: var(--secondary);
  text-align: center;
}

@media (max-width: 560px) {
  .kindertraining-day-toggle {
    grid-template-columns: 14px minmax(80px, .8fr) minmax(0, 1.8fr);
  }

  .kindertraining-day-registration-summary {
    font-size: .67rem;
  }

  .kindertraining-day-session-controls {
    grid-template-columns: 1fr;
  }

  .kindertraining-week-savebar {
    align-items: stretch;
  }

  .kindertraining-week-savebar .button {
    min-width: 108px;
  }
}

/* Mobile editor surfaces: shared geometry without changing form actions or handlers. */
@media (max-width: 480px) {
  .masterdata-athlete-backdrop,
  .masterdata-import-overlay { align-items: stretch; }
  .masterdata-athlete-dialog,
  .masterdata-import-dialog {
    width: 100%;
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
  }
  .masterdata-import-body,
  .masterdata-athlete-body,
  .masterdata-overlay-form,
  .masterdata-form .settings-grid > * { min-width: 0; }
  .masterdata-import-body { min-height: 0; }
  .masterdata-athlete-header,
  .masterdata-import-header {
    padding: max(10px, env(safe-area-inset-top)) 12px 10px;
  }
  .masterdata-athlete-header > div:first-child,
  .masterdata-import-header > div:first-child { min-width: 0; }
  .masterdata-athlete-header h2 { overflow-wrap: anywhere; line-height: 1.2; }
  .masterdata-overlay-close {
    flex: 0 0 44px;
    min-width: 44px;
    width: 44px;
    min-height: 44px;
  }
  .masterdata-import-footer {
    padding-bottom: max(12px, env(safe-area-inset-bottom));
  }
  .kindertraining-week-savebar {
    top: max(6px, env(safe-area-inset-top));
  }
}
/* Compact list layout: keep secondary data readable instead of clipping it. */
@media (max-width: 480px) {
  .masterdata-row { min-width: 0; padding: 9px 10px; }
  .masterdata-row__right { max-width: min(40vw, 170px); }
  .masterdata-row__secondary {
    white-space: normal;
    overflow-wrap: anywhere;
    text-overflow: clip;
  }
  .registration-card { gap: 8px; padding: 10px; }
  .registration-card__head > * { min-width: 0; }
  .registration-card__head strong { overflow-wrap: anywhere; }
  .kindertraining-statuses {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .kindertraining-status {
    min-width: 0;
    min-height: var(--touch);
    overflow-wrap: anywhere;
  }
}
@media (max-width: 380px) {
  .kindertraining-day-toggle {
    grid-template-columns: minmax(0, 1fr) auto;
    min-height: var(--touch);
  }
  .kindertraining-day-title { grid-column: 1; grid-row: 1; min-width: 0; }
  .kindertraining-day-marker { grid-column: 2; grid-row: 1; }
  .kindertraining-day-registration-summary {
    grid-column: 1 / -1;
    grid-row: 2;
    overflow-wrap: anywhere;
  }
}

.kindertraining-week-day--unavailable {
  display: grid;
  gap: 3px;
  padding: 12px;
  border-style: dashed;
}
.kindertraining-week-day--unavailable small { color: var(--secondary); }
/* A02.2: compact, keyboard-accessible colleague proxy registration dialog. */
 .registration-note-editor { display: grid; min-width: 0; gap: 6px; margin-top: 8px; }
.registration-note-editor label { display: grid; min-width: 0; gap: 5px; }
.registration-note-editor input { width: 100%; min-width: 0; box-sizing: border-box; min-height: 44px; }
.registration-note-editor .button { justify-self: start; min-height: 40px; }
.registration-note-editor small { color: var(--secondary); font-size: .74rem; }

.registration-proxy-dialog {
  box-sizing: border-box; width: min(460px, calc(100vw - 24px));
  max-width: 460px; max-height: calc(100dvh - 24px);
  margin: auto; padding: 14px; border: 1px solid var(--border);
  border-radius: var(--radius); background: var(--card); color: var(--text);
  overflow-y: auto; box-shadow: 0 20px 70px rgba(15,23,42,.24);
}
.registration-proxy-dialog::backdrop { background: rgba(15,23,42,.55); }
.registration-proxy-header { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
.registration-proxy-header h2 { min-width: 0; margin: 0; font-size: 1.1rem; }
.registration-proxy-header .button { width: 40px; min-width: 40px; min-height: 40px; padding: 0; }
.registration-proxy-athlete-label { display: grid; gap: 5px; margin-top: 14px; }
.registration-proxy-athlete-label select { width: 100%; min-width: 0; min-height: 44px; }
.registration-proxy-note-label { display: grid; gap: 5px; margin-top: 12px; }
.registration-proxy-note-label input { width: 100%; min-width: 0; box-sizing: border-box; min-height: 44px; }
#registration-proxy-note-save { margin-top: 7px; min-height: 40px; }
#registration-proxy-actions { margin-top: 12px; }
#registration-proxy-actions .button { min-height: 44px; }
.registration-proxy-hint { display: block; margin-top: 12px; color: var(--secondary); line-height: 1.4; }
.registration-proxy-open { justify-self: start; min-height: 40px; }

/* A02: trainer's read-only preregistration matrix; scroll within the card,
   never widen the entire page. Preserves the accepted day-by-day roll call. */
.kindertraining-matrix-togglebar { display: flex; min-width: 0; }
.kindertraining-matrix-togglebar .button { min-height: var(--touch); }
.kindertraining-registration-matrix { min-width: 0; max-width: 100%; padding: 10px; overflow: hidden; }
.kindertraining-registration-matrix__heading { display: grid; gap: 3px; margin-bottom: 10px; }
.kindertraining-registration-matrix__heading small,
.kindertraining-registration-matrix__legend { color: var(--secondary); font-size: .76rem; }
.kindertraining-registration-matrix__scroll { width: 100%; max-width: 100%; overflow-x: auto; overscroll-behavior-x: contain; }
.kindertraining-registration-matrix__scroll:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.kindertraining-registration-matrix__table { width: 100%; min-width: 600px; border-spacing: 0; border-collapse: separate; font-size: .78rem; }
.kindertraining-registration-matrix__table th,
.kindertraining-registration-matrix__table td { border-bottom: 1px solid var(--border); padding: 8px 6px; text-align: center; }
.kindertraining-registration-matrix__table th:first-child,
.kindertraining-registration-matrix__table td:first-child {
  position: sticky; left: 0; z-index: 1; background: var(--card);
  min-width: 132px; max-width: 180px; text-align: left; overflow-wrap: anywhere;
}
.kindertraining-registration-matrix__table thead th:first-child { z-index: 2; }
.kindertraining-registration-matrix__table td[data-intention="attending"] { color: #166534; background: #dcfce7; font-weight: 700; }
.kindertraining-registration-matrix__table td[data-intention="maybe"] { color: #92400e; background: #fef3c7; font-weight: 700; }
.kindertraining-registration-matrix__table td[data-intention="not_attending"] { color: #991b1b; background: #fee2e2; font-weight: 700; }
.kindertraining-registration-matrix__table td[data-intention="unknown"] { color: var(--secondary); }
.kindertraining-registration-matrix__table tfoot th,
.kindertraining-registration-matrix__table tfoot td { font-weight: 700; border-top: 1px solid var(--border); }
.kindertraining-registration-matrix__legend { display: block; margin-top: 8px; line-height: 1.4; }

/* Keep functional page controls visible without repetitive hero descriptions. */
.app-section[data-app-section]:not([data-app-section="home"]) > .hero .summary { display: none; }
.masterdata-inactive-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: .76rem;
  color: var(--secondary);
  white-space: nowrap;
}
.masterdata-inactive-toggle input { width: 18px; height: 18px; margin: 0; }
.masterdata-heading-actions { flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 480px) {
  .masterdata-list-heading > div:first-child { min-width: 0; }
  .masterdata-heading-actions { gap: 6px; }
}

/* Uniform compact create action: semantic name remains available to assistive tech. */
.masterdata-icon-action {
  min-width: 42px;
  width: 42px;
  min-height: var(--touch);
  padding: 0;
  justify-content: center;
  font-size: 1.18rem;
}
.masterdata-icon-action__label { display: none; }

${ULC_LINZ_DEFERRED_CSS_MARKERS.users}

/* Athletes: multi-field create is one overlay, not a sequence of forms. */
.athlete-create-extras { margin: 16px 0 4px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; min-width: 0; }
.athlete-create-extras legend { padding: 0 6px; font-size: .92rem; font-weight: 750; }
.athlete-create-contacts-head { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin: 16px 0 8px; }
.athlete-create-contacts-head button { min-height: 44px; }
.athlete-create-contacts { display: grid; gap: 10px; }
.athlete-create-contact { min-width: 0; padding: 10px; border: 1px solid var(--border); border-radius: 10px; }
.athlete-create-contact legend { font-size: .82rem; }
.athlete-create-contact > button { min-height: 44px; margin-top: 10px; }
/* Attendance group choices are an anchored overlay like "Mehr", not another page. */
.app-nav__attendance-menu {
  position: absolute; left: 8px; bottom: calc(100% + 6px);
  display: grid; gap: 4px; width: min(320px, calc(100vw - 16px));
  max-height: min(72dvh, 520px); overflow-y: auto; overscroll-behavior: contain;
  padding: 8px; border: 1px solid var(--border); border-radius: 14px;
  background: white; box-shadow: 0 12px 36px rgb(15 23 42 / 18%);
}
.app-nav__attendance-menu[hidden], .app-nav__attendance-item[hidden] { display: none !important; }
.app-nav__attendance-item {
  display: grid; gap: 0; width: 100%; min-height: 44px; padding: 9px 12px;
  border: 0; border-radius: 10px; background: transparent; color: var(--text);
  font: inherit; text-align: left; cursor: pointer;
}
.app-nav__attendance-item strong { font-size: .86rem; }
.app-nav__attendance-item:not(:disabled):hover,
.app-nav__attendance-item:not(:disabled):focus-visible { background: var(--muted); }
.app-nav__attendance-item--pending { opacity: .55; cursor: default; }
.app-category-shortcut {
  flex:0 0 42px; width:42px; height:42px; min-height:42px; padding:0;
  border:1px solid var(--border); border-radius:9px; background:var(--card);
  color:var(--text); font-size:1.1rem; cursor:pointer;
}
.app-category-shortcut[hidden] { display:none !important; }
.app-category-shortcut:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.kindertraining-head { display:flex; align-items:center; justify-content:space-between; gap:7px; min-width:0; margin:0 0 8px; }
.kindertraining-head h1 { margin:0; font-size:1.45rem; line-height:1.25; }
.kindertraining-week-toolbar > label { font-size:.76rem; }
.kindertraining-week-toolbar select { min-height:var(--ab-touch-target); min-width:0; max-width:100%; }
@media (max-width:375px) { .kindertraining-week-actions button { font-size:.75rem; padding:4px 6px; } }

#app-nav-attendance[aria-expanded="true"] { background: var(--ab-brand-soft); color: var(--ab-brand-primary); }
${ULC_LINZ_DEFERRED_CSS_MARKERS.youth}
${ULC_YOUTH_CATEGORY_CSS}
${ULC_REGISTRATION_CALENDAR_CSS}
${ULC_ENVIRONMENT_CSS}
${ULC_DIALOG_CSS}
${ULC_PAGE_LAYOUT_CSS}
${ULC_LIST_INTERACTION_CSS}`;
// Historical unversioned /app.css always preserves every rule in the original order.
export const ULC_LINZ_APP_CSS = (
  Object.keys(ULC_LINZ_DEFERRED_CSS) as Array<keyof typeof ULC_LINZ_DEFERRED_CSS>
).reduce((css, key) => css.replace(
  ULC_LINZ_DEFERRED_CSS_MARKERS[key], ULC_LINZ_DEFERRED_CSS[key]),
  ULC_LINZ_APP_CORE_CSS,
);
// A separate immutable fingerprint per CSS area avoids re-downloading unrelated views.
/**
 * The original complete /app.css must remain byte-identical to pre-B06 CSS.
 * The old shared mobile page-header override appeared AFTER catalog and
 * training CSS. Repeat that tiny override at each lazy chunk's end so
 * previously accepted phone layouts do not change with async load order.
 */
export const ULC_LINZ_DEFERRED_CSS_CHUNKS = Object.freeze({
  ...ULC_LINZ_DEFERRED_CSS,
  catalog: ULC_LINZ_DEFERRED_CSS.catalog + "\n" + ULC_TRAINING_PAGE_HEADER_CSS,
  training: ULC_LINZ_DEFERRED_CSS.training + "\n" + ULC_TRAINING_PAGE_HEADER_CSS,
});
export const ULC_LINZ_DEFERRED_CSS_ASSETS = Object.freeze({
  catalog: "/assets/ulc-css-catalog-" + ulcStaticAssetFingerprint(ULC_LINZ_DEFERRED_CSS_CHUNKS.catalog) + ".css",
  training: "/assets/ulc-css-training-" + ulcStaticAssetFingerprint(ULC_LINZ_DEFERRED_CSS_CHUNKS.training) + ".css",
  users: "/assets/ulc-css-users-" + ulcStaticAssetFingerprint(ULC_LINZ_DEFERRED_CSS_CHUNKS.users) + ".css",
  youth: "/assets/ulc-css-youth-" + ulcStaticAssetFingerprint(ULC_LINZ_DEFERRED_CSS_CHUNKS.youth) + ".css",
});
export const ULC_LINZ_APP_SCRIPT = `${ULC_PERFORMANCE_SCRIPT}
${ULC_LIST_INTERACTION_SCRIPT}
const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";
const PREPARATION_SECONDS = 3;

// B06: keep feature CSS off the login/home critical path, without blocking navigation.
const ulcDeferredStylePaths = ${JSON.stringify(ULC_LINZ_DEFERRED_CSS_ASSETS)};
const ulcDeferredStyleSections = Object.freeze({
  "masterdata": ["catalog"],
  "exercise-catalog": ["catalog"],
  "training-blocks": ["catalog", "training"],
  "training-plans": ["catalog", "training"],
  "training-documentation": ["catalog", "training"],
  "users": ["users"],
  "u12": ["youth"],
  "u14": ["youth"],
  "kids": ["youth"],
});
const ulcDeferredStyles = new Map();
const ulcLoadedStyles = new Set();
function ulcLoadStylesheet(key, href) {
  const existing = ulcDeferredStyles.get(key);
  if (existing) return existing;
  const promise = new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.addEventListener("load", () => {
      ulcLoadedStyles.add(key);
      resolve();
    }, { once: true });
    link.addEventListener("error", () => {
      link.remove();
      ulcDeferredStyles.delete(key);
      reject(new Error("View stylesheet unavailable"));
    }, { once: true });
    document.head.appendChild(link);
  });
  ulcDeferredStyles.set(key, promise);
  return promise;
}
function ulcPrepareViewStyles(section) {
  const keys = ulcDeferredStyleSections[section] || [];
  const target = document.querySelector('[data-app-section="' + section + '"]');
  if (!keys.length || ulcLoadedStyles.has("fallback") ||
      keys.every(key => ulcLoadedStyles.has(key))) {
    // A previous double network failure may have left this view pending.
    target?.removeAttribute("data-css-pending");
    return;
  }
  target?.setAttribute("data-css-pending", "true");
  void Promise.all(keys.map(key => ulcLoadStylesheet(key, ulcDeferredStylePaths[key])))
    .catch(() => ulcLoadStylesheet("fallback", "/app.css"))
    .then(() => {
      target?.removeAttribute("data-css-pending");
    }, () => {
      showMessage(elements.appSessionMessage,
        "Die Darstellung konnte nicht geladen werden. Bitte Netzwerk prüfen und erneut versuchen.");
    });
}

function ulcWarmViewStyles(section) {
  const keys = ulcDeferredStyleSections[section] || [];
  if (ulcLoadedStyles.has("fallback")) return;
  for (const key of keys) {
    if (ulcLoadedStyles.has(key)) continue;
    // The existing loader owns deduplication and clears failed requests.
    // Speculative failure stays quiet; real navigation owns retry/fallback.
    void ulcLoadStylesheet(key, ulcDeferredStylePaths[key]).catch(() => {});
  }
}

const elements = {
  loginView: document.querySelector("#login-view"),
  passwordView: document.querySelector("#password-view"),
  appView: document.querySelector("#app-view"),
  appNavPrimary: document.querySelector("#app-nav-primary"),
  appNavAttendance: document.querySelector("#app-nav-attendance"),
  appNavAttendanceMenu: document.querySelector("#app-nav-attendance-menu"),
  appNavMore: document.querySelector("#app-nav-more"),
  appNavOverflow: document.querySelector("#app-nav-overflow"),
  loginForm: document.querySelector("#login-form"),
  loginUsername: document.querySelector("#login-username"),
  loginPassword: document.querySelector("#login-password"),
  loginMessage: document.querySelector("#login-message"),
  passwordForm: document.querySelector("#password-form"),
  currentPassword: document.querySelector("#current-password"),
  newPassword: document.querySelector("#new-password"),
  confirmPassword: document.querySelector("#confirm-password"),
  passwordMessage: document.querySelector("#password-message"),
  passwordSignOut: document.querySelector("#password-sign-out"),
  appSignOut: document.querySelector("#app-sign-out"),
  headerSignOut: document.querySelector("#app-header-sign-out"),
  appSessionMessage: document.querySelector("#app-session-message"),
  backgroundSaveStatus: document.querySelector("#app-background-save-status"),
  backgroundSaveMessage: document.querySelector("#app-background-save-message"),
  backgroundSaveReturn: document.querySelector("#app-background-save-return"),
  welcomeEyebrow: document.querySelector("#welcome-eyebrow"),
  appMessage: document.querySelector("#app-message"),
  countdownQuickAction: document.querySelector("#countdown-quick-action"),
  countdownAccessLabel: document.querySelector("#countdown-access-label"),
  masterdataQuickAction: document.querySelector("#masterdata-quick-action"),
  masterdataAccessLabel: document.querySelector("#masterdata-access-label"),
  userAdminDashboard: document.querySelector("#user-admin-dashboard"),
  registrationDashboard: document.querySelector("#registration-dashboard"),
  registrationQuickAction: document.querySelector("#registration-quick-action"),
  registrationAccessLabel: document.querySelector("#registration-access-label"),
  registrationMessage: document.querySelector("#registration-message"),
  registrationSuccess: document.querySelector("#registration-success"),
  registrationWeekPrev: document.querySelector("#registration-week-prev"),
  registrationWeekNext: document.querySelector("#registration-week-next"),
  registrationWeekCurrent: document.querySelector("#registration-week-current"),
  registrationWeekLabel: document.querySelector("#registration-week-label"),
  registrationReload: document.querySelector("#registration-reload"),
  registrationList: document.querySelector("#registration-list"),
  registrationProxyDialog: document.querySelector("#registration-proxy-dialog"),
  registrationProxyClose: document.querySelector("#registration-proxy-close"),
  registrationProxyContext: document.querySelector("#registration-proxy-context"),
  registrationProxyError: document.querySelector("#registration-proxy-error"),
  registrationProxyAthlete: document.querySelector("#registration-proxy-athlete"),
  registrationProxyCurrent: document.querySelector("#registration-proxy-current"),
  registrationProxyNote: document.querySelector("#registration-proxy-note"),
  registrationProxyNoteSave: document.querySelector("#registration-proxy-note-save"),
  registrationProxyActions: document.querySelector("#registration-proxy-actions"),
  kindertrainingQuickAction: document.querySelector("#kindertraining-quick-action"),
  kindertrainingAccessLabel: document.querySelector("#kindertraining-access-label"),
  kindertrainingMessage: document.querySelector("#kindertraining-message"),
  kindertrainingSuccess: document.querySelector("#kindertraining-success"),
  kindertrainingGroup: document.querySelector("#kindertraining-group"),
  kindertrainingWeekPrev: document.querySelector("#kindertraining-week-prev"),
  kindertrainingWeekNext: document.querySelector("#kindertraining-week-next"),
  kindertrainingWeekCurrent: document.querySelector("#kindertraining-week-current"),
  kindertrainingWeekReload: document.querySelector("#kindertraining-week-reload"),
  kindertrainingWeekLabel: document.querySelector("#kindertraining-week-label"),
  kindertrainingWeek: document.querySelector("#kindertraining-week"),
  kindertrainingWeekState: document.querySelector("#kindertraining-week-state"),
  kindertrainingWeekDays: document.querySelector("#kindertraining-week-days"),
  kindertrainingMatrixToggle: document.querySelector("#kindertraining-matrix-toggle"),
  kindertrainingRegistrationMatrix: document.querySelector("#kindertraining-registration-matrix"),
  kindertrainingRegistrationMatrixScroll: document.querySelector("#kindertraining-registration-matrix-scroll"),
  kindertrainingWeekSave: document.querySelector("#kindertraining-week-save"),
  kindertrainingDate: document.querySelector("#kindertraining-date"),
  kindertrainingLoad: document.querySelector("#kindertraining-load"),
  kindertrainingSession: document.querySelector("#kindertraining-session"),
  kindertrainingTitle: document.querySelector("#kindertraining-title"),
  kindertrainingMode: document.querySelector("#kindertraining-mode"),
  kindertrainingSaveState: document.querySelector("#kindertraining-save-state"),
  kindertrainingState: document.querySelector("#kindertraining-state"),
  kindertrainingNote: document.querySelector("#kindertraining-note"),
  kindertrainingCount: document.querySelector("#kindertraining-count"),
  kindertrainingSummary: document.querySelector("#kindertraining-summary"),
  kindertrainingAllPresent: document.querySelector("#kindertraining-all-present"),
  kindertrainingAllOpen: document.querySelector("#kindertraining-all-open"),
  kindertrainingParticipants: document.querySelector("#kindertraining-participants"),
  kindertrainingSave: document.querySelector("#kindertraining-save"),
  masterdataMessage: document.querySelector("#masterdata-message"),
  masterdataSuccess: document.querySelector("#masterdata-success"),
  masterdataImportFile: document.querySelector("#masterdata-import-file"),
  masterdataActionsDialog: document.querySelector("#masterdata-actions-dialog"),
  masterdataActionsOpen: document.querySelector("#masterdata-actions-open"),
  masterdataActionsClose: document.querySelector("#masterdata-actions-close"),
  masterdataImportOpen: document.querySelector("#masterdata-import-open"),
  masterdataImportPreview: document.querySelector("#masterdata-import-preview"),
  masterdataImportClose: document.querySelector("#masterdata-import-close"),
  masterdataImportNotice: document.querySelector("#masterdata-import-notice"),
  masterdataImportSummary: document.querySelector("#masterdata-import-summary"),
  masterdataImportIssues: document.querySelector("#masterdata-import-issues"),
  masterdataImportRows: document.querySelector("#masterdata-import-rows"),
  masterdataImportApply: document.querySelector("#masterdata-import-apply"),
  masterdataImportLog: document.querySelector("#masterdata-import-log"),
  masterdataTemplate: document.querySelector("#masterdata-template"),
  masterdataExport: document.querySelector("#masterdata-export"),
  athleteList: document.querySelector("#athlete-list"),
  athleteShowInactive: document.querySelector("#athlete-show-inactive"),
  athleteInactiveCount: document.querySelector("#athlete-inactive-count"),
  trainerShowInactive: document.querySelector("#trainer-show-inactive"),
  groupShowInactive: document.querySelector("#group-show-inactive"),
  athleteNew: document.querySelector("#athlete-new"),
  athleteOverlay: document.querySelector("#athlete-overlay"),
  athleteOverlayClose: document.querySelector("#athlete-overlay-close"),
  athleteOverlayTitle: document.querySelector("#athlete-overlay-title"),
  athleteOverlayMeta: document.querySelector("#athlete-overlay-meta"),
  athleteDetail: document.querySelector("#athlete-detail"),
  athleteDetailNotes: document.querySelector("#athlete-detail-notes"),
  athleteDetailEdit: document.querySelector("#athlete-detail-edit"),
  athleteDetailContactNew: document.querySelector("#athlete-detail-contact-new"),
  athleteDetailGroupNew: document.querySelector("#athlete-detail-group-new"),
  athleteDetailUser: document.querySelector("#athlete-detail-user"),
  athleteDetailDeactivate: document.querySelector("#athlete-detail-deactivate"),
  athleteDetailReactivate: document.querySelector("#athlete-detail-reactivate"),
  athleteUserForm: document.querySelector("#athlete-user-form"),
  athleteUserMessage: document.querySelector("#athlete-user-message"),
  athleteUserSuccess: document.querySelector("#athlete-user-success"),
  athleteUserUsername: document.querySelector("#athlete-user-username"),
  athleteUserDisplayName: document.querySelector("#athlete-user-display-name"),
  athleteUserEmail: document.querySelector("#athlete-user-email"),
  athleteUserPassword: document.querySelector("#athlete-user-password"),
  athleteUserCancel: document.querySelector("#athlete-user-cancel"),
  trainerList: document.querySelector("#trainer-list"),
  trainerNew: document.querySelector("#trainer-new"),
  trainerOverlay: document.querySelector("#trainer-overlay"),
  trainerOverlayClose: document.querySelector("#trainer-overlay-close"),
  trainerOverlayTitle: document.querySelector("#trainer-overlay-title"),
  trainerOverlayMeta: document.querySelector("#trainer-overlay-meta"),
  trainerDetail: document.querySelector("#trainer-detail"),
  trainerDetailNotes: document.querySelector("#trainer-detail-notes"),
  trainerDetailEdit: document.querySelector("#trainer-detail-edit"),
  trainerDetailGroup: document.querySelector("#trainer-detail-group"),
  trainerDetailUser: document.querySelector("#trainer-detail-user"),
  trainerDetailDeactivate: document.querySelector("#trainer-detail-deactivate"),
  trainerDetailReactivate: document.querySelector("#trainer-detail-reactivate"),
  groupList: document.querySelector("#group-list"),
  groupNew: document.querySelector("#group-new"),
  groupOverlay: document.querySelector("#group-overlay"),
  groupOverlayClose: document.querySelector("#group-overlay-close"),
  groupOverlayTitle: document.querySelector("#group-overlay-title"),
  groupOverlayMeta: document.querySelector("#group-overlay-meta"),
  groupDetail: document.querySelector("#group-detail"),
  groupDetailDescription: document.querySelector("#group-detail-description"),
  groupDetailEdit: document.querySelector("#group-detail-edit"),
  athleteCount: document.querySelector("#athlete-count"),
  trainerCount: document.querySelector("#trainer-count"),
  groupCount: document.querySelector("#group-count"),
  athleteForm: document.querySelector("#athlete-form"),
  athleteFirstName: document.querySelector("#athlete-first-name"),
  athleteLastName: document.querySelector("#athlete-last-name"),
  athleteBirthYear: document.querySelector("#athlete-birth-year"),
  athleteNotes: document.querySelector("#athlete-notes"),
  athleteCreateExtras: document.querySelector("#athlete-create-extras"),
  athleteCreateGroup: document.querySelector("#athlete-create-group"),
  athleteCreateStartedOn: document.querySelector("#athlete-create-started-on"),
  athleteCreateContactAdd: document.querySelector("#athlete-create-contact-add"),
  athleteCreateContacts: document.querySelector("#athlete-create-contacts"),
  athleteCreateMessage: document.querySelector("#athlete-create-message"),
  athleteFormTitle: document.querySelector("#athlete-form-title"),
  athleteSubmitButton: document.querySelector("#athlete-submit-button"),
  athleteEditCancel: document.querySelector("#athlete-edit-cancel"),
  athleteContactList: document.querySelector("#athlete-contact-list"),
  athleteContactForm: document.querySelector("#athlete-contact-form"),
  athleteContactAthlete: document.querySelector("#athlete-contact-athlete"),
  athleteContactName: document.querySelector("#athlete-contact-name"),
  athleteContactRelationship: document.querySelector("#athlete-contact-relationship"),
  athleteContactPhone: document.querySelector("#athlete-contact-phone"),
  athleteContactEmergency: document.querySelector("#athlete-contact-emergency"),
  athleteContactPriority: document.querySelector("#athlete-contact-priority"),
  athleteContactNotes: document.querySelector("#athlete-contact-notes"),
  athleteContactFormTitle: document.querySelector("#athlete-contact-form-title"),
  athleteContactSubmitButton: document.querySelector("#athlete-contact-submit-button"),
  athleteContactEditCancel: document.querySelector("#athlete-contact-edit-cancel"),
  trainerForm: document.querySelector("#trainer-form"),
  trainerCreateGroup: document.querySelector("#trainer-create-group"),
  trainerCreateGroupField: document.querySelector("#trainer-create-group-field"),
  trainerFirstName: document.querySelector("#trainer-first-name"),
  trainerLastName: document.querySelector("#trainer-last-name"),
  trainerPhone: document.querySelector("#trainer-phone"),
  trainerEmail: document.querySelector("#trainer-email"),
  trainerNotes: document.querySelector("#trainer-notes"),
  trainerFormTitle: document.querySelector("#trainer-form-title"),
  trainerSubmitButton: document.querySelector("#trainer-submit-button"),
  trainerEditCancel: document.querySelector("#trainer-edit-cancel"),
  groupForm: document.querySelector("#group-form"),
  groupName: document.querySelector("#group-name"),
  groupShortName: document.querySelector("#group-short-name"),
  groupDescription: document.querySelector("#group-description"),
  groupAttendanceMode: document.querySelector("#group-attendance-mode"),
  groupSortOrder: document.querySelector("#group-sort-order"),
  groupFormTitle: document.querySelector("#group-form-title"),
  groupSubmitButton: document.querySelector("#group-submit-button"),
  groupEditCancel: document.querySelector("#group-edit-cancel"),
  athleteGroupForm: document.querySelector("#athlete-group-form"),
  athleteGroupAthlete: document.querySelector("#athlete-group-athlete"),
  athleteGroupGroup: document.querySelector("#athlete-group-group"),
  athleteGroupStartedOn: document.querySelector("#athlete-group-started-on"),
  athleteGroupCancel: document.querySelector("#athlete-group-cancel"),
  trainerGroupForm: document.querySelector("#trainer-group-form"),
  trainerGroupTrainer: document.querySelector("#trainer-group-trainer"),
  trainerGroupGroup: document.querySelector("#trainer-group-group"),
  trainerGroupCancel: document.querySelector("#trainer-group-cancel"),
  trainerIdentityClose: document.querySelector("#trainer-identity-close"),
  trainerIdentityAdmin: document.querySelector("#trainer-identity-admin"),
  trainerIdentityLoad: document.querySelector("#trainer-identity-load"),
  trainerIdentityMessage: document.querySelector("#trainer-identity-message"),
  trainerIdentitySuccess: document.querySelector("#trainer-identity-success"),
  trainerIdentityWorkspace: document.querySelector("#trainer-identity-workspace"),
  trainerUserForm: document.querySelector("#trainer-user-form"),
  trainerUserUsername: document.querySelector("#trainer-user-username"),
  trainerUserDisplayName: document.querySelector("#trainer-user-display-name"),
  trainerUserEmail: document.querySelector("#trainer-user-email"),
  trainerUserPassword: document.querySelector("#trainer-user-password"),
  trainerUserTrainer: document.querySelector("#trainer-user-trainer"),
  trainerIdentityList: document.querySelector("#trainer-identity-list"),
  trainerIdentityForm: document.querySelector("#trainer-identity-form"),
  trainerIdentityIdentity: document.querySelector("#trainer-identity-identity"),
  trainerIdentityTrainer: document.querySelector("#trainer-identity-trainer"),
  timerStage: document.querySelector("#timer-stage"),
  phaseLabel: document.querySelector("#phase-label"),
  roundLabel: document.querySelector("#round-label"),
  timerValue: document.querySelector("#timer-value"),
  timerHint: document.querySelector("#timer-hint"),
  startButton: document.querySelector("#start-button"),
  pauseButton: document.querySelector("#pause-button"),
  stopButton: document.querySelector("#stop-button"),
  resetButton: document.querySelector("#reset-button"),
  settingsPanel: document.querySelector("#settings"),
  countdownSettingsDialog: document.querySelector("#countdown-settings-dialog"),
  countdownSettingsOpen: document.querySelector("#countdown-settings-open"),
  countdownSettingsClose: document.querySelector("#countdown-settings-close"),
  countdownSettingsDone: document.querySelector("#countdown-settings-done"),
  settingsForm: document.querySelector("#settings-form"),
  rounds: document.querySelector("#rounds"),
  workSeconds: document.querySelector("#work-seconds"),
  restSeconds: document.querySelector("#rest-seconds"),
  workInterval: document.querySelector("#work-interval"),
  restInterval: document.querySelector("#rest-interval"),
  speechEnabled: document.querySelector("#speech-enabled"),
  totalDuration: document.querySelector("#total-duration"),
};

const defaultSettings = {
  rounds: 8,
  workSeconds: 30,
  restSeconds: 15,
  workAnnouncementIntervalSeconds: 10,
  restAnnouncementIntervalSeconds: 5,
  speechEnabled: true,
};

const MASTERDATA_XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MASTERDATA_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

// Native constraint validation is shared by all current ULC editor forms.
 // Planning and documentation are deliberately excluded from this UX change.
const ULC_VALIDATED_FORMS = [
  "#athlete-form",
  "#trainer-form",
  "#group-form",
  "#athlete-contact-form",
  "#athlete-group-form",
  "#trainer-group-form",
  "#athlete-user-form",
  "#trainer-user-form",
  "#trainer-identity-form",
  "#exercise-catalog-form",
  "#user-admin-form",
].join(", ");

function ulcFieldDisplayName(control) {
  const label = control.closest("label");
  const text = label
    ? [...label.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent || "")
      .join(" ").trim()
    : "";
  return text || control.getAttribute("aria-label") || control.name ||
    control.id || "Eingabe";
}

function updateUlcFormValidation(form) {
  if (!form.classList.contains("ulc-validation-attempted")) return;
  const invalid = [...form.querySelectorAll("input:invalid, select:invalid, textarea:invalid")]
    .filter((control) => !control.disabled && !control.closest("[hidden]"));
  let summary = form.querySelector(".ulc-validation-summary");
  if (invalid.length === 0) {
    summary?.remove();
    return;
  }
  if (!summary) {
    summary = document.createElement("p");
    summary.className = "ulc-validation-summary";
    summary.setAttribute("role", "alert");
    form.prepend(summary);
  }
  const names = [...new Set(invalid.map(ulcFieldDisplayName))];
  summary.textContent = "Bitte prüfen: " + names.slice(0, 6).join(", ") +
    (names.length > 6 ? " und " + (names.length - 6) + " weitere Felder" : "") + ".";
}

document.addEventListener("invalid", (event) => {
  const form = event.target?.form;
  if (!form?.matches?.(ULC_VALIDATED_FORMS)) return;
  // The exercise editor has tabbed panels: reveal the invalid field before
  // the native browser constraint-validation focus attempt.
  if (form.id === "exercise-catalog-form") {
    const panel = event.target.closest?.("[data-exercise-catalog-panel]");
    if (panel?.hidden) {
      document.querySelector(
        "[data-exercise-catalog-tab='" + panel.dataset.exerciseCatalogPanel + "']",
      )?.click();
    }
  }
  form.classList.add("ulc-validation-attempted");
  updateUlcFormValidation(form);
}, true);

document.addEventListener("input", (event) => {
  const form = event.target?.form;
  if (form?.matches?.(ULC_VALIDATED_FORMS)) updateUlcFormValidation(form);
});

document.addEventListener("change", (event) => {
  const form = event.target?.form;
  if (form?.matches?.(ULC_VALIDATED_FORMS)) updateUlcFormValidation(form);
});

document.addEventListener("reset", (event) => {
  const form = event.target;
  if (!form?.matches?.(ULC_VALIDATED_FORMS)) return;
  form.classList.remove("ulc-validation-attempted");
  form.querySelector(".ulc-validation-summary")?.remove();
});

const APP_NAV_FIXED = Object.freeze([
  "home",
  "attendance",
  "training-documentation",
]);

let appNavMoreOpen = false;
let appNavAttendanceOpen = false;
// One authorized, on-demand menu recovery per signed-in session.
let kidsAttendanceMenuRecheckUsed = false;
let busy = false;
let countdownReady = false;
let masterdataReady = false;
let videoLabStatisticsReady = false;
let videoLabConnectionReady = false;
let videoLabStatisticsEpoch = 0;
let masterdataCanEdit = false;
let masterdataDelegatedEdit = false;
let masterdataGroupEditIds = [];
let masterdataGroupOnly = false;
let masterdataOptionsEnabled = false;
let masterdataCalendarAvailable = false;
let attendanceSessionGeneration = 0;
let selfRegistrationReady = false;
let selfRegistrationLoading = false;
let selfRegistrationSavingKeys = new Set();
let selfRegistrationConflictReloadPending = false;
let selfRegistrationWeekStart = "";
let selfRegistrationWeekLoaded = false;
let selfRegistrationOptions = [];
let selfRegistrationNoteDrafts = new Map();
let selfRegistrationProxy = null;
let selfRegistrationProxyRequestId = 0;
let kindertrainingReady = false;
let kindertrainingWriteAllowed = true;
let kindertrainingLoading = false;
let kindertrainingGroups = [];
let kindertrainingSnapshot = null;
let kindertrainingWeekStart = "";
let kindertrainingWeekSnapshots = [];
let kindertrainingWeekCalendarDates = [];
let kindertrainingWeekCalendarLoadError = false;
let kindertrainingWeekDirtyDates = new Set();
let kindertrainingWeekExpandedDates = new Set();
let kindertrainingWeekFailedDates = new Set();
let kindertrainingMatrixOpen = false;
let kindertrainingWeekSaving = false;
let kindertrainingWeekAutosaveTimer = null;
let kindertrainingWeekLoadId = 0;
let kindertrainingLoadedGroupId = "";
let masterdataLoading = false;
let masterdataSessionGeneration = 0;
let masterdataExchangeBusy = false;
let masterdataImportPreviewData = null;
let masterdataImportPreviewToken = null;
let masterdataImportFileDraft = null;
let masterdataImportResultData = null;
let masterdataSnapshot = null;
let masterdataShowInactiveAthletes = false;
let masterdataShowInactiveTrainers = false;
let masterdataShowInactiveGroups = false;
let masterdataEdit = null;
let masterdataContactEdit = null;
let masterdataAthleteOverlayId = null;
let masterdataAthleteOverlayMode = "closed";
let masterdataAthleteCreateContext = null;
let masterdataAthleteOverlayHome = null;
let masterdataTrainerOverlayId = null;
let masterdataTrainerOverlayMode = "closed";
let masterdataGroupOverlayId = null;
let masterdataGroupOverlayMode = "closed";
let masterdataSwipeStart = null;
let trainerIdentityAdminReady = false;
let trainerIdentityLoading = false;
let trainerIdentityBindings = [];
let plan = null;
let runMode = "idle";
let elapsedBeforeRunMs = 0;
let resumedAt = 0;
let timerHandle = null;
let cueIndex = 0;
let wakeLock = null;
let wakeLockRequestId = 0;

applySettings(loadSettings());
renderIdle();

elements.loginForm?.addEventListener("submit", handleLogin);
elements.passwordForm?.addEventListener("submit", handlePasswordChange);
elements.passwordSignOut?.addEventListener("click", () => void handleSignOut());
elements.appSignOut?.addEventListener("click", () => void handleSignOut());
elements.headerSignOut?.addEventListener("click", () => void handleSignOut());
elements.startButton?.addEventListener("click", () => void startCountdown());
elements.pauseButton?.addEventListener("click", () => void togglePause());
elements.stopButton?.addEventListener("click", () => void stopCountdown());
elements.resetButton?.addEventListener("click", () => void resetCountdown());
elements.countdownSettingsOpen?.addEventListener("click", openCountdownSettings);
elements.countdownSettingsClose?.addEventListener("click", closeCountdownSettings);
elements.countdownSettingsDone?.addEventListener("click", closeCountdownSettings);
elements.countdownSettingsDialog?.addEventListener("click", (event) => {
  if (event.target === elements.countdownSettingsDialog) closeCountdownSettings();
});
elements.countdownSettingsDialog?.addEventListener("close", () => {
  if (document.querySelector("#countdown")?.hidden === false) {
    elements.countdownSettingsOpen?.focus();
  }
});
elements.settingsForm?.addEventListener("input", handleSettingsInput);
elements.masterdataActionsOpen?.addEventListener("click", () => {
  if (masterdataReady) ulcOpenListDialog(elements.masterdataActionsDialog);
});
elements.masterdataActionsClose?.addEventListener("click", () => ulcCloseListDialog(elements.masterdataActionsDialog));
elements.masterdataActionsDialog?.addEventListener("click", (event) => {
  const button = event.target.closest("button:not(:disabled)");
  if (button && ["masterdata-import-open", "masterdata-template", "masterdata-export"].includes(button.id)) {
    ulcCloseListDialog(elements.masterdataActionsDialog);
  }
}, true);
bindMasterdataListFilters();
elements.masterdataImportOpen?.addEventListener("click", () => {
  if (masterdataExchangeBusy || !masterdataReady || !masterdataCanEdit) return;
  elements.masterdataImportFile?.click();
});
elements.masterdataImportFile?.addEventListener("change", () => {
  const file = elements.masterdataImportFile?.files?.[0] ?? null;
  if (elements.masterdataImportFile) elements.masterdataImportFile.value = "";
  if (file) void previewMasterdataImportFile(file);
});
elements.masterdataImportClose?.addEventListener("click", closeMasterdataImportPreview);
elements.masterdataImportApply?.addEventListener("click", () => {
  void applyMasterdataImport();
});
elements.masterdataImportLog?.addEventListener("click", downloadMasterdataImportLog);
elements.masterdataTemplate?.addEventListener("click", () => {
  void downloadMasterdataWorkbook(
    "/api/modules/athletes/template.xlsx",
    "athleten-importvorlage.xlsx",
    "Athleten-Importvorlage wurde erstellt.",
  );
});
elements.masterdataExport?.addEventListener("click", () => {
  void downloadMasterdataWorkbook(
    "/api/modules/athletes/export.xlsx",
    "athleten-export.xlsx",
    "Athleten-Export wurde erstellt.",
  );
});
elements.athleteForm?.addEventListener("submit", (event) => void createMasterdataAthlete(event));
elements.athleteContactForm?.addEventListener("submit", (event) => void saveMasterdataAthleteContact(event));
elements.athleteNew?.addEventListener("click", () => openNewMasterdataAthlete()); 
elements.athleteCreateContactAdd?.addEventListener("click", addMasterdataNewAthleteContact);
elements.athleteShowInactive?.addEventListener("change", () => {
  masterdataShowInactiveAthletes = elements.athleteShowInactive.checked;
  if (masterdataSnapshot) renderMasterdataLists(masterdataSnapshot);
});
elements.trainerShowInactive?.addEventListener("change", () => {
  masterdataShowInactiveTrainers = elements.trainerShowInactive.checked;
  if (masterdataSnapshot) renderMasterdataLists(masterdataSnapshot);
});
elements.groupShowInactive?.addEventListener("change", () => {
  masterdataShowInactiveGroups = elements.groupShowInactive.checked;
  if (masterdataSnapshot) renderMasterdataLists(masterdataSnapshot);
});
elements.athleteOverlayClose?.addEventListener("click", closeMasterdataAthleteOverlay);
elements.athleteDetailEdit?.addEventListener("click", () => {
  const athlete = selectedMasterdataAthlete();
  if (athlete) beginMasterdataEdit({ type: "athlete", id: athlete.id, item: athlete });
});
elements.athleteDetailContactNew?.addEventListener("click", openNewMasterdataAthleteContact);
elements.athleteDetailGroupNew?.addEventListener("click", openNewMasterdataAthleteGroup);
elements.athleteDetailUser?.addEventListener("click", openMasterdataAthleteUser);
elements.athleteUserForm?.addEventListener("submit", (event) => void createAthleteUser(event));
elements.athleteUserCancel?.addEventListener("click", () => showMasterdataAthleteOverlayMode("detail"));
elements.athleteDetailDeactivate?.addEventListener("click", () => {
  const athlete = selectedMasterdataAthlete();
  if (athlete) void deactivateMasterdataEntity({ type: "athlete", id: athlete.id });
});
elements.athleteDetailReactivate?.addEventListener("click", () => {
  const athlete = selectedMasterdataAthlete();
  if (athlete) void reactivateMasterdataEntity({ type: "athlete", id: athlete.id });
});
elements.athleteContactEditCancel?.addEventListener("click", cancelMasterdataAthleteContactEdit);
elements.trainerForm?.addEventListener("submit", (event) => void createMasterdataTrainer(event));
elements.trainerNew?.addEventListener("click", openNewMasterdataTrainer);
elements.trainerOverlayClose?.addEventListener("click", closeMasterdataTrainerOverlay);
elements.trainerDetailEdit?.addEventListener("click", () => {
  const trainer = selectedMasterdataTrainer();
  if (trainer) beginMasterdataEdit({ type: "trainer", id: trainer.id, item: trainer });
});
elements.trainerDetailGroup?.addEventListener("click", openNewMasterdataTrainerGroup);
elements.trainerDetailUser?.addEventListener("click", openMasterdataTrainerIdentity);
elements.trainerDetailDeactivate?.addEventListener("click", () => {
  const trainer = selectedMasterdataTrainer();
  if (trainer) void deactivateMasterdataEntity({ type: "trainer", id: trainer.id });
});
elements.trainerDetailReactivate?.addEventListener("click", () => {
  const trainer = selectedMasterdataTrainer();
  if (trainer) void reactivateMasterdataEntity({ type: "trainer", id: trainer.id });
});
elements.groupForm?.addEventListener("submit", (event) => void createMasterdataGroup(event));
elements.groupNew?.addEventListener("click", openNewMasterdataGroup);
elements.groupOverlayClose?.addEventListener("click", closeMasterdataGroupOverlay);
elements.groupOverlay?.addEventListener("keydown", handleMasterdataGroupOverlayKeydown);
elements.groupDetailEdit?.addEventListener("click", () => {
  const group = selectedMasterdataGroup();
  if (group) beginMasterdataEdit({ type: "group", id: group.id, item: group });
});
elements.athleteEditCancel?.addEventListener("click", () => {
  if (masterdataEdit?.type === "athlete") cancelMasterdataEdit();
  else closeMasterdataAthleteOverlay();
});
elements.trainerEditCancel?.addEventListener("click", () => {
  if (masterdataEdit?.type === "trainer") cancelMasterdataEdit();
  else closeMasterdataTrainerOverlay();
});
elements.groupEditCancel?.addEventListener("click", () => {
  if (masterdataEdit?.type === "group") cancelMasterdataEdit();
  else closeMasterdataGroupOverlay();
});
elements.athleteGroupForm?.addEventListener("submit", (event) => void createAthleteGroupMembership(event));
elements.athleteGroupCancel?.addEventListener("click", () => showMasterdataAthleteOverlayMode("detail"));
elements.trainerGroupForm?.addEventListener("submit", (event) => void createTrainerGroupMembership(event));
elements.trainerGroupCancel?.addEventListener("click", () => showMasterdataTrainerOverlayMode("detail"));
elements.trainerIdentityClose?.addEventListener("click", () => showMasterdataTrainerOverlayMode("detail"));
elements.trainerIdentityLoad?.addEventListener("click", () => void loadTrainerIdentityAdmin());
elements.trainerUserForm?.addEventListener("submit", (event) => void createTrainerUser(event));
elements.trainerIdentityForm?.addEventListener("submit", (event) => void bindTrainerIdentity(event));
elements.trainerIdentityIdentity?.addEventListener("change", syncTrainerIdentitySelection);
elements.registrationReload?.addEventListener("click", () => void loadSelfRegistration());
elements.registrationWeekPrev?.addEventListener("click", () => void moveSelfRegistrationWeek(-1));
elements.registrationWeekNext?.addEventListener("click", () => void moveSelfRegistrationWeek(1));
elements.registrationWeekCurrent?.addEventListener("click", () => void moveSelfRegistrationWeek(0));
elements.registrationList?.addEventListener("click", (event) => {
  const proxyButton = event.target?.closest?.("[data-registration-proxy-group]");
  if (proxyButton && elements.registrationList?.contains(proxyButton)) {
    void openSelfRegistrationProxy(
      proxyButton.dataset.registrationProxyGroup || "",
      proxyButton.dataset.registrationProxyDate || "",
    );
    return;
  }
  void handleSelfRegistrationClick(event);
});
elements.registrationProxyClose?.addEventListener("click", requestCloseSelfRegistrationProxy);
elements.registrationProxyDialog?.addEventListener("cancel", (event) => {
  if (selfRegistrationProxy?.saving) {
    event.preventDefault();
    showMessage(elements.registrationProxyError,
      "Die stellvertretende Anmeldung wird noch gespeichert.");
    return;
  }
  if (selfRegistrationProxy?.noteDrafts?.size > 0 &&
      !window.confirm("Ungespeicherte stellvertretende Hinweise verwerfen?")) {
    event.preventDefault();
  }
});
elements.registrationProxyDialog?.addEventListener("close", closeSelfRegistrationProxy);
elements.registrationProxyAthlete?.addEventListener("change", renderSelfRegistrationProxy);
elements.registrationProxyNote?.addEventListener("input", () => {
  const state = selfRegistrationProxy;
  const selectedId = elements.registrationProxyAthlete?.value || "";
  const selected = state?.roster?.options.find((item) => item.athlete.id === selectedId);
  if (!selected) return;
  const text = elements.registrationProxyNote.value;
  if (text.trim() === (selected.note || "")) state.noteDrafts.delete(selectedId);
  else state.noteDrafts.set(selectedId, text);
  if (elements.registrationProxyNoteSave) {
    elements.registrationProxyNoteSave.disabled =
      state.loading || state.saving || !state.noteDrafts.has(selectedId);
  }
});
elements.registrationProxyNoteSave?.addEventListener("click", () => {
  const state = selfRegistrationProxy;
  const id = elements.registrationProxyAthlete?.value || "";
  const selected = state?.roster?.options.find((entry) => entry.athlete.id === id);
  if (selected) void saveSelfRegistrationProxy(selected.intention);
});
elements.registrationProxyActions?.addEventListener("click", (event) => {
  const button = event.target?.closest?.("[data-registration-proxy-intention]");
  if (button && elements.registrationProxyActions?.contains(button)) {
    void saveSelfRegistrationProxy(button.dataset.registrationProxyIntention || "");
  }
});
elements.kindertrainingWeekPrev?.addEventListener("click", () => void moveKindertrainingWeek(-1));
elements.kindertrainingWeekNext?.addEventListener("click", () => void moveKindertrainingWeek(1));
elements.kindertrainingWeekCurrent?.addEventListener("click", () => void moveKindertrainingWeek(0));
elements.kindertrainingWeekReload?.addEventListener("click", () => void reloadKindertrainingWeek());
elements.kindertrainingWeekSave?.addEventListener("click", () => void saveKindertrainingWeek());
elements.kindertrainingGroup?.addEventListener("change", handleKindertrainingWeekGroupChange);
elements.kindertrainingWeekDays?.addEventListener("click", handleKindertrainingWeekClick);
elements.kindertrainingWeekDays?.addEventListener("change", handleKindertrainingWeekChange);
elements.kindertrainingWeekDays?.addEventListener("input", handleKindertrainingWeekInput);
elements.kindertrainingMatrixToggle?.addEventListener("click", () => {
  if (elements.kindertrainingMatrixToggle.hidden ||
      elements.kindertrainingMatrixToggle.disabled) return;
  kindertrainingMatrixOpen = !kindertrainingMatrixOpen;
  renderKindertrainingRegistrationMatrix();
});
for (const control of document.querySelectorAll("[data-masterdata-tab]")) {
  control.addEventListener("click", () => showMasterdataTab(control.dataset.masterdataTab || "athletes"));
}
bindMasterdataSwipe();
document.getElementById("vl-masterdata")?.addEventListener("click", () => void openVideoLabMasterdata());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && runMode === "running") {
    void acquireWakeLock();
  }
});
window.addEventListener("beforeunload", (event) => {
  // Registration writes may still be in flight and note drafts only live in
  // this open tab. Protect them just as the existing youth attendance drafts.
  // Do not try an asynchronous write during page unload.
  if (selfRegistrationSavingKeys.size > 0 || selfRegistrationProxy?.saving ||
      compactFailures.size > 0 || selfRegistrationNoteDrafts.size > 0 ||
      (selfRegistrationProxy?.noteDrafts?.size || 0) > 0 ||
      u12Saving || u12DirtyDates.size > 0 ||
      u14Saving || u14DirtyDates.size > 0 ||
      kidsSaving || kidsDirtyDates.size > 0 ||
      (typeof kindertrainingWeekSaving !== "undefined" && kindertrainingWeekSaving) ||
      (typeof kindertrainingWeekDirtyDates !== "undefined" &&
        kindertrainingWeekDirtyDates.size > 0)) {
    event.preventDefault();
    event.returnValue = "";
    return;
  }
  if (runMode !== "running" && runMode !== "paused") return;
  event.preventDefault();
  event.returnValue = "";
});
elements.appNavMore?.addEventListener("click", () => {
  setAppNavMoreOpen(!appNavMoreOpen);
});
document.addEventListener("click", (event) => {
  if (event.target?.closest?.(".app-nav") ||
      event.target?.closest?.("[data-open-attendance-menu]")) return;
  if (appNavMoreOpen) setAppNavMoreOpen(false);
  if (appNavAttendanceOpen) setAppNavAttendanceOpen(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const attendanceWasOpen = appNavAttendanceOpen;
  setAppNavMoreOpen(false);
  setAppNavAttendanceOpen(false);
  if (attendanceWasOpen) elements.appNavAttendance?.focus();
  if (!elements.masterdataImportPreview?.hidden) closeMasterdataImportPreview();
});
// Main-menu navigation is independent from a pending attendance POST.
// The draft and CAS revision stay in the original, still-mounted page until
// the save finishes. Date/group changes within that page remain serialized.
const backgroundAttendanceSaves = new Map();
const failedBackgroundAttendanceSaves = new Set();
const attendanceSectionNames = {
  u12: "U12",
  u14: "U14",
  kids: "Kindertraining",
  "training-plans": "Planung",
  "training-documentation": "Dokumentation",
};

function refreshBackgroundAttendanceSaveStatus() {
  const status = elements.backgroundSaveStatus;
  const message = elements.backgroundSaveMessage;
  const returnButton = elements.backgroundSaveReturn;
  if (!status || !message || !returnButton) return;
  const failed = [...failedBackgroundAttendanceSaves];
  if (failed.length > 0) {
    status.dataset.state = "failed";
    // A lost POST response is ambiguous: do not claim that it definitely
    // failed, and never retry it just because the user changes views.
    message.textContent = "Speicherstand unklar: " +
      failed.map((section) => attendanceSectionNames[section]).join(", ") +
      ". Zurückwechseln und Änderungen im betroffenen Bereich prüfen.";
    returnButton.dataset.section = failed[0];
    returnButton.textContent = "Bereich öffnen: " + attendanceSectionNames[failed[0]];
  } else if (backgroundAttendanceSaves.size > 0) {
    status.dataset.state = "saving";
    message.textContent = "Speichert im Hintergrund – du kannst weiterarbeiten.";
  } else {
    message.textContent = "";
    status.removeAttribute("data-state");
  }
  returnButton.hidden = failed.length === 0;
  if (failed.length === 0) delete returnButton.dataset.section;
  status.hidden = failed.length === 0 && backgroundAttendanceSaves.size === 0;
}
elements.backgroundSaveReturn?.addEventListener("click", () => {
  const section = elements.backgroundSaveReturn.dataset.section;
  if (!failedBackgroundAttendanceSaves.has(section)) return;
  // Navigation only: local drafts/revisions remain in their mounted editors.
  // Recovery is deliberately explicit and never replays an uncertain POST.
  void navigateAppSection(section);
});

function clearBackgroundAttendanceSaveError(section) {
  failedBackgroundAttendanceSaves.delete(section);
  refreshBackgroundAttendanceSaveStatus();
}

function backgroundFlushAttendanceOnLeave(section, dirty, failed, flush) {
  if (backgroundAttendanceSaves.has(section)) return;
  if (!dirty) {
    failedBackgroundAttendanceSaves.delete(section);
    refreshBackgroundAttendanceSaveStatus();
    return;
  }
  // A failed POST may already have committed on the server. Never retry
  // automatically after an uncertain result just because the user navigates.
  if (failed) {
    failedBackgroundAttendanceSaves.add(section);
    refreshBackgroundAttendanceSaveStatus();
    return;
  }
  const operation = Promise.resolve()
    .then(() => flush())
    .then((saved) => {
      if (backgroundAttendanceSaves.get(section) !== operation) return;
      if (saved) failedBackgroundAttendanceSaves.delete(section);
      else failedBackgroundAttendanceSaves.add(section);
    })
    .catch(() => {
      if (backgroundAttendanceSaves.get(section) === operation) {
        failedBackgroundAttendanceSaves.add(section);
      }
    })
    .finally(() => {
      if (backgroundAttendanceSaves.get(section) === operation) {
        backgroundAttendanceSaves.delete(section);
        refreshBackgroundAttendanceSaveStatus();
      }
    });
  backgroundAttendanceSaves.set(section, operation);
  refreshBackgroundAttendanceSaveStatus();
}

async function navigateAppSection(section, { deferKindertrainingLoad = false } = {}) {
  const current = document.querySelector("[data-app-section]:not([hidden])")?.dataset.appSection || "home";
  if (current === "registration" && section !== current && selfRegistrationSavingKeys.size) {
    showMessage(elements.registrationMessage,"Anmeldung wird gespeichert. Bitte kurz warten.");
    return;
  }
  if (current === "u12" && section !== "u12") {
    backgroundFlushAttendanceOnLeave("u12",
      u12Saving || u12DirtyDates.size > 0, u12AutoSaveFailed || u12Conflict,
      u12FlushChanges);
  }
  if (current === "u14" && section !== "u14") {
    backgroundFlushAttendanceOnLeave("u14",
      u14Saving || u14DirtyDates.size > 0, u14AutoSaveFailed || u14Conflict,
      u14FlushChanges);
  }
  if (current === "kids" && section !== "kids") {
    backgroundFlushAttendanceOnLeave("kids",
      kidsSaving || kidsDirtyDates.size > 0, kidsAutoSaveFailed || kidsConflict,
      kidsFlushChanges);
  }
  if (current === "training-plans" && section !== "training-plans" &&
      trainingPlanEditorDate !== null) {
    if (trainingPlanTemplateBusy || trainingPlanSaveBackBusy ||
        trainingPlanDistributeBusy) {
      showMessage(trainingPlanElements.editorMessage,
        "Der laufende Vorgang muss zuerst abgeschlossen werden.");
      return false;
    }
    // Close only the picker to release its body scroll lock. Keep the editor
    // and versioned draft mounted until background persistence finishes.
    if (trainingPlanPickerMode !== null) closeTrainingPlanPicker();
    // Keep the editor mounted while its CAS writes finish; internal plan/day
    // navigation still uses the stricter closeTrainingPlanEditor guard.
    backgroundFlushAttendanceOnLeave("training-plans",
      trainingPlanDirty || Boolean(trainingPlanSaveInFlight),
      trainingPlanAutoSavePaused || trainingPlanConflict,
      saveTrainingPlanUntilClean);
  }
  if (current === "training-blocks" && section !== "training-blocks" &&
      !trainingBlockElements.editor?.hidden) {
    if (!closeTrainingBlockEditor(false)) return false;
  }
  if (current === "exercise-catalog" && section !== "exercise-catalog" &&
      !elements.exerciseCatalogEditor?.hidden) {
    if (!closeExerciseCatalogEditor(false)) return false;
  }
  if (current === "training-documentation" && section !== "training-documentation") {
    // Module switches never discard the current editor. A failed POST leaves
    // the local draft intact and exposes a persistent global warning.
    backgroundFlushAttendanceOnLeave("training-documentation",
      trainingDocumentationDirty || Boolean(trainingDocumentationSaveInFlight),
      trainingDocumentationAutoSavePaused,
      saveTrainingDocumentationUntilClean);
  }
  // Keep view transitions and background autosaves nonblocking (P07 contract).
  if (typeof ulcPrepareViewStyles === "function") ulcPrepareViewStyles(section);
  showAppSection(section);
  // Direct links to the old weekly view must also load on demand.
  // The group-picker route defers this until its selected group is set.
  if (section === "kindertraining" && !deferKindertrainingLoad &&
      kindertrainingReady && elements.kindertrainingGroup?.value &&
      kindertrainingLoadedGroupId !== elements.kindertrainingGroup.value &&
      !kindertrainingLoading && !kindertrainingWeekSaving) {
    void loadKindertrainingWeek();
  }
  return true;
}

for (const control of document.querySelectorAll("[data-nav-view]")) {
  control.addEventListener("click", () => {
    if (control.disabled) return;
    if (control.dataset.navView === "attendance") {
      setAppNavAttendanceOpen(!appNavAttendanceOpen);
      if (appNavAttendanceOpen) retryKidsAttendanceFromMenu();
      return;
    }
    setAppNavMoreOpen(false);
    setAppNavAttendanceOpen(false);
    void navigateAppSection(control.dataset.navView || "home");
  });
}
for (const control of document.querySelectorAll("[data-open-attendance-menu]")) {
  control.addEventListener("click", () => {
    if (control.disabled) return;
    setAppNavAttendanceOpen(true);
    retryKidsAttendanceFromMenu();
    elements.appNavAttendance?.focus();
  });
}
for (const control of document.querySelectorAll("[data-attendance-target]")) {
  control.addEventListener("click", () => {
    if (control.disabled || control.hidden) return;
    setAppNavAttendanceOpen(false);
    if (control.dataset.attendanceTarget === "registration") {
      void navigateAppSection("registration");
    } else if (control.dataset.attendanceTarget === "u12") {
      void navigateAppSection("u12");
    } else if (control.dataset.attendanceTarget === "u14") {
      void navigateAppSection("u14");
    } else if (control.dataset.attendanceTarget === "kids") {
      void navigateAppSection("kids");
    } else if (control.dataset.attendanceTarget === "kindertraining") {
      void navigateToAttendanceGroup(control.dataset.attendanceGroup || "");
    } else if (control.dataset.attendanceTarget === "categories") {
      void openYouthCategoryManagement("u14");
    }
  });
}
for (const control of document.querySelectorAll("[data-youth-category-area]")) {
  control.addEventListener("click", () => {
    if (control.disabled || control.hidden) return;
    setAppNavAttendanceOpen(false);
    void openYouthCategoryManagement(control.dataset.youthCategoryArea || "");
  });
}
for (const control of document.querySelectorAll("[data-open-view]")) {
  control.addEventListener("click", () => {
    if (control.disabled) return;
    void navigateAppSection(control.dataset.openView || "home");
  });
}

// F2: warm only visible, enabled destinations in the authenticated app.
// Ignore touch hover events and non-primary pointer presses.
function ulcWarmControlStyles(event) {
  if (!elements.appView || elements.appView.hidden) return;
  if (event.type === "pointerover" && event.pointerType !== "mouse") return;
  if (event.type === "pointerdown" && (event.button !== 0 || event.isPrimary === false)) return;
  const control = event.target?.closest?.(
    "[data-nav-view], [data-open-view], [data-attendance-target]",
  );
  if (!control || control.disabled || control.hidden || control.closest("[hidden]")) return;
  const section = control.dataset.navView ||
    control.dataset.openView || control.dataset.attendanceTarget || "";
  if (section !== "attendance") ulcWarmViewStyles(section);
}
elements.appView?.addEventListener("pointerover", ulcWarmControlStyles, { passive: true });
elements.appView?.addEventListener("focusin", ulcWarmControlStyles, { passive: true });
elements.appView?.addEventListener("pointerdown", ulcWarmControlStyles, { passive: true });

${ULC_EXERCISE_CATALOG_SCRIPT}
${ULC_EXERCISE_OPTIONS_SCRIPT}

${ULC_TRAINING_BLOCKS_SCRIPT}

${ULC_TRAINING_PLANS_SCRIPT}

${ULC_TRAINING_DOCUMENTATION_SCRIPT}

${ULC_USER_ADMIN_SCRIPT}

${ULC_YOUTH_CATEGORY_SCRIPT}

${ULC_YOUTH_SHARED_SCRIPT}
${ULC_U12_SCRIPT}
${ULC_U14_SCRIPT}
${ULC_KIDS_SCRIPT}
${ULC_NETWORK_STATUS_SCRIPT}

${ULC_ENVIRONMENT_SCRIPT}

void restoreSession();

async function restoreSession() {
  setBusy(true);
  try {
    const restored = await requestJson("/api/auth/session");
    await acceptSession(restored);
  } catch (error) {
    if (error?.status === 401) {
      showView("login");
      return;
    }
    showView("login");
    showMessage(elements.loginMessage, "Die App ist derzeit nicht erreichbar.");
  } finally {
    setBusy(false);
  }
}

async function handleLogin(event) {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  showMessage(elements.loginMessage, "");
  try {
    const next = await requestJson("/api/auth/sign-in", {
      method: "POST",
      body: JSON.stringify({
        username: elements.loginUsername?.value ?? "",
        password: elements.loginPassword?.value ?? "",
      }),
    });
    if (elements.loginPassword) elements.loginPassword.value = "";
    await acceptSession(next);
  } catch (error) {
    showMessage(
      elements.loginMessage,
      error?.status === 401
        ? "Benutzername oder Passwort ist nicht korrekt."
        : "Die Anmeldung ist fehlgeschlagen.",
    );
  } finally {
    setBusy(false);
  }
}

async function handlePasswordChange(event) {
  event.preventDefault();
  if (busy) return;
  const currentPassword = elements.currentPassword?.value ?? "";
  const newPassword = elements.newPassword?.value ?? "";
  const confirmation = elements.confirmPassword?.value ?? "";
  showMessage(elements.passwordMessage, "");
  if (newPassword.length === 0 || newPassword !== confirmation) {
    showMessage(elements.passwordMessage, "Die neuen Passwörter stimmen nicht überein.");
    return;
  }

  setBusy(true);
  try {
    const next = await requestJson("/api/auth/change-required-password", {
      method: "POST",
      body: JSON.stringify({
        currentPassword,
        newPassword,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    if (elements.currentPassword) elements.currentPassword.value = "";
    if (elements.newPassword) elements.newPassword.value = "";
    if (elements.confirmPassword) elements.confirmPassword.value = "";
    await acceptSession(next);
  } catch {
    showMessage(elements.passwordMessage, "Das Passwort konnte nicht geändert werden.");
  } finally {
    setBusy(false);
  }
}

function resetAttendanceSessionState() {
  attendanceSessionGeneration += 1;
  resetAttendanceGroupCalendar();
  resetCompactSaves();
  compactWeeks = [];
  registrationTargets.clear();
  kidsAttendanceMenuRecheckUsed = false;
  backgroundAttendanceSaves.clear();
  failedBackgroundAttendanceSaves.clear();
  refreshBackgroundAttendanceSaveStatus();

  selfRegistrationReady = false;
  selfRegistrationLoading = false;
  selfRegistrationSavingKeys = new Set();
  selfRegistrationConflictReloadPending = false;
  selfRegistrationWeekStart = "";
  selfRegistrationWeekLoaded = false;
  selfRegistrationOptions = [];
  selfRegistrationNoteDrafts.clear();
  closeSelfRegistrationProxy();
  showMessage(elements.registrationMessage, "");
  showMessage(elements.registrationSuccess, "");
  renderSelfRegistrationWeekLabel();
  renderSelfRegistration();

  resetU12SessionState();
  resetU14SessionState();
  resetKidsSessionState();
  kindertrainingReady = false;
  kindertrainingLoading = false;
  kindertrainingGroups = [];
  kindertrainingSnapshot = null;
  kindertrainingWeekStart = "";
  kindertrainingWeekSnapshots = [];
  kindertrainingWeekCalendarDates = [];
  kindertrainingWeekCalendarLoadError = false;
  kindertrainingWeekDirtyDates = new Set();
  kindertrainingWeekExpandedDates = new Set();
  kindertrainingWeekFailedDates = new Set();
  kindertrainingWeekSaving = false;
  clearKindertrainingWeekAutosave();
  kindertrainingWeekLoadId += 1;
  kindertrainingLoadedGroupId = "";
  renderKindertrainingGroups();
  renderKindertrainingWeekLabel();
  renderKindertrainingWeek();
  if (elements.kindertrainingSession) {
    elements.kindertrainingSession.hidden = true;
  }
  if (elements.kindertrainingParticipants) {
    elements.kindertrainingParticipants.replaceChildren();
  }
  if (elements.kindertrainingSummary) {
    elements.kindertrainingSummary.replaceChildren();
  }
  if (elements.kindertrainingCount) {
    elements.kindertrainingCount.textContent = "0 Teilnehmer";
  }
  showMessage(elements.kindertrainingMessage, "");
  showMessage(elements.kindertrainingSuccess, "");

  refreshAppAvailability();
}

function resetMasterdataSessionState() {
  masterdataSessionGeneration += 1;
  masterdataReady = false;
  masterdataCanEdit = false;
  masterdataDelegatedEdit = false;
  masterdataGroupEditIds = [];
  masterdataGroupOnly = false;
  setMasterdataOptionsEnabled(false);
  masterdataCalendarAvailable = false;
  masterdataLoading = false;
  masterdataExchangeBusy = false;
  masterdataSnapshot = null;
  masterdataShowInactiveAthletes = false;
  masterdataShowInactiveTrainers = false;
  masterdataShowInactiveGroups = false;
  resetMasterdataListFilters();
  for (const control of [
    elements.athleteShowInactive,
    elements.trainerShowInactive,
    elements.groupShowInactive,
  ]) {
    if (control) control.checked = false;
  }
  masterdataEdit = null;
  masterdataContactEdit = null;
  masterdataSwipeStart = null;

  closeMasterdataImportPreview();
  closeMasterdataAthleteOverlay();
  closeMasterdataTrainerOverlay();
  // Session teardown must invalidate even an in-flight calendar save. Late
  // responses are ignored by masterdataSessionGeneration and request ID.
  closeMasterdataGroupOverlay({ force: true });

  trainerIdentityAdminReady = false;
  trainerIdentityLoading = false;
  trainerIdentityBindings = [];
  elements.trainerUserForm?.reset();
  if (elements.trainerIdentityWorkspace) {
    elements.trainerIdentityWorkspace.hidden = true;
  }
  elements.trainerIdentityList?.replaceChildren();
  setTrainerIdentityControlsDisabled(false);

  elements.athleteList?.replaceChildren();
  elements.trainerList?.replaceChildren();
  elements.groupList?.replaceChildren();
  if (elements.athleteCount) elements.athleteCount.textContent = "(0)";
  if (elements.athleteInactiveCount) elements.athleteInactiveCount.textContent = "(0)";
  if (elements.trainerCount) elements.trainerCount.textContent = "(0)";
  if (elements.groupCount) elements.groupCount.textContent = "(0)";
  if (elements.masterdataImportFile) elements.masterdataImportFile.value = "";
  elements.masterdataImportSummary?.replaceChildren();
  elements.masterdataImportIssues?.replaceChildren();
  elements.masterdataImportRows?.replaceChildren();

  showMessage(elements.masterdataMessage, "");
  showMessage(elements.masterdataSuccess, "");
  showMessage(elements.trainerIdentityMessage, "");
  showMessage(elements.trainerIdentitySuccess, "");
  refreshAppAvailability();
}

async function handleSignOut() {
  if (busy) return;

  // Navigation may have queued a CAS save that has not begun its network
  // request yet. Do not discard the draft or change account mid-flight.
  if (backgroundAttendanceSaves.size > 0) {
    showMessage(elements.appSessionMessage,
      "Änderungen werden noch im Hintergrund gespeichert. Bitte vor dem Abmelden abschließen lassen.");
    return;
  }
  // A failed POST may have committed despite a lost response. A sign-out
  // must never silently retry an uncertain write or discard its draft.
  // The user must return to the affected area to review/retry explicitly.
  const unconfirmedAttendance = [
    ["U12", u12DirtyDates.size > 0 &&
      (u12AutoSaveFailed || u12Conflict || failedBackgroundAttendanceSaves.has("u12"))],
    ["U14", u14DirtyDates.size > 0 &&
      (u14AutoSaveFailed || u14Conflict || failedBackgroundAttendanceSaves.has("u14"))],
    ["Kindertraining", kidsDirtyDates.size > 0 &&
      (kidsAutoSaveFailed || kidsConflict || failedBackgroundAttendanceSaves.has("kids"))],
  ].filter((entry) => entry[1]).map((entry) => entry[0]);
  if (unconfirmedAttendance.length > 0) {
    showMessage(elements.appSessionMessage, "Nicht gespeicherte Änderungen: " +
      unconfirmedAttendance.join(", ") +
      ". Bitte vor dem Abmelden zurückwechseln und die Änderungen prüfen.");
    return;
  }

  if (typeof trainingDocumentationDirty !== "undefined" &&
      typeof trainingDocumentationAutoSavePaused !== "undefined" &&
      trainingDocumentationDirty && trainingDocumentationAutoSavePaused) {
    showMessage(elements.appSessionMessage,
      "Dokumentation: Speicherstand nicht bestätigt. Bitte vor dem Abmelden prüfen.");
    return;
  }
  if (typeof trainingPlanDirty !== "undefined" &&
      typeof trainingPlanAutoSavePaused !== "undefined" &&
      typeof trainingPlanConflict !== "undefined" &&
      trainingPlanDirty && (trainingPlanAutoSavePaused || trainingPlanConflict)) {
    showMessage(elements.appSessionMessage,
      "Planung: Speicherstand nicht bestätigt. Bitte vor dem Abmelden prüfen.");
    return;
  }
  if (selfRegistrationSavingKeys.size > 0 || selfRegistrationProxy?.saving) {
    showMessage(
      elements.appSessionMessage,
      "Eine Anmeldung oder ein Hinweis wird noch gespeichert. Bitte zuerst abschließen lassen.",
    );
    return;
  }
  if (u12Saving || u12Loading) {
    showMessage(elements.appSessionMessage, "U12 wird noch verarbeitet. Bitte danach abmelden.");
    return;
  }
  if (u12DirtyDates.size > 0 && !(await u12FlushChanges())) {
    showMessage(elements.appSessionMessage, "U12-Änderungen konnten nicht gespeichert werden.");
    return;
  }
  if (u14Saving || u14Loading || kidsSaving || kidsLoading) {
    showMessage(elements.appSessionMessage, "U14/Kindertraining wird noch verarbeitet. Bitte danach abmelden.");
    return;
  }
  if (u14DirtyDates.size > 0 && !(await u14FlushChanges())) {
    showMessage(elements.appSessionMessage, "U14-Änderungen konnten nicht gespeichert werden.");
    return;
  }
  if (kidsDirtyDates.size > 0 && !(await kidsFlushChanges())) {
    showMessage(elements.appSessionMessage, "Kindertraining-Änderungen konnten nicht gespeichert werden.");
    return;
  }
  if (masterdataExchangeBusy || trainerIdentityLoading || groupCalendarState?.saving) {
    showMessage(
      elements.appSessionMessage,
      "In den Stammdaten läuft noch ein Speichervorgang. Bitte zuerst abschließen lassen.",
    );
    return;
  }
  if (
    typeof closeTrainingPlanEditor === "function" &&
    !(await closeTrainingPlanEditor(false))
  ) {
    return;
  }
  if (
    typeof prepareTrainingDocumentationForLeave === "function" &&
    !(await prepareTrainingDocumentationForLeave())
  ) {
    return;
  }
  if (
    typeof prepareTrainingBlockForSessionEnd === "function" &&
    !(await prepareTrainingBlockForSessionEnd())
  ) {
    return;
  }
  if (
    typeof prepareExerciseCatalogForSessionEnd === "function" &&
    !prepareExerciseCatalogForSessionEnd()
  ) {
    return;
  }
  if (
    (runMode === "running" || runMode === "paused") &&
    !window.confirm(
      "Der Countdown läuft noch. Wirklich abmelden und den Countdown beenden?",
    )
  ) {
    return;
  }

  if ((selfRegistrationNoteDrafts.size > 0 || compactFailures.size > 0 ||
       (selfRegistrationProxy?.noteDrafts?.size || 0) > 0) &&
      !window.confirm("Ungespeicherte Anmeldungen oder Hinweise verwerfen und abmelden?")) {
    return;
  }

  setAuthenticatedAppInteractionLocked(true);
  setBusy(true);
  if (elements.appSignOut) elements.appSignOut.disabled = true;
  if (elements.headerSignOut) elements.headerSignOut.disabled = true;
  if (elements.passwordSignOut) elements.passwordSignOut.disabled = true;
  showMessage(elements.appSessionMessage, "");
  showMessage(elements.passwordMessage, "");
  try {
    await requestJson("/api/auth/sign-out", { method: "POST" });
    ulcPerf.reset();
    resetCountdown();
    setTrainingPlanSessionIdentity("");
    resetAttendanceSessionState();
    resetMasterdataSessionState();
    resetUserAdminSessionState();
    resetTrainingBlockSessionState();
    resetExerciseCatalogSessionState();
    resetTrainingPlanSessionState();
    resetTrainingDocumentationSessionState();
    setAppNavMoreOpen(false);
    showView("login");
    if (elements.loginPassword) elements.loginPassword.value = "";
    if (elements.currentPassword) elements.currentPassword.value = "";
    if (elements.newPassword) elements.newPassword.value = "";
    if (elements.confirmPassword) elements.confirmPassword.value = "";
  } catch {
    const message = "Abmelden ist fehlgeschlagen. Bitte erneut versuchen.";
    showMessage(elements.appSessionMessage, message);
    showMessage(elements.passwordMessage, message);
  } finally {
    setAuthenticatedAppInteractionLocked(false);
    if (elements.appSignOut) elements.appSignOut.disabled = false;
    if (elements.headerSignOut) elements.headerSignOut.disabled = false;
    if (elements.passwordSignOut) elements.passwordSignOut.disabled = false;
    setBusy(false);
  }
}

let ulcBootstrapNavigationBatch = false;
async function acceptSession(next) {
  if (
    next?.identity?.mustChangePassword === true ||
    next?.access === "password-change-required"
  ) {
    showView("password");
    return;
  }

  setTrainingPlanSessionIdentity(next?.identity?.identityId);
  showView("app");
  showAppSection("home");
  if (elements.welcomeEyebrow) {
    const name = next?.identity?.displayName || next?.identity?.username || "Benutzer";
    elements.welcomeEyebrow.textContent = "Guten Tag, " + name;
  }
  const bootstrapStartedAt = ulcPerf.now();
  // F2: the synchronous reset phase cannot paint or receive user input.
  // Batch only the common navigation DOM refresh, not per-module state or
  // server access checks. Flush before yielding; every async result still
  // updates availability immediately using the same permission predicates.
  let pending;
  ulcBootstrapNavigationBatch = true;
  try {
    pending = Promise.all([
      bootstrapCountdown(),
      bootstrapMasterdata(),
      bootstrapVideoLabStatistics(),
      bootstrapUserAdmin(),
      bootstrapSelfRegistration(),
      bootstrapKindertraining(),
      bootstrapU12(),
      bootstrapU14(),
      bootstrapKids(),
      bootstrapExerciseCatalog(),
      bootstrapTrainingBlocks(),
      bootstrapTrainingPlans(),
      bootstrapTrainingDocumentation(),
    ]);
  } finally {
    ulcBootstrapNavigationBatch = false;
    refreshAppNavigation();
  }
  await pending;
  if(userAdminReady)document.dispatchEvent(new Event("ulc-ap15-home-open"));
  refreshTrainingBlockCatalogDependency();
  ulcPerf.record("startup.modules", ulcPerf.now() - bootstrapStartedAt);
}

${ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT}${ULC_IRG_WEEKLY_CONTROLLER_SCRIPT}async function bootstrapCountdown() {
  countdownReady = false;
  refreshControls();
  showMessage(elements.appMessage, "");
  try {
    const payload = await requestJson("/api/modules/countdown");
    countdownReady =
      payload?.module?.moduleId === "countdown" &&
      payload?.module?.capability === "countdown:view" &&
      payload?.access?.view === true;
    if (!countdownReady) throw new Error("INVALID_COUNTDOWN_CONTRACT");
  } catch (error) {
    countdownReady = false;
    showMessage(
      elements.appMessage,
      error?.status === 403
        ? "Für den Countdown fehlt die Berechtigung."
        : "Der Countdown ist derzeit nicht verfügbar.",
    );
  }
  refreshControls();
  refreshAppAvailability();
}

async function bootstrapVideoLabStatistics() {
  const epoch = videoLabStatisticsEpoch;
  videoLabStatisticsReady = false;
  videoLabConnectionReady = false;
  const [stats,link] = await Promise.all([
    requestJson("/api/modules/videolab/statistics/access").catch(()=>null),
    requestJson("/api/modules/videolab/link/access").catch(()=>null),
  ]);
  if(epoch!==videoLabStatisticsEpoch)return;
  videoLabStatisticsReady=stats?.view===true;
  videoLabConnectionReady=link?.view===true;
  refreshAppAvailability();
}

async function bootstrapMasterdata() {
  masterdataReady = false;
  masterdataCanEdit = false;
  masterdataDelegatedEdit = false;
  masterdataGroupEditIds = [];
  masterdataGroupOnly = false;
  setMasterdataOptionsEnabled(false);
  refreshAppAvailability();
  showMessage(elements.masterdataMessage, "");
  try {
    const payload = await requestJson("/api/modules/athletes");
    masterdataReady =
      payload?.module?.moduleId === "athletes" &&
      payload?.module?.capabilities?.view === "athletes:view" &&
      payload?.module?.capabilities?.edit === "athletes:edit" &&
      payload?.access?.view === true;
    masterdataDelegatedEdit = masterdataReady && payload?.access?.delegatedSubject===true && payload?.access?.edit===true;
    masterdataCanEdit = masterdataReady && payload?.access?.edit === true && payload?.access?.delegatedSubject!==true;
    masterdataGroupEditIds = masterdataReady && payload?.access?.groupEdit === true && Array.isArray(payload?.access?.groupIds) ? payload.access.groupIds.filter(id=>typeof id==="string") : [];
    masterdataGroupOnly = masterdataReady && (payload?.access?.groupOnly === true || payload?.access?.delegatedSubject===true);
    if (!masterdataReady) throw new Error("INVALID_MASTERDATA_CONTRACT");
    // Capability arrives with existing auth bootstrap; no extra login GET.
    setMasterdataOptionsEnabled(payload?.module?.optionsEnabled===true);
  } catch (error) {
    masterdataReady = false;
    masterdataCanEdit = false;
  masterdataDelegatedEdit = false;
  masterdataGroupEditIds = [];
  masterdataGroupOnly = false;
    setMasterdataOptionsEnabled(false);
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Für Stammdaten fehlt die Berechtigung."
        : "Stammdaten sind derzeit nicht verfügbar.",
    );
  }
  refreshAppAvailability();
}

function isAppNavigationAvailable(section) {
  if (section === "home") return true;
  if (section === "masterdata") return masterdataReady;
  if (section === "users") return userAdminReady;
  if (section === "registration") return selfRegistrationReady;
  if (section === "attendance") return selfRegistrationReady || u12Ready || u14Ready || kidsReady ||
    (kindertrainingReady && findAttendanceTrainingGroup("kindertraining") !== null);
  if (section === "kindertraining") return kindertrainingReady;
  if (section === "u12") return u12Ready;
  if (section === "u14") return u14Ready;
  if (section === "kids") return kidsReady;
  if (section === "exercise-catalog") return exerciseCatalogReady;
  if (section === "training-blocks") return trainingBlocksReady;
  if (section === "training-plans") return trainingPlansReady;
  if (section === "training-documentation") return trainingDocumentationReady;
  // No standalone install link remains. Expose VideoLab only when at least
  // one of its existing independently gated destinations is available.
  if (section === "useful") return masterdataReady || videoLabConnectionReady || videoLabStatisticsReady;
  if (section === "video-statistics") return videoLabStatisticsReady;
  if (section === "countdown") return countdownReady;
  return false;
}

function refreshAppNavigation() {
  if (ulcBootstrapNavigationBatch) return;
  const fixedSections = new Set(APP_NAV_FIXED);
  let secondaryAvailable = 0;
  for (const control of document.querySelectorAll("[data-nav-view]")) {
    const section = control.dataset.navView || "";
    const available = isAppNavigationAvailable(section);
    const fixed = fixedSections.has(section);
    // Keep the three core destinations in fixed positions, even when permission-gated.
    control.hidden = !fixed && !available;
    control.disabled = !available;
    if (!fixed && available) secondaryAvailable += 1;
  }
  for (const group of elements.appNavOverflow?.querySelectorAll("[data-nav-group]") ?? []) {
    const hasVisibleItems = [...group.querySelectorAll("[data-nav-view]")]
      .some(control => !control.hidden && !control.disabled);
    group.hidden = !hasVisibleItems;
  }
  const hasOverflow = secondaryAvailable > 0 || elements.appSignOut !== null;
  if (!isAppNavigationAvailable("attendance")) setAppNavAttendanceOpen(false);
  if (!hasOverflow) appNavMoreOpen = false;
  if (elements.appNavMore) {
    elements.appNavMore.hidden = !hasOverflow;
    elements.appNavMore.setAttribute("aria-expanded", hasOverflow && appNavMoreOpen ? "true" : "false");
  }
  if (elements.appNavOverflow) {
    elements.appNavOverflow.hidden = !hasOverflow || !appNavMoreOpen;
  }
  const activeSection =
    document.querySelector("[data-app-section]:not([hidden])")?.dataset.appSection ||
    "home";
  syncAppNavigationActive(activeSection);
}

function findAttendanceTrainingGroup(kind) {
  if (!kindertrainingReady) return null;
  return kindertrainingGroups.find((group) => {
    const name = group.name.trim().toLocaleLowerCase("de-AT");
    if (kind === "kindertraining") return name === "kindertraining";
    // Attendance remains available in both modes. Self-registration changes
    // who submits intentions; trainers must still record actual attendance.
    if (kind === "irrgeher") return group.id === "ulc-linz-irg";
    return false;
  }) || null;
}

function syncKindertrainingCategoryShortcut() {
  const control = document.querySelector("#kindertraining-categories");
  if (!control) return;
  const group = findAttendanceTrainingGroup("kindertraining");
  control.hidden = !group || elements.kindertrainingGroup?.value !== group.id;
}

function setAppNavAttendanceOpen(open) {
  if (open && isAppNavigationAvailable("attendance")) setAppNavMoreOpen(false);
  appNavAttendanceOpen = !!open && isAppNavigationAvailable("attendance");
  elements.appNavAttendance?.setAttribute(
    "aria-expanded", appNavAttendanceOpen ? "true" : "false",
  );
  if (elements.appNavAttendanceMenu) {
    elements.appNavAttendanceMenu.hidden = !appNavAttendanceOpen;
  }
  if (appNavAttendanceOpen) void refreshAttendanceCalendarGroups();
}

function retryKidsAttendanceFromMenu() {
  // P05 bootstraps modules concurrently; a single transient Kids GET error
  // must not permanently hide an otherwise permitted attendance destination.
  // Repeat only on explicit menu opening and only once per signed-in session.
  // bootstrapKids reuses the authenticated GET, exact response-contract check,
  // session-generation guard and server-scoped access; never unhide by fiat.
  if (kidsAttendanceMenuRecheckUsed || kidsReady) return;
  kidsAttendanceMenuRecheckUsed = true;
  void bootstrapKids();
}

async function navigateToAttendanceGroup(kind) {
  const group = findAttendanceTrainingGroup(kind);
  if (!group || kindertrainingLoading || kindertrainingWeekSaving ||
      !elements.kindertrainingGroup) return;
  if (!(await navigateAppSection("kindertraining", { deferKindertrainingLoad: true }))) return;
  if (elements.kindertrainingGroup.value !== group.id) {
    elements.kindertrainingGroup.value = group.id;
    await handleKindertrainingWeekGroupChange();
  } else if (kindertrainingLoadedGroupId !== group.id) {
    await loadKindertrainingWeek();
  }
}

function setAppNavMoreOpen(open) {
  if (open) setAppNavAttendanceOpen(false);
  const hasOverflow =
    [...(elements.appNavOverflow?.querySelectorAll("[data-nav-view]") ?? [])]
      .some(control => !control.hidden && !control.disabled) ||
    elements.appSignOut !== null;
  appNavMoreOpen = hasOverflow && open;
  if (elements.appNavMore) {
    elements.appNavMore.setAttribute("aria-expanded", appNavMoreOpen ? "true" : "false");
  }
  if (elements.appNavOverflow) {
    elements.appNavOverflow.hidden = !appNavMoreOpen;
  }
  // Hierarchies stay visible; headings are not collapsible controls.
}

function syncAppNavigationActive(section) {
  const navigationSection = ["u12", "u14", "kids", "kindertraining", "registration"].includes(section) ? "attendance" : section;
  for (const control of document.querySelectorAll("[data-nav-view]")) {
    control.classList.toggle(
      "is-active",
      control.dataset.navView === navigationSection,
    );
  }
  const overflowActive = [
    ...(elements.appNavOverflow?.querySelectorAll("[data-nav-view]") ?? []),
  ].some((control) => control.dataset.navView === navigationSection);
  elements.appNavMore?.classList.toggle("is-active", overflowActive);
  for (const group of elements.appNavOverflow?.querySelectorAll("[data-nav-group]") ?? []) {
    group.classList.toggle("is-active", [...group.querySelectorAll("[data-nav-view]")]
      .some(control => control.dataset.navView === navigationSection));
  }
}

function refreshAppAvailability() {
  refreshAppNavigation();
  const profileTab = document.querySelector('[data-masterdata-tab="role-profiles"]');
  if (profileTab) {
    profileTab.hidden = !(userAdminReady && masterdataReady);
    if (profileTab.hidden && profileTab.classList.contains("is-active")) showMasterdataTab("athletes");
  }
  const connect=document.getElementById("vl-connect");
  if(connect){connect.hidden=!videoLabConnectionReady;connect.disabled=!videoLabConnectionReady;}
  const connectionStatus = document.getElementById("vl-connect-status");
  if (connectionStatus) connectionStatus.hidden = !videoLabConnectionReady;
  const masterdataShortcut = document.getElementById("vl-masterdata");
  if (masterdataShortcut) {
    masterdataShortcut.hidden = !masterdataReady;
    masterdataShortcut.disabled = !masterdataReady;
  }
  for (const control of document.querySelectorAll('[data-open-view="video-statistics"]')) {
    control.hidden = !videoLabStatisticsReady;
    control.disabled = !videoLabStatisticsReady;
  }
  // Home is a shortcut to the SAME server-derived module availability as
  // navigation. Hide unavailable cards completely, not just their buttons.
  // Initial cards are hidden until module access checks finish; no new
  // permission or backend decision is introduced by this presentation.
  for (const card of document.querySelectorAll("[data-dashboard-view]")) {
    card.hidden = !isAppNavigationAvailable(card.dataset.dashboardView || "");
  }
  for (const choice of document.querySelectorAll("[data-attendance-target]")) {
    const target = choice.dataset.attendanceTarget || "";
    const available = target === "registration" ? selfRegistrationReady :
      target === "u12" ? u12Ready :
      target === "u14" ? u14Ready :
      target === "kids" ? kidsReady :
      target === "categories" ? (u12Ready || kindertrainingReady || u14Ready) :
      target === "kindertraining" &&
      findAttendanceTrainingGroup(choice.dataset.attendanceGroup || "") !== null;
    choice.hidden = !available;
    choice.disabled = !available;
  }
  for (const control of document.querySelectorAll("[data-youth-category-area]")) {
    const area = control.dataset.youthCategoryArea;
    const available = area === "u12" ? u12Ready :
      area === "kindertraining" ? (kidsReady || kindertrainingReady) :
      area === "u14" && u14Ready;
    control.disabled = !available;
    control.hidden = !available;
  }
  syncKindertrainingCategoryShortcut();
  const attendanceQuickAction = document.querySelector("#attendance-quick-action");
  if (attendanceQuickAction) attendanceQuickAction.disabled =
    !isAppNavigationAvailable("attendance");
  for (const control of [
    elements.registrationWeekPrev,
    elements.registrationWeekNext,
    elements.registrationWeekCurrent,
    elements.registrationReload,
  ]) {
    if (control) {
      control.disabled =
        selfRegistrationLoading || selfRegistrationSavingKeys.size > 0;
    }
  }
  refreshTrainingBlockControls();
  refreshTrainingPlanControls();
  refreshTrainingDocumentationControls();
  if (elements.exerciseCatalogQuickAction) {
    elements.exerciseCatalogQuickAction.disabled = !exerciseCatalogReady;
  }
  if (elements.exerciseCatalogAccessLabel) {
    elements.exerciseCatalogAccessLabel.textContent = exerciseCatalogReady
      ? exerciseCatalogCanEdit
        ? "Lesen und Bearbeiten freigeschaltet."
        : "Lesen und Favoriten freigeschaltet."
      : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
  if (elements.countdownQuickAction) {
    elements.countdownQuickAction.disabled = !countdownReady;
  }
  if (elements.countdownAccessLabel) {
    elements.countdownAccessLabel.textContent = countdownReady
      ? "Für deinen Benutzer freigeschaltet."
      : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
  if (elements.registrationQuickAction) {
    elements.registrationQuickAction.disabled = !selfRegistrationReady;
  }
  if (elements.registrationAccessLabel) {
    elements.registrationAccessLabel.textContent = selfRegistrationReady
      ? "Für deine Athleten-Identität freigeschaltet."
      : "Nur mit einem verknüpften Athletenkonto verfügbar.";
  }
  const u12QuickAction = document.querySelector("#u12-quick-action");
  if (u12QuickAction) u12QuickAction.disabled = !u12Ready;
  if (typeof refreshU12Controls === "function") refreshU12Controls();
  if (elements.kindertrainingQuickAction) {
    elements.kindertrainingQuickAction.disabled = !kindertrainingReady;
  }
  if (elements.kindertrainingAccessLabel) {
    elements.kindertrainingAccessLabel.textContent = kindertrainingReady
      ? "Für deinen Benutzer freigeschaltet."
      : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
  if (elements.masterdataQuickAction) {
    elements.masterdataQuickAction.disabled = !masterdataReady;
  }
  if (elements.masterdataImportOpen) {
    elements.masterdataImportOpen.disabled =
      !masterdataReady || !masterdataCanEdit || masterdataExchangeBusy;
  }
  if (elements.masterdataTemplate) {
    elements.masterdataTemplate.disabled = !masterdataReady || masterdataGroupOnly || masterdataExchangeBusy;
  }
  if (elements.masterdataExport) {
    elements.masterdataExport.disabled = !masterdataReady || masterdataGroupOnly || masterdataExchangeBusy;
  }
  if (elements.masterdataImportApply) {
    const changes =
      (masterdataImportPreviewData?.summary?.create || 0) +
      (masterdataImportPreviewData?.summary?.update || 0);
    elements.masterdataImportApply.disabled =
      masterdataExchangeBusy ||
      !masterdataCanEdit ||
      masterdataImportPreviewToken === null ||
      masterdataImportFileDraft === null ||
      (masterdataImportPreviewData?.summary?.errors || 0) > 0 ||
      changes === 0;
  }
  if (elements.masterdataImportLog) {
    elements.masterdataImportLog.disabled =
      masterdataExchangeBusy || masterdataImportResultData === null;
  }
  if(elements.athleteNew) elements.athleteNew.disabled = !masterdataReady || !masterdataCanCreatePerson();
  if(elements.trainerNew) elements.trainerNew.disabled = !masterdataReady || !masterdataCanCreatePerson();
  if(elements.groupNew) elements.groupNew.disabled = !masterdataReady || !masterdataCanEdit;
  if (elements.masterdataAccessLabel) {
    elements.masterdataAccessLabel.textContent = masterdataReady
      ? masterdataCanEdit
        ? "Lesen und Bearbeiten freigeschaltet."
        : masterdataDelegatedEdit ? "Freigegebene Athleten und Kontakte bearbeiten." : masterdataGroupEditIds.length ? "Personen in eigenen Gruppen bearbeiten." : "Nur Lesen freigeschaltet."
      : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
}

// Use the very same Masterdata navigation guard and tab controller as the
// existing menu. A stale completion must not select a tab in another session.
async function openVideoLabMasterdata() {
  const shortcut = document.getElementById("vl-masterdata");
  if (!masterdataReady || !shortcut || shortcut.hidden || shortcut.disabled) return;
  const generation = masterdataSessionGeneration;
  if (!(await navigateAppSection("masterdata"))) return;
  if (generation !== masterdataSessionGeneration || !masterdataReady ||
      document.querySelector("[data-app-section]:not([hidden])")?.dataset.appSection !== "masterdata") return;
  showMasterdataTab("video-disciplines");
}

function syncCountdownViewportInsets() {
  const header = document.querySelector(".app-header");
  const nav = document.querySelector(".app-nav");
  if (!header || !nav) return;
  document.documentElement.style.setProperty(
    "--countdown-top-inset", Math.ceil(header.getBoundingClientRect().height) + "px",
  );
  document.documentElement.style.setProperty(
    "--countdown-bottom-inset", Math.ceil(nav.getBoundingClientRect().height) + "px",
  );
}

window.addEventListener("resize", () => {
  if (document.body.classList.contains("countdown-screen-active")) {
    syncCountdownViewportInsets();
  }
});

function showAppSection(section) {
  const allowed =
    section === "home" ||
    (section === "useful" && (masterdataReady || videoLabConnectionReady || videoLabStatisticsReady)) ||
    (section === "countdown" && countdownReady) ||
    (section === "video-statistics" && videoLabStatisticsReady) ||
    (section === "masterdata" && masterdataReady) ||
    (section === "users" && userAdminReady) ||
    (section === "registration" && selfRegistrationReady) ||
    (section === "kindertraining" && kindertrainingReady) ||
    (section === "u12" && u12Ready) ||
    (section === "u14" && u14Ready) ||
    (section === "kids" && kidsReady) ||
    (section === "exercise-catalog" && exerciseCatalogReady) ||
    (section === "training-blocks" && trainingBlocksReady) ||
    (section === "training-plans" && trainingPlansReady) ||
    (section === "training-documentation" && trainingDocumentationReady);
  const target = allowed ? section : "home";
  // Measure only the actual DOM/scroll section switch after ALL async leave
  // guards have finished. The common showAppSection path also covers
  // "Planung → Dokumentation" shortcuts that bypass navigateAppSection.
  const previous = document.querySelector("[data-app-section]:not([hidden])")?.dataset.appSection;
  const navStartedAt = typeof ulcPerf !== "undefined" && previous !== target
    ? ulcPerf.now() : null;
  if (target !== "countdown") closeCountdownSettings();
  if (target !== "masterdata") closeMasterdataListDialogs();
  if (target !== "users" && typeof closeUserAdminListFilter === "function") closeUserAdminListFilter();
  if (target !== "exercise-catalog" && typeof closeExerciseCatalogActions === "function") closeExerciseCatalogActions();
  if (target !== "training-blocks" && typeof closeTrainingBlockFilterDialog === "function") closeTrainingBlockFilterDialog();
  document.body.classList.toggle("countdown-screen-active", target === "countdown");
  if (target === "countdown") syncCountdownViewportInsets();
  for (const candidate of document.querySelectorAll("[data-app-section]")) {
    candidate.hidden = candidate.dataset.appSection !== target;
  }
  setAppNavMoreOpen(false);
  setAppNavAttendanceOpen(false);
  syncAppNavigationActive(target);
  if (target === "countdown") {
    window.scrollTo({ top: 0, behavior: "instant" });
  } else if (target !== "home") {
    document.querySelector("[data-app-section='" + target + "']")?.scrollIntoView({ block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (navStartedAt !== null) {
    ulcPerf.record(ulcPerf.navigationLabel(target), ulcPerf.now() - navStartedAt);
  }
  if (target === "home" && userAdminReady) document.dispatchEvent(new Event("ulc-ap15-home-open"));
  if (target === "video-statistics") document.dispatchEvent(new Event("ulc-videolab-statistics-open"));
  if (target === "masterdata") void loadMasterdata();
  if (target === "users") void prepareUserAdminView();
  if (target === "registration") prepareSelfRegistrationView();
  if (target === "kindertraining") prepareKindertrainingView();
  if (target === "u12") prepareU12View();
  if (target === "u14") prepareU14View();
  if (target === "kids") prepareKidsView();
  if (target === "exercise-catalog") prepareExerciseCatalogView();
  if (target === "training-blocks") prepareTrainingBlocksView();
  if (target === "training-plans") prepareTrainingPlansView();
  if (target === "training-documentation") prepareTrainingDocumentationView();
}

function prepareKindertrainingView() {
  const choices = kindertrainingGroups.filter(group => group.id !== "ulc-linz-irg");
  if (elements.kindertrainingDate && !elements.kindertrainingDate.value) {
    elements.kindertrainingDate.value = localIsoDate(new Date());
  }
  if (
    elements.kindertrainingGroup &&
    !elements.kindertrainingGroup.value &&
    choices.length === 1
  ) {
    elements.kindertrainingGroup.value = choices[0].id;
  }
}

function renderKindertrainingGroups() {
  const choices = kindertrainingGroups.filter(group => group.id !== "ulc-linz-irg");
  const select = elements.kindertrainingGroup;
  if (!select) return;
  const selected = select.value;
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Gruppe wählen";
  select.append(placeholder);
  for (const group of choices) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent =
      group.shortName && group.shortName.length > 0
        ? group.name + " (" + group.shortName + ")"
        : group.name;
    select.append(option);
  }
  if (choices.some((group) => group.id === selected)) {
    select.value = selected;
  } else if (choices.length === 1) {
    select.value = choices[0].id;
  }
  select.disabled = !kindertrainingReady || choices.length === 0;
  syncKindertrainingCategoryShortcut();
  if (elements.kindertrainingLoad) {
    elements.kindertrainingLoad.disabled =
      !kindertrainingReady || choices.length === 0;
  }
}



function isKindertrainingSnapshot(snapshot, groupId, sessionDate) {
  if (
    snapshot === null ||
    typeof snapshot !== "object" ||
    snapshot?.group?.id !== groupId ||
    !["trainer_roll_call", "self_registration"].includes(
      snapshot?.group?.attendanceMode,
    ) ||
    snapshot?.sessionDate !== sessionDate ||
    !Array.isArray(snapshot?.participants)
  ) {
    return false;
  }
  if (
    snapshot.session !== null &&
    (typeof snapshot.session?.id !== "string" ||
      typeof snapshot.session?.revision !== "string" ||
      !/^\\d+$/.test(snapshot.session.revision) ||
      !["scheduled", "cancelled"].includes(snapshot.session?.state) ||
      (snapshot.session?.note !== null &&
        typeof snapshot.session?.note !== "string"))
  ) {
    return false;
  }
  const ids = new Set();
  for (const participant of snapshot.participants) {
    if (
      typeof participant?.athleteId !== "string" ||
      participant.athleteId.length === 0 ||
      typeof participant?.firstName !== "string" ||
      typeof participant?.lastName !== "string" ||
      !["unknown", "attending", "not_attending", "maybe"].includes(
        participant?.intention,
      ) ||
      !(
        participant?.registrationRevision === null ||
        (Number.isSafeInteger(participant?.registrationRevision) &&
          participant.registrationRevision >= 1)
      ) ||
      !["open", "present", "excused", "absent"].includes(participant?.status) ||
      ids.has(participant.athleteId)
    ) {
      return false;
    }
    ids.add(participant.athleteId);
  }
  return true;
}









function localIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function germanDate(value) {
  const parts = String(value).split("-");
  return parts.length === 3
    ? parts[2] + "." + parts[1] + "." + parts[0]
    : String(value);
}

${ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT}${ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT}function openCountdownSettings() {
  const dialog = elements.countdownSettingsDialog;
  if (!dialog || dialog.open) return;
  dialog.showModal();
  elements.countdownSettingsClose?.focus();
}

function closeCountdownSettings() {
  const dialog = elements.countdownSettingsDialog;
  if (dialog?.open) dialog.close();
}

function handleSettingsInput() {
  const settings = readSettings();
  if (settings !== null) {
    saveSettings(settings);
    renderEstimatedTotal(settings);
    if (runMode === "idle") renderIdle(settings);
  }
}

async function startCountdown() {
  if (!countdownReady || busy || runMode === "running" || runMode === "paused") return;
  // Stop preserves the original server timeline and cue position. Start must
  // resume the same session, not re-fetch a plan or replay preparation cues.
  if (runMode === "stopped" && plan !== null) {
    runMode = "running";
    resumedAt = performance.now();
    renderAt(elapsedBeforeRunMs / 1000);
    refreshControls();
    startTicker();
    void acquireWakeLock();
    return;
  }
  const settings = readSettings();
  if (settings === null) {
    showMessage(elements.appMessage, "Bitte gültige Countdown-Einstellungen eingeben.");
    return;
  }

  setBusy(true);
  lockSettings(true);
  showMessage(elements.appMessage, "");
  try {
    saveSettings(settings);
    const nextPlan = await requestJson("/api/modules/countdown/plan", {
      method: "POST",
      body: JSON.stringify({
        rounds: settings.rounds,
        workSeconds: settings.workSeconds,
        restSeconds: settings.restSeconds,
        workAnnouncementIntervalSeconds: settings.workAnnouncementIntervalSeconds,
        restAnnouncementIntervalSeconds: settings.restAnnouncementIntervalSeconds,
      }),
    });
    if (
      nextPlan?.configuration?.totalSeconds <= 0 ||
      !Array.isArray(nextPlan?.timeline)
    ) {
      throw new Error("INVALID_COUNTDOWN_PLAN");
    }

    plan = nextPlan;
    runMode = "running";
    elapsedBeforeRunMs = 0;
    resumedAt = performance.now();
    cueIndex = 0;
    refreshControls();
    renderAt(0);
    processCues(0);
    startTicker();
    void acquireWakeLock();
  } catch (error) {
    plan = null;
    runMode = "idle";
    showMessage(
      elements.appMessage,
      error?.status === 400
        ? "Die Countdown-Einstellungen sind ungültig."
        : error?.status === 403
          ? "Für den Countdown fehlt die Berechtigung."
          : "Der Countdown konnte nicht gestartet werden.",
    );
    lockSettings(false);
    refreshControls();
  } finally {
    setBusy(false);
  }
}

function togglePause() {
  if (runMode === "running") {
    elapsedBeforeRunMs = currentElapsedMs();
    runMode = "paused";
    stopTicker();
    cancelSpeech();
    void releaseWakeLock();
    renderAt(elapsedBeforeRunMs / 1000);
    refreshControls();
    return;
  }
  if (runMode === "paused") {
    runMode = "running";
    resumedAt = performance.now();
    startTicker();
    void acquireWakeLock();
    refreshControls();
  }
}

function stopCountdown() {
  if (runMode !== "running" && runMode !== "paused") return;
  elapsedBeforeRunMs = currentElapsedMs();
  runMode = "stopped";
  stopTicker();
  cancelSpeech();
  void releaseWakeLock();
  renderAt(elapsedBeforeRunMs / 1000);
  refreshControls();
}

function resetCountdown() {
  stopTicker();
  cancelSpeech();
  void releaseWakeLock();
  plan = null;
  runMode = "idle";
  elapsedBeforeRunMs = 0;
  resumedAt = 0;
  cueIndex = 0;
  lockSettings(false);
  renderIdle();
  refreshControls();
}

function startTicker() {
  stopTicker();
  timerHandle = window.setInterval(tick, 100);
  tick();
}

function stopTicker() {
  if (timerHandle !== null) {
    window.clearInterval(timerHandle);
    timerHandle = null;
  }
}

function tick() {
  if (runMode !== "running" || plan === null) return;
  const elapsedSeconds = currentElapsedMs() / 1000;
  processCues(elapsedSeconds);
  renderAt(elapsedSeconds);
  if (elapsedSeconds >= plan.configuration.totalSeconds) {
    finishCountdown();
  }
}

function finishCountdown() {
  if (plan === null) return;
  elapsedBeforeRunMs = plan.configuration.totalSeconds * 1000;
  runMode = "finished";
  stopTicker();
  renderAt(plan.configuration.totalSeconds);
  lockSettings(false);
  refreshControls();
  void releaseWakeLock();
}

function currentElapsedMs() {
  if (runMode !== "running") return elapsedBeforeRunMs;
  return elapsedBeforeRunMs + Math.max(0, performance.now() - resumedAt);
}

function processCues(elapsedSeconds) {
  if (plan === null) return;
  while (
    cueIndex < plan.timeline.length &&
    Number(plan.timeline[cueIndex]?.atSecond) <= elapsedSeconds + 0.05
  ) {
    const cue = plan.timeline[cueIndex];
    const cueTime = Number(cue?.atSecond);
    const lag = elapsedSeconds - cueTime;
    if (lag <= 0.8 || cue?.type === "finished") {
      speakCue(cue);
    }
    cueIndex += 1;
  }
}

function speakCue(cue) {
  if (!elements.speechEnabled?.checked || !("speechSynthesis" in window)) return;
  let text = "";
  if (cue?.type === "count") text = String(cue.value);
  if (cue?.type === "start") text = "Los";
  if (cue?.type === "remaining") text = String(cue.remainingSeconds);
  if (cue?.type === "finished") text = "Fertig";
  if (text.length === 0) return;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "de-AT";
  utterance.rate = 1;
  const voice = preferredGermanVoice();
  if (voice !== null) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function preferredGermanVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang.toLowerCase() === "de-at") ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith("de")) ??
    null
  );
}

function cancelSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function renderAt(elapsedSeconds) {
  if (plan === null) {
    renderIdle();
    return;
  }
  const snapshot = localSnapshot(plan.configuration, elapsedSeconds);
  if (elements.timerStage) {
    elements.timerStage.dataset.phase = snapshot.phase;
    elements.timerStage.dataset.mode = runMode;
  }
  if (elements.phaseLabel) {
    elements.phaseLabel.textContent = runMode === "stopped"
      ? "Gestoppt" : phaseLabel(snapshot.phase);
  }
  if (elements.roundLabel) {
    elements.roundLabel.textContent =
      "Übung " + String(snapshot.round) + " / " + String(snapshot.rounds);
  }
  if (elements.timerValue) {
    elements.timerValue.textContent =
      snapshot.phase === "prepare"
        ? String(snapshot.remainingSeconds)
        : formatClock(snapshot.remainingSeconds);
  }
  if (elements.timerHint) {
    elements.timerHint.textContent = runMode === "stopped"
      ? "Mit Start an dieser Stelle fortsetzen."
      : phaseHint(snapshot.phase);
  }
}

function localSnapshot(configuration, elapsedSeconds) {
  const elapsed = Math.max(0, Math.min(Number(elapsedSeconds), configuration.totalSeconds));
  if (elapsed >= configuration.totalSeconds) {
    return {
      phase: "finished",
      round: configuration.rounds,
      rounds: configuration.rounds,
      remainingSeconds: 0,
    };
  }
  if (elapsed < PREPARATION_SECONDS) {
    return {
      phase: "prepare",
      round: 1,
      rounds: configuration.rounds,
      remainingSeconds: Math.ceil(PREPARATION_SECONDS - elapsed),
    };
  }

  let cursor = PREPARATION_SECONDS;
  for (let round = 1; round <= configuration.rounds; round += 1) {
    const workEnd = cursor + configuration.workSeconds;
    if (elapsed < workEnd) {
      return {
        phase: "work",
        round,
        rounds: configuration.rounds,
        remainingSeconds: Math.ceil(workEnd - elapsed),
      };
    }
    cursor = workEnd;
    if (round === configuration.rounds) break;
    const restEnd = cursor + configuration.restSeconds;
    if (elapsed < restEnd) {
      return {
        phase: "rest",
        round,
        rounds: configuration.rounds,
        remainingSeconds: Math.ceil(restEnd - elapsed),
      };
    }
    cursor = restEnd;
  }

  return {
    phase: "finished",
    round: configuration.rounds,
    rounds: configuration.rounds,
    remainingSeconds: 0,
  };
}

function renderIdle(settings = readSettings() ?? defaultSettings) {
  if (elements.timerStage) {
    elements.timerStage.dataset.phase = "idle";
    elements.timerStage.dataset.mode = "idle";
  }
  if (elements.phaseLabel) elements.phaseLabel.textContent = "Bereit";
  if (elements.roundLabel) {
    elements.roundLabel.textContent = "Übung 1 / " + String(settings.rounds);
  }
  if (elements.timerValue) elements.timerValue.textContent = formatClock(settings.workSeconds);
  if (elements.timerHint) elements.timerHint.textContent = "3, 2, 1 – Los";
  renderEstimatedTotal(settings);
}

function phaseLabel(phase) {
  if (phase === "prepare") return "Vorbereitung";
  if (phase === "work") return "Belastung";
  if (phase === "rest") return "Pause";
  if (phase === "finished") return "Fertig";
  return "Bereit";
}

function phaseHint(phase) {
  if (phase === "prepare") return "Gleich geht es los.";
  if (phase === "work") return "Belastung";
  if (phase === "rest") return "Erholen";
  if (phase === "finished") return "Training abgeschlossen.";
  return "Einstellungen prüfen und starten.";
}

function refreshControls() {
  if (elements.startButton) {
    elements.startButton.disabled =
      !countdownReady || busy || runMode === "running" || runMode === "paused";
    elements.startButton.textContent = runMode === "finished"
      ? "Neu starten"
      : runMode === "stopped" ? "Fortsetzen" : "Start";
  }
  if (elements.pauseButton) {
    elements.pauseButton.hidden = runMode !== "running" && runMode !== "paused";
    elements.pauseButton.textContent = runMode === "paused" ? "Weiter" : "Pause";
    elements.pauseButton.disabled = busy;
  }
  if (elements.stopButton) {
    elements.stopButton.hidden = runMode !== "running" && runMode !== "paused";
    elements.stopButton.disabled = busy;
  }
  if (elements.resetButton) {
    elements.resetButton.disabled = busy || runMode === "idle";
  }
}

function lockSettings(locked) {
  elements.settingsPanel?.classList.toggle("is-locked", locked);
  for (const control of elements.settingsForm?.querySelectorAll("input") ?? []) {
    control.disabled = locked;
  }
}

function readSettings() {
  const settings = {
    rounds: integerValue(elements.rounds),
    workSeconds: integerValue(elements.workSeconds),
    restSeconds: integerValue(elements.restSeconds),
    workAnnouncementIntervalSeconds: integerValue(elements.workInterval),
    restAnnouncementIntervalSeconds: integerValue(elements.restInterval),
    speechEnabled: elements.speechEnabled?.checked === true,
  };
  if (
    settings.rounds === null ||
    settings.workSeconds === null ||
    settings.restSeconds === null ||
    settings.workAnnouncementIntervalSeconds === null ||
    settings.restAnnouncementIntervalSeconds === null ||
    settings.rounds < 1 ||
    settings.workSeconds < 1 ||
    settings.restSeconds < 0 ||
    settings.workAnnouncementIntervalSeconds < 0 ||
    settings.restAnnouncementIntervalSeconds < 0
  ) {
    return null;
  }
  return settings;
}

function integerValue(element) {
  const value = Number(element?.value);
  return Number.isSafeInteger(value) ? value : null;
}

function applySettings(settings) {
  if (elements.rounds) elements.rounds.value = String(settings.rounds);
  if (elements.workSeconds) elements.workSeconds.value = String(settings.workSeconds);
  if (elements.restSeconds) elements.restSeconds.value = String(settings.restSeconds);
  if (elements.workInterval) {
    elements.workInterval.value = String(settings.workAnnouncementIntervalSeconds);
  }
  if (elements.restInterval) {
    elements.restInterval.value = String(settings.restAnnouncementIntervalSeconds);
  }
  if (elements.speechEnabled) elements.speechEnabled.checked = settings.speechEnabled;
  renderEstimatedTotal(settings);
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw === null) return defaultSettings;
    const parsed = JSON.parse(raw);
    const candidate = {
      rounds: Number(parsed?.rounds),
      workSeconds: Number(parsed?.workSeconds),
      restSeconds: Number(parsed?.restSeconds),
      workAnnouncementIntervalSeconds: Number(parsed?.workAnnouncementIntervalSeconds),
      restAnnouncementIntervalSeconds: Number(parsed?.restAnnouncementIntervalSeconds),
      speechEnabled: parsed?.speechEnabled !== false,
    };
    if (
      Number.isSafeInteger(candidate.rounds) &&
      candidate.rounds >= 1 &&
      Number.isSafeInteger(candidate.workSeconds) &&
      candidate.workSeconds >= 1 &&
      Number.isSafeInteger(candidate.restSeconds) &&
      candidate.restSeconds >= 0 &&
      Number.isSafeInteger(candidate.workAnnouncementIntervalSeconds) &&
      candidate.workAnnouncementIntervalSeconds >= 0 &&
      Number.isSafeInteger(candidate.restAnnouncementIntervalSeconds) &&
      candidate.restAnnouncementIntervalSeconds >= 0
    ) {
      return candidate;
    }
  } catch {
    // Local settings are optional; fall back to safe defaults.
  }
  return defaultSettings;
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The countdown must remain usable if local storage is unavailable.
  }
}

function renderEstimatedTotal(settings) {
  const total =
    PREPARATION_SECONDS +
    settings.rounds * settings.workSeconds +
    Math.max(0, settings.rounds - 1) * settings.restSeconds;
  if (elements.totalDuration) {
    elements.totalDuration.textContent = "Gesamt: " + formatDuration(total);
  }
}

function formatClock(seconds) {
  const value = Math.max(0, Math.ceil(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const remainder = value % 60;
  return String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.ceil(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const remainder = value % 60;
  return String(minutes) + ":" + String(remainder).padStart(2, "0");
}

async function acquireWakeLock() {
  if (runMode !== "running" || !("wakeLock" in navigator)) return;
  const requestId = ++wakeLockRequestId;
  try {
    const requested = await navigator.wakeLock.request("screen");
    if (requestId !== wakeLockRequestId || runMode !== "running") {
      try {
        await requested.release();
      } catch {
        // A stale wake lock request is best effort only.
      }
      return;
    }
    wakeLock = requested;
  } catch {
    if (requestId === wakeLockRequestId) wakeLock = null;
  }
}

async function releaseWakeLock() {
  wakeLockRequestId += 1;
  const current = wakeLock;
  wakeLock = null;
  try {
    await current?.release();
  } catch {
    // Wake lock release is best effort.
  }
}

function showView(view) {
  videoLabStatisticsEpoch += 1;
  videoLabStatisticsReady = false;
  videoLabConnectionReady = false;
  // Every authentication-view transition invalidates VideoLab data and pending responses.
  document.dispatchEvent?.(new Event("ulc-videolab-session-reset"));
  document.dispatchEvent?.(new Event("ulc-role-profiles-session-reset"));
  document.dispatchEvent?.(new Event("ulc-ap15-session-reset"));
  if (view !== "app") {
    closeCountdownSettings();
    document.body.classList.remove("countdown-screen-active");
  }
  if (elements.loginView) elements.loginView.hidden = view !== "login";
  if (elements.passwordView) elements.passwordView.hidden = view !== "password";
  if (elements.appView) elements.appView.hidden = view !== "app";
  // A session may have zero module rights. Sign-out must never depend on the
  // permission-filtered navigation or its overflow menu.
  if (elements.headerSignOut) elements.headerSignOut.hidden = view !== "app";
}

function setBusy(next) {
  busy = next;
  for (const control of document.querySelectorAll("#login-view button, #login-view input, #password-view button, #password-view input")) {
    control.disabled = next;
  }
  refreshControls();
}

function setAuthenticatedAppInteractionLocked(locked) {
  if (!elements.appView) return;
  if (locked) {
    elements.appView.setAttribute("inert", "");
    elements.appView.setAttribute("aria-busy", "true");
    return;
  }
  elements.appView.removeAttribute("inert");
  elements.appView.removeAttribute("aria-busy");
}

function showMessage(element, message) {
  if (!element) return;
  element.hidden = message.length === 0;
  element.textContent = message;
}

// B13: coalesce *only* identical, simultaneously pending, plain module GETs.
// Every caller still independently parses its own Response clone. No response
// is cached, no auth endpoint/POST/custom headers/AbortSignal can be shared.
// The in-memory key is session-epoch scoped and removed on fetch settlement.
const ulcPendingModuleGetRequests = new Map();
async function requestJson(path, init = {}) {
  const requestStartedAt = ulcPerf.now();
  const metricGeneration = ulcPerf.epoch();
  const metricLabel = ulcPerf.apiLabel(path, init.method);
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (init.body !== undefined) headers.set("content-type", "application/json");
  const simpleModuleGet =
    typeof path === "string" && path.startsWith("/api/modules/") &&
    (init.method === undefined || String(init.method).toUpperCase() === "GET") &&
    init.body === undefined &&
    Object.keys(init).every((key) => key === "method");

  let response;
  try {
    if (simpleModuleGet) {
      const key = String(metricGeneration) + "\\n" + path;
      let pending = ulcPendingModuleGetRequests.get(key);
      if (!pending) {
        pending = fetch(path, { ...init, headers, credentials: "same-origin" });
        ulcPendingModuleGetRequests.set(key, pending);
        const remove = () => {
          if (ulcPendingModuleGetRequests.get(key) === pending)
            ulcPendingModuleGetRequests.delete(key);
        };
        // Both handlers resolve; rejected fetches cannot leave an unhandled
        // detached promise or prevent the next independent retry.
        void pending.then(remove, remove);
      }
      response = (await pending).clone();
    } else {
      response = await fetch(path, {
        ...init,
        headers,
        credentials: "same-origin",
      });
    }
  } catch {
    ulcPerf.recordStageStatus(path, "network", metricGeneration);
    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);
    const error = new Error("NETWORK_ERROR");
    error.status = 0;
    throw error;
  }

  ulcPerf.recordStageTiming(path, response.headers.get("server-timing"), metricGeneration);
  let payload = null;
  try {
    if (response.headers.get("content-type")?.includes("application/json")) {
      payload = await response.json();
    }
  } catch {
    payload = null;
  }

  if (!response.ok) {
    ulcPerf.recordStageStatus(path, response.status, metricGeneration);
    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);
    const error = new Error(payload?.error?.message || "HTTP_ERROR");
    error.status = response.status;
    error.code = payload?.error?.code || "HTTP_ERROR";
    // A verified plan writer can save the plan and only fail the subsequent
    // attributable usage booking. Preserve its exact revision for recovery;
    // never turn this 409 into a second create/update attempt.
    if (error.code === "ULC_TRAINING_PLAN_USAGE_INCOMPLETE") {
      error.planId = payload?.error?.planId;
      error.currentRevision = payload?.error?.currentRevision;
    }
    throw error;
  }
  ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, false, metricGeneration);
  return payload;
}
// Local, read-only operator diagnostics; opened only by an authenticated user.
const ulcPerfDialog = document.querySelector("#app-performance-dialog");
const ulcPerfOutput = document.querySelector("#app-performance-output");
document.querySelector("#app-performance-open")?.addEventListener("click", () => {
  if (!ulcPerfDialog || !ulcPerfOutput ||
      document.querySelector("#app-view")?.hidden !== false) return;
  ulcPerfOutput.value = JSON.stringify(window.ulcPerformanceReport(), null, 2);
  ulcPerfDialog.showModal();
});
document.querySelector("#app-performance-close")?.addEventListener("click", () => {
  ulcPerfDialog?.close();
});
document.querySelector("#app-performance-copy")?.addEventListener("click", async () => {
  if (!ulcPerfOutput || !ulcPerfDialog?.open) return;
  try {
    await navigator.clipboard.writeText(ulcPerfOutput.value);
  } catch {
    // Older Android browsers: keep the sanitized report selectable for manual copy.
    ulcPerfOutput.focus();
    ulcPerfOutput.select();
  }
});
// Browser installation: no offline or user-data caching.
const ulcInstallButton = document.querySelector("#app-install");
let ulcDeferredInstallPrompt = null;
const ulcIsStandalone = () => window.matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  ulcDeferredInstallPrompt = event;
  if (ulcInstallButton && !ulcIsStandalone()) ulcInstallButton.hidden = false;
});
ulcInstallButton?.addEventListener("click", async () => {
  if (!ulcDeferredInstallPrompt) return;
  const prompt = ulcDeferredInstallPrompt;
  ulcDeferredInstallPrompt = null;
  ulcInstallButton.hidden = true;
  try { await prompt.prompt(); await prompt.userChoice; } catch {
    // Browser menu remains available if the prompt is not accepted.
  }
});
window.addEventListener("appinstalled", () => {
  ulcDeferredInstallPrompt = null;
  if (ulcInstallButton) ulcInstallButton.hidden = true;
});
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

${ULC_REGISTRATION_CALENDAR_SCRIPT}
${ULC_VIDEOLAB_SCRIPT}
${ULC_VIDEOLAB_CATALOG_SCRIPT}
${ULC_AP15_ADMIN_SCRIPT}
${ULC_ROLE_PROFILE_SCRIPT}
${ULC_HELP_CENTER_SCRIPT}
`;

/**
 * P02: Versioned, PUBLIC code-only assets. Use separate deterministic fingerprints
 * (not a security signature) so a new deployment never reuses a stale JS/CSS
 * cache entry. Neither the HTML nor authenticated API responses are cacheable.
 *
 * The fingerprints are generated once per isolated Worker startup. The old
 * /app.js and /app.css paths remain no-store for legacy references.
 */
function ulcStaticAssetFingerprint(source: string): string {
  let left = 0x811c9dc5;
  let right = 0x7dc4e1f3;
  for (let i = 0; i < source.length; i++) {
    const code = source.charCodeAt(i);
    left = Math.imul(left ^ code, 0x01000193);
    right = Math.imul(right ^ code, 0x5bd1e995);
  }
  return (left >>> 0).toString(36) + "-" +
    (right >>> 0).toString(36) + "-" + source.length.toString(36);
}

export const ULC_LINZ_STATIC_ASSETS = Object.freeze({
  css: "/assets/ulc-app-" + ulcStaticAssetFingerprint(ULC_LINZ_APP_CORE_CSS) + ".css",
  js: "/assets/ulc-app-" + ulcStaticAssetFingerprint(ULC_LINZ_APP_SCRIPT) + ".js",
});
const ULC_LINZ_VERSIONED_HTML = ULC_LINZ_APP_HTML
  .replace('href="/app.css"', 'href="' + ULC_LINZ_STATIC_ASSETS.css + '"')
  .replace('src="/app.js"', 'src="' + ULC_LINZ_STATIC_ASSETS.js + '"');

export function generatedUiResponse(request: Request): Response | null {
  const pathname = new URL(request.url).pathname;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const pwaResponse = generatedPwaResponse(request);
  if (pwaResponse !== null) return pwaResponse;

  if (pathname === "/") {
    return staticResponse(
      ULC_LINZ_VERSIONED_HTML,
      "text/html; charset=utf-8",
      request.method === "HEAD",
      true,
    );
  }
  if (pathname === "/datenschutz" || pathname === "/datenschutz/") {
    return staticResponse(
      ULC_LINZ_PRIVACY_HTML,
      "text/html; charset=utf-8",
      request.method === "HEAD",
      true,
    );
  }
  if (pathname === ULC_LINZ_STATIC_ASSETS.css) {
    return staticResponse(
      ULC_LINZ_APP_CORE_CSS,
      "text/css; charset=utf-8",
      request.method === "HEAD",
      false,
      true,
    );
  }
  for (const key of ["catalog", "training", "users", "youth"] as const) {
    if (pathname === ULC_LINZ_DEFERRED_CSS_ASSETS[key]) {
      return staticResponse(
        ULC_LINZ_DEFERRED_CSS_CHUNKS[key],
        "text/css; charset=utf-8",
        request.method === "HEAD",
        false,
        true,
      );
    }
  }
  if (pathname === ULC_LINZ_STATIC_ASSETS.js) {
    return staticResponse(
      ULC_LINZ_APP_SCRIPT,
      "text/javascript; charset=utf-8",
      request.method === "HEAD",
      false,
      true,
    );
  }
  // Old, non-versioned aliases remain uncached to prevent stale responses.
  if (pathname === "/app.css") {
    return staticResponse(
      ULC_LINZ_APP_CSS,
      "text/css; charset=utf-8",
      request.method === "HEAD",
    );
  }
  if (pathname === "/app.js") {
    return staticResponse(
      ULC_LINZ_APP_SCRIPT,
      "text/javascript; charset=utf-8",
      request.method === "HEAD",
    );
  }
  return null;
}

function staticResponse(
  body: string,
  contentType: string,
  headOnly: boolean,
  html = false,
  immutable = false,
): Response {
  const headers = new Headers({
    "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-store",
    "content-type": contentType,
    "x-content-type-options": "nosniff",
  });
  if (html) {
    headers.set("x-frame-options", "DENY");
    headers.set(
      "content-security-policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
  }
  return new Response(headOnly ? undefined : body, { status: 200, headers });
}
