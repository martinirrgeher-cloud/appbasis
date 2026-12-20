import { ULC_FILTER_ICON_HTML } from "./design-system";
import { ULC_TRAINING_PLAN_MODEL_SCRIPT } from "./training-plan-model-controller-script";
import { ULC_TRAINING_PLAN_OVERVIEW_SCRIPT } from "./training-plan-overview-controller-script";
import { ULC_TRAINING_PLAN_EDITOR_SCRIPT } from "./training-plan-editor-controller-script";
import { ULC_TRAINING_PLAN_PICKER_SCRIPT } from "./training-plan-picker-controller-script";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "./training-plan-persistence-controller-script";

export const ULC_TRAINING_PLANS_HTML = `
          <section class="app-section" data-app-section="training-plans" id="training-plans" hidden>
            <section class="hero training-plans-hero ab-training-page-header">
              <div>
                <p class="eyebrow">Training</p>
                <h1>Trainingsplanung</h1>
                <p class="summary">Wochenpläne für Gruppen und Athleten – Änderungen werden automatisch gespeichert.</p>
              </div>
            </section>

            <p class="message message--error" id="training-plan-message" role="alert" hidden></p>

            <section class="card training-plan-shell">
              <div class="training-plan-mode-tabs" role="tablist" aria-label="Planungsansicht">
                <button type="button" role="tab" data-training-plan-mode="group" aria-selected="true">Gruppe</button>
                <button type="button" role="tab" data-training-plan-mode="athlete" aria-selected="false">Athlet</button>
              </div>

              <div class="training-plan-weekbar">
                <div class="training-plan-week-nav ulc-date-nav" aria-label="Woche wechseln">
                  <button class="button button--secondary" id="training-plan-week-prev" type="button" aria-label="Vorherige Woche">‹</button>
                  <button class="button button--secondary" id="training-plan-week-today" type="button">Diese Woche</button>
                  <button class="button button--secondary" id="training-plan-week-next" type="button" aria-label="Nächste Woche">›</button>
                </div>
                <strong id="training-plan-week-label"></strong>
              </div>

              <section class="training-plan-mode-panel" id="training-plan-group-panel" data-training-plan-mode-panel="group">
                <div class="training-plan-group-controls">
                  <label class="training-plan-primary-select">Trainingsgruppe
                    <select id="training-plan-overview-group"></select>
                  </label>
                  <label>Anmeldung / Ist
                    <select id="training-plan-overview-attendance-filter">
                      <optgroup label="Anmeldung">
                        <option value="rsvp-attending">Komme</option>
                        <option value="rsvp-maybe">Vielleicht</option>
                        <option value="rsvp-not_attending">Nein</option>
                        <option value="rsvp-unknown">Offen (Anmeldung)</option>
                      </optgroup>
                      <option value="all">Alle</option>
                      <option value="present">Anwesend</option>
                      <option value="excused">Entschuldigt</option>
                      <option value="absent">Abwesend</option>
                      <option value="open">Offen</option>
                      <option value="none">Kein Eintrag</option>
                    </select>
                  </label>
                </div>
                <div class="ulc-filter-chips" id="training-plan-overview-chips" aria-label="Aktive Filter" hidden></div>
                <nav class="training-plan-day-tabs" id="training-plan-overview-days" aria-label="Trainingstag auswählen"></nav>
                <div class="training-plan-overview" id="training-plan-overview" aria-live="polite"></div>
              </section>

              <section class="training-plan-mode-panel" id="training-plan-athlete-panel" data-training-plan-mode-panel="athlete" hidden>
                <div class="training-plan-athlete-controls">
                  <label>Athlet
                    <select id="training-plan-subject"></select>
                  </label>
                  <label>Anmeldung / Ist
                    <select id="training-plan-attendance-filter">
                      <optgroup label="Anmeldung">
                        <option value="rsvp-attending">Komme</option>
                        <option value="rsvp-maybe">Vielleicht</option>
                        <option value="rsvp-not_attending">Nein</option>
                        <option value="rsvp-unknown">Offen (Anmeldung)</option>
                      </optgroup>
                      <option value="all">Alle</option>
                      <option value="present">Anwesend</option>
                      <option value="excused">Entschuldigt</option>
                      <option value="absent">Abwesend</option>
                      <option value="open">Offen</option>
                      <option value="none">Kein Eintrag</option>
                    </select>
                  </label>
                </div>
                <div class="ulc-filter-chips" id="training-plan-athlete-chips" aria-label="Aktive Filter" hidden></div>
                <section class="training-plan-week" id="training-plan-week" aria-live="polite"></section>
              </section>
            </section>

            <div class="training-plan-backdrop" id="training-plan-editor" hidden>
              <section class="training-plan-dialog" role="dialog" aria-modal="true" aria-labelledby="training-plan-editor-title">
                <header class="training-plan-header">
                  <div>
                    <p class="eyebrow">Tagesplan</p>
                    <h2 id="training-plan-editor-title">Training bearbeiten</h2>
                    <span class="training-plan-save-state app-save-state" id="training-plan-save-state" data-state="saved" role="status" aria-live="polite" aria-atomic="true">Gespeichert</span>
                  </div>
                  <div class="training-plan-header-actions">
                    <button class="button button--secondary training-plan-mini" id="training-plan-prev-athlete" type="button" aria-label="Vorheriger Athlet" title="Vorheriger Athlet">←</button>
                    <button class="button button--secondary training-plan-mini" id="training-plan-next-athlete" type="button" aria-label="Nächster Athlet" title="Nächster Athlet">→</button>
                    <button class="button button--secondary training-plan-document-button" id="training-plan-document-open" type="button" aria-label="Training dokumentieren" title="Training dokumentieren"><span aria-hidden="true">✓</span><span>Dokumentieren</span></button>
                    <button class="button button--primary training-plan-save-icon" id="training-plan-save" type="button" hidden aria-label="Jetzt speichern" title="Jetzt speichern, falls Autosave fehlschlägt"><span aria-hidden="true">💾</span></button>
                    <button class="button button--secondary training-plan-icon-close" id="training-plan-close" type="button" aria-label="Tagesplan schließen" title="Schließen">✕</button>
                  </div>
                </header>

                <div class="training-plan-body">
                  <p class="message message--error" id="training-plan-editor-message" role="alert" hidden></p>
                  <div class="training-plan-recovery">
                    <button class="button button--secondary" id="training-plan-reload" type="button" hidden>Aktuellen Stand neu laden</button>
                    <button class="button button--secondary" id="training-plan-retry" type="button" hidden>Erneut speichern</button>
                  </div>

                  <section class="card training-plan-items-card">
                    <div class="section-heading">
                      <div><p class="eyebrow">Inhalt</p><h3>Blöcke & Übungen</h3></div>
                      <span id="training-plan-item-count">0</span>
                    </div>
                    <div class="training-plan-add-actions">
                      <button type="button" class="button button--secondary" id="training-plan-distribute-open">Kopieren nach</button>
                      <button type="button" class="button button--secondary" id="plan-history">Übernehmen von</button>
                      <select id="plan-focus" aria-label="Schwerpunkt hinzufügen"></select>
                      <button class="button button--secondary training-plan-add-button" id="training-plan-add-exercise" type="button"><span aria-hidden="true">＋</span> Übung</button>
                      <button class="button button--secondary training-plan-add-button" id="training-plan-add-block" type="button"><span aria-hidden="true">＋</span> Block</button>
                    </div>
                    <div class="training-plan-template-picker" hidden>
                      <label>Blockvorlage
                        <select id="training-plan-block-template"></select>
                      </label>
                      <button class="button button--secondary" id="training-plan-add-template" type="button">Vorlage übernehmen</button>
                    </div>
                    <div class="training-plan-items" id="training-plan-items"></div>
                  </section>

                  <section class="card training-plan-note-card">
                    <label>Notiz zum Training
                      <textarea id="training-plan-note" maxlength="3000" rows="3" placeholder="Optional"></textarea>
                    </label>
                  </section>
                </div>

                <footer class="training-plan-footer">
                  <div class="training-plan-footer__meta">
                    <span id="training-plan-editor-meta"></span>
                    <span>Änderungen werden automatisch gespeichert. Bei Fehlern bleibt der Entwurf erhalten.</span>
                  </div>
                </footer>
              </section>
            </div>

            <div class="training-plan-picker-backdrop" id="training-plan-leave-dialog" hidden>
              <section class="training-plan-picker-dialog training-plan-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="training-plan-leave-title">
                <header class="training-plan-header">
                  <div><p class="eyebrow">Ungespeicherte Änderungen</p><h2 id="training-plan-leave-title">Tagesplan verlassen?</h2></div>
                </header>
                <div class="training-plan-picker-body">
                  <p class="settings-note">Du hast Änderungen, die noch nicht gespeichert wurden.</p>
                  <div class="training-plan-leave-actions">
                    <button class="button button--primary" id="training-plan-leave-save" type="button">Speichern &amp; verlassen</button>
                    <button class="button button--danger" id="training-plan-leave-discard" type="button">Änderungen verwerfen</button>
                    <button class="button button--secondary" id="training-plan-leave-stay" type="button">Zurück zum Plan</button>
                  </div>
                </div>
              </section>
            </div>

            <div class="training-plan-picker-backdrop" id="training-plan-distribute" hidden>
              <section class="training-plan-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="training-plan-distribute-title">
                <header class="training-plan-header">
                  <div><p class="eyebrow">Gruppenplanung</p><h2 id="training-plan-distribute-title">Kopieren nach</h2></div>
                  <button class="button button--secondary training-plan-icon-close" id="training-plan-distribute-close" type="button" aria-label="Verteilen schließen">✕</button>
                </header>
                <div class="training-plan-picker-body">
                  <label>Trainingsgruppe<select id="plan-target-group"></select></label>
                  <label>Zieldatum<input type="date" id="plan-target-date"></label>
                  <p class="settings-note">Bestehende Tagespläne werden nicht überschrieben.</p>
                  <div class="training-plan-distribute-list" id="training-plan-distribute-list"></div>
                  <button class="button button--primary" id="training-plan-distribute-confirm" type="button">Auf Auswahl kopieren</button>
                </div>
              </section>
            </div>

            <div class="training-plan-picker-backdrop" id="training-plan-picker" hidden>
              <section class="training-plan-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="training-plan-picker-title">
                <header class="training-plan-header">
                  <div>
                    <p class="eyebrow">Hinzufügen</p>
                    <h2 id="training-plan-picker-title">Auswählen</h2>
                  </div>
                  <button class="button button--secondary training-plan-icon-close" id="training-plan-picker-close" type="button" aria-label="Auswahl schließen" title="Schließen">✕</button>
                </header>
                <div class="training-plan-picker-body">
                  <div class="training-plan-picker-filters ulc-list-commandbar">
                    <label class="training-plan-picker-search">Suchen
                      <input id="training-plan-picker-search" type="search" maxlength="160" placeholder="Name, Kategorie oder Gruppe …" autocomplete="off" />
                    </label>
                    <button class="button button--secondary ulc-list-filter-toggle" id="training-plan-picker-filter" type="button" aria-label="Kategorie filtern" aria-controls="training-plan-picker-category-wrap" aria-expanded="false" hidden>
                      ${ULC_FILTER_ICON_HTML}
                    </button>
                  </div>
                  <label id="training-plan-picker-category-wrap" hidden>Kategorie
                    <select id="training-plan-picker-category"></select>
                  </label>
                  <div class="ulc-filter-chips" id="training-plan-picker-chips" aria-label="Aktive Filter" hidden></div>
                  <p class="settings-note" id="training-plan-picker-hint"></p>
                  <div class="training-plan-picker-list" id="training-plan-picker-list" aria-live="polite"></div>
                  <button class="button button--secondary" id="training-plan-picker-manual" type="button" hidden>Freie Übung ohne Katalogbezug</button>
                </div>
              </section>
            </div>

            <div class="training-plan-backdrop training-plan-save-template-backdrop" id="training-plan-save-template" hidden>
              <section class="training-plan-dialog training-plan-save-template-dialog" role="dialog" aria-modal="true" aria-labelledby="training-plan-save-template-title">
                <header class="training-plan-header">
                  <div>
                    <p class="eyebrow">Blockvorlage</p>
                    <h2 id="training-plan-save-template-title">Als neue Vorlage speichern</h2>
                  </div>
                  <button class="button button--secondary" id="training-plan-save-template-cancel" type="button">Abbrechen</button>
                </header>
                <div class="training-plan-body">
                  <p class="message message--error" id="training-plan-save-template-message" role="alert" hidden></p>
                  <div class="training-plan-grid">
                    <label>Name
                      <input id="training-plan-save-template-name" type="text" maxlength="120" autocomplete="off">
                    </label>
                    <label>Kategorie<select id="plan-block-category"></select></label>
                    <label>Dauer (Minuten, optional)<input id="plan-block-duration" type="number" min="1" max="2147483647" step="1"></label>
                  </div>
                  <fieldset class="training-block-audience-field"><legend>Trainingsgruppen</legend>
                    <div class="training-block-audience-picker" id="training-plan-save-template-audience"></div>
                  </fieldset>
                  <label>Notiz (optional)<textarea id="plan-block-note" maxlength="3000"></textarea></label>
                  <details id="plan-exercise-selection"><summary>Übungen auswählen</summary><div></div></details>
                  <label id="plan-replace-label" hidden><input type="checkbox" id="plan-replace"> Auswahl im Plan durch neuen Block ersetzen</label>
                  <p class="settings-note">Es wird immer eine neue Blockvorlage angelegt. Eine bestehende Quellvorlage wird nicht überschrieben.</p>
                  <button class="button" id="training-plan-save-template-confirm" type="button">Neue Vorlage anlegen</button>
                </div>
              </section>
            </div>
          </section>
`;

export const ULC_TRAINING_PLANS_CSS = `
.training-plans-hero { margin-bottom: 12px; }
.training-plan-toolbar {
  display: grid;
  grid-template-columns: minmax(180px, 1fr) minmax(150px, .75fr) auto;
  gap: 10px 12px;
  align-items: end;
  padding: 12px;
  margin-bottom: 12px;
}
.training-plan-toolbar > strong {
  grid-column: 1 / -1;
  color: var(--secondary);
  font-size: .86rem;
}
.training-plan-week-nav { flex: 1 1 auto; max-width: 340px; }
.training-plan-week {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(154px, 1fr);
  gap: 10px;
  overflow-x: auto;
  padding: 2px 1px 10px;
  scroll-snap-type: x proximity;
}
.training-plan-day {
  min-height: 164px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  scroll-snap-align: start;
}
.training-plan-day__button {
  width: 100%;
  min-height: 164px;
  border: 0;
  padding: 12px;
  background: transparent;
  color: inherit;
  text-align: left;
}
.training-plan-day__button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.training-plan-day__date {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: baseline;
}
.training-plan-day__date strong { font-size: .95rem; }
.training-plan-day__date span { color: var(--secondary); font-size: .75rem; }
.training-plan-day__attendance {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 12px;
}
.training-plan-attendance-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  border-radius: 999px;
  padding: 2px 8px;
  background: var(--muted);
  color: var(--secondary);
  font-size: .72rem;
  font-weight: 600;
}
.training-plan-attendance-badge[data-status="present"] {
  background: #dcfce7;
  color: #166534;
}
.training-plan-attendance-badge[data-status="excused"] {
  background: #dbeafe;
  color: #1d4ed8;
}
.training-plan-attendance-badge[data-status="absent"] {
  background: var(--danger-surface);
  color: var(--danger);
}
.training-plan-attendance-badge[data-status="open"] {
  background: #fef3c7;
  color: #92400e;
}
.training-plan-attendance-badge[data-status="none"] {
  background: var(--muted);
  color: var(--secondary);
}
.training-plan-day__summary {
  margin-top: 12px;
  color: var(--secondary);
  font-size: .8rem;
  line-height: 1.45;
}
.training-plan-day__summary b {
  display: block;
  margin-bottom: 4px;
  color: var(--text);
  font-size: .9rem;
}
.training-plan-day[data-has-plan="false"] .training-plan-day__summary {
  color: var(--secondary);
}
.training-plan-overview-card {
  margin-top: 14px;
  padding: 14px;
}
.training-plan-overview-card .section-heading {
  align-items: end;
}
.training-plan-overview-card .section-heading label {
  min-width: min(100%, 240px);
}
.training-plan-overview {
  overflow-x: auto;
  margin-top: 10px;
}
.training-plan-overview-grid {
  display: grid;
  grid-template-columns: minmax(150px, 1.25fr) repeat(7, minmax(92px, 1fr));
  min-width: 800px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--card);
}
.training-plan-overview-grid > * {
  min-width: 0;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
.training-plan-overview-grid > :nth-child(8n) { border-right: 0; }
.training-plan-overview-head,
.training-plan-overview-athlete {
  padding: 8px 10px;
}
.training-plan-overview-head {
  background: var(--muted);
  color: var(--secondary);
  font-size: .75rem;
  font-weight: 700;
}
.training-plan-overview-athlete {
  display: flex;
  align-items: center;
  font-size: .82rem;
  font-weight: 700;
}
.training-plan-overview-cell {
  min-height: 58px;
  border: 0;
  padding: 7px 8px;
  background: transparent;
  color: inherit;
  text-align: left;
}
.training-plan-overview-cell[data-has-plan="true"] {
  background: color-mix(in srgb, var(--accent) 8%, var(--card));
}
.training-plan-overview-cell strong,
.training-plan-overview-cell span {
  display: block;
}
.training-plan-overview-cell strong { font-size: .78rem; }
.training-plan-overview-cell span {
  margin-top: 2px;
  color: var(--secondary);
  font-size: .7rem;
}
.training-plan-overview-cell:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.training-plan-backdrop {
  position: fixed;
  inset: 0;
  z-index: 85;
  display: grid;
  place-items: end center;
  background: rgb(15 23 42 / 46%);
}
.training-plan-dialog {
  width: min(100%, 820px);
  max-height: min(94vh, 940px);
  overflow: auto;
  border-radius: 18px 18px 0 0;
  background: var(--page);
  box-shadow: 0 -20px 50px rgb(15 23 42 / 22%);
}
.training-plan-header {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  padding: 14px;
  border-bottom: 1px solid var(--border);
  background: rgb(255 255 255 / 96%);
}
.training-plan-header > div:first-child { min-width: 0; }
.training-plan-header h2 {
  margin: 2px 0 4px;
  overflow-wrap: anywhere;
  line-height: 1.2;
}
.training-plan-header-actions {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
}
.training-plan-save-icon {
  min-width: 42px;
  width: 42px;
  min-height: 42px;
  padding-inline: 0;
  font-size: 1.05rem;
}
#plan-focus { grid-column:1 / -1; max-width:100%; min-width:0; flex:1 1 11rem; min-height:44px }
.plan-history select, .plan-history input, #plan-block-category { width:100%; min-width:0; max-width:100%; min-height:44px }
#plan-exercise-selection label, #plan-replace-label:not([hidden]) { display:flex; gap:8px; align-items:center; min-height:44px }
#plan-exercise-selection input, #plan-replace { width:auto }
#training-plan-save-template-audience { display:flex; gap:6px; flex-wrap:wrap }
#training-plan-save-template-audience button[aria-pressed=true] { background:var(--primary,#2165a5); color:white }
.plan-history { width:min(92vw,480px); max-width:92vw; max-height:90dvh; overflow:auto; border:0; border-radius:14px }
.plan-history pre { white-space:pre-wrap; overflow-wrap:anywhere; font:inherit }
.plan-focus { min-width:0; border-left:3px solid var(--primary,#2165a5); padding:6px; margin-block:6px }
.plan-focus > summary { cursor:pointer; padding:8px; font-weight:700; overflow-wrap:anywhere }
.plan-focus-tools { display:flex; flex-wrap:wrap; gap:5px; align-items:center }
.plan-focus-tools input, .plan-focus-tools select { max-width:100%; min-width:0 }
.plan-focus-tools button { min-height:36px }
.training-plan-distribute-button { gap: 5px; }
.training-plan-leave-actions {
  display: grid;
  gap: 8px;
}
.training-plan-body { display: grid; gap: 12px; padding: 12px; }
.training-plan-note-card,
.training-plan-items-card { padding: 12px; }
.training-plan-note-card textarea { width: 100%; }
.training-plan-recovery { display: flex; gap: 8px; flex-wrap: wrap; }
.training-plan-add-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 10px;
}
.training-plan-add-button { min-height: 42px; }
.training-plan-template-picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: end;
  margin-bottom: 12px;
}
.training-plan-template-picker label { min-width: 0; }
.training-plan-template-picker select { width: 100%; }
.training-plan-picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: grid;
  align-items: end;
  background: rgb(15 23 42 / 48%);
  backdrop-filter: blur(6px);
}
.training-plan-picker-backdrop[hidden] { display: none; }
.training-plan-picker-dialog {
  width: min(760px, 100%);
  max-height: min(88vh, 820px);
  margin: 0 auto;
  overflow: hidden;
  border-radius: 22px 22px 0 0;
  background: var(--page);
  box-shadow: 0 -18px 50px rgb(15 23 42 / 18%);
}
.training-plan-picker-body {
  display: grid;
  gap: 10px;
  max-height: calc(88vh - 76px);
  padding: 12px 12px max(16px, env(safe-area-inset-bottom));
  overflow: auto;
}
.training-plan-picker-list { display: grid; min-width: 0; }
.training-plan-picker-option:last-child { border-bottom: 0; }
.training-plan-picker-search:has(+ [hidden]) { grid-column: 1 / -1; }
.training-plan-picker-option {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  width: 100%;
  min-height: var(--ulc-list-row-min);
  align-items: center;
  overflow-wrap: anywhere;
  border: 0;
  border-bottom: 1px solid var(--border);
  padding: 9px 10px;
  background: var(--card);
  color: inherit;
  text-align: left;
}
.training-plan-picker-option strong,
.training-plan-picker-option span { display: block; }
.training-plan-picker-option span { margin-top: 2px; color: var(--secondary); font-size: .76rem; }
.training-plan-picker-option__icon { color: var(--secondary); font-size: 1rem; }
.training-plan-icon-close { white-space: nowrap; }
body.training-plan-picker-open { overflow: hidden; }
.training-plan-save-template-backdrop { z-index: 95; }
.training-plan-save-template-dialog { width: min(100%, 520px); }
.training-plan-save-template-action {
  margin-top: 10px;
  display: flex;
  justify-content: flex-start;
}
.training-plan-items { display: grid; gap: var(--ab-space-1); }
.training-plan-item {
  display: grid;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: var(--control-radius);
  background: var(--card);
}
.training-plan-item__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.training-plan-item__header strong { font-size: .88rem; }
.training-plan-item__actions { display: flex; gap: 4px; flex-wrap: wrap; }
.training-plan-mini {
  min-width: var(--touch);
  min-height: var(--touch);
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--card);
}
.training-plan-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.training-plan-grid .training-plan-wide { grid-column: 1 / -1; }
.training-plan-exercise-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.training-plan-exercise-grid .training-plan-field--name,
.training-plan-exercise-grid .training-plan-field--comment {
  grid-column: 1 / -1;
}
.training-plan-exercise-grid label {
  min-width: 0;
  font-size: .7rem;
}
.training-plan-exercise-grid input,
.training-plan-exercise-grid textarea {
  min-height: 40px;
  padding-inline: 8px;
}
.training-plan-exercise-grid textarea { min-height: 40px; }
.training-plan-child-list {
  display: grid;
  gap: 8px;
  padding-left: 8px;
  border-left: 3px solid var(--border);
}
.training-plan-child {
  display: grid;
  gap: 8px;
  padding: 9px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--page);
}
.training-plan-footer {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-top: 1px solid var(--border);
  background: rgb(255 255 255 / 96%);
  color: var(--secondary);
  font-size: .78rem;
}
.training-plan-footer__meta {
  display: grid;
  min-width: 0;
  gap: 2px;
}
.training-plan-footer__meta span:last-child {
  color: var(--secondary);
  font-size: .7rem;
}
.training-plan-footer .button {
  min-width: 104px;
  flex: 0 0 auto;
}
.training-plan-header-actions { display: flex; align-items: center; gap: 6px; }
.training-plan-distribute-list { display: grid; gap: 6px; margin: 8px 0 12px; }
.training-plan-distribute-row {
  display: grid;
  grid-template-columns: auto minmax(0,1fr) auto;
  gap: 8px;
  align-items: center;
  min-height: 42px;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
}
.training-plan-distribute-row small { color: var(--secondary); }
.training-plan-shell {
  display: grid;
  gap: 10px;
  padding: 12px;
}
.training-plan-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--muted);
}
.training-plan-mode-tabs button {
  min-height: 40px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--secondary);
  font-weight: 800;
}
.training-plan-mode-tabs button[aria-selected="true"] {
  background: var(--card);
  color: var(--text);
  box-shadow: 0 1px 4px rgb(15 23 42 / 10%);
}
.training-plan-weekbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.training-plan-weekbar > strong {
  color: var(--secondary);
  font-size: .82rem;
  text-align: right;
}
.training-plan-mode-panel { display: grid; gap: 10px; min-width: 0; }
.training-plan-group-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(150px, .55fr);
  gap: 8px;
  align-items: end;
}
.training-plan-primary-select { max-width: 360px; }
.training-plan-athlete-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(150px, .55fr);
  gap: 8px;
}
.training-plan-day-tabs {
  display: flex;
  gap: 5px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.training-plan-day-tabs::-webkit-scrollbar { display: none; }
.training-plan-day-tab {
  min-width: 64px;
  min-height: 42px;
  flex: 0 0 auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 5px 8px;
  background: var(--card);
  color: var(--secondary);
  text-align: center;
}
.training-plan-day-tab strong,
.training-plan-day-tab span { display: block; }
.training-plan-day-tab strong { font-size: .78rem; }
.training-plan-day-tab span { margin-top: 1px; font-size: .68rem; }
.training-plan-day-tab[aria-selected="true"] {
  border-color: var(--accent);
  background: var(--ab-brand-soft);
  color: var(--accent);
}
.training-plan-overview {
  display: grid;
  gap: 7px;
  min-width: 0;
  margin-top: 0;
  overflow: visible;
}
.training-plan-group-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  width: 100%;
  min-height: 58px;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 9px 10px;
  background: var(--card);
  color: inherit;
  text-align: left;
}
.training-plan-group-row[data-has-plan="true"] {
  border-color: color-mix(in srgb, var(--accent) 32%, var(--border));
  background: color-mix(in srgb, var(--accent) 5%, var(--card));
}
.training-plan-group-row__main strong,
.training-plan-group-row__main span { display: block; }
.training-plan-group-row__main strong { font-size: .86rem; }
.training-plan-group-row__main span {
  margin-top: 3px;
  color: var(--secondary);
  font-size: .73rem;
}
.training-plan-group-row__status {
  display: grid;
  min-width: 74px;
  justify-items: end;
  gap: 2px;
}
.training-plan-group-row__status strong { font-size: .78rem; }
.training-plan-group-row__status span { color: var(--secondary); font-size: .68rem; }
.training-plan-picker-filters label { min-width: 0; }
.training-plan-item > summary,
.training-plan-child > summary {
  cursor: pointer;
  list-style: none;
}
.training-plan-item > summary::-webkit-details-marker,
.training-plan-child > summary::-webkit-details-marker { display: none; }
.training-plan-item-summary,
.training-plan-child-summary {
  min-height: var(--ab-touch-target);
  overflow-wrap: anywhere;
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
}
.training-plan-item-summary strong,
.training-plan-item-summary span,
.training-plan-child-summary strong,
.training-plan-child-summary span { display: block; }
.training-plan-item-summary span,
.training-plan-child-summary span {
  margin-top: 2px;
  color: var(--secondary);
  font-size: .72rem;
}
.training-plan-item-editor {
  display: grid;
  gap: 8px;
  padding-top: 9px;
  border-top: 1px solid var(--border);
}
.training-plan-item[open] > summary,
.training-plan-child[open] > summary { margin-bottom: 8px; }
@media (min-width: 900px) {
  .training-plan-week {
    grid-auto-flow: initial;
    grid-auto-columns: initial;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    overflow: visible;
  }
}
@media (max-width: 480px) {
  .training-plan-toolbar {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 9px;
  }
  .training-plan-toolbar > label:first-child { grid-column: 1 / -1; }
  .training-plan-toolbar > strong { margin-top: -2px; font-size: .78rem; }
  .training-plan-week-nav .button { min-width: var(--touch); min-height: var(--touch); padding: 7px 9px; }
  .training-plan-week { grid-auto-columns: minmax(124px, 42vw); gap: 7px; }
  .training-plan-day,
  .training-plan-day__button { min-height: 128px; }
  .training-plan-day__button { padding: 9px; }
  .training-plan-grid { grid-template-columns: 1fr; }
  .training-plan-exercise-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .training-plan-exercise-grid .training-plan-field--name,
  .training-plan-exercise-grid .training-plan-field--comment { grid-column: 1 / -1; }
  .training-plan-template-picker { grid-template-columns: 1fr; }
  .training-plan-backdrop { place-items: stretch; }
  .training-plan-dialog {
    width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
  }
  .training-plan-body { gap: 8px; padding: 8px; }
  .training-plan-note-card,
  .training-plan-items-card { padding: 9px; }
  .training-plan-item { gap: 7px; padding: 8px; }
  .training-plan-child { gap: 6px; padding: 7px; }
  .training-plan-child-list { gap: 6px; padding-left: 5px; border-left-width: 2px; }
  .training-plan-mini { min-width: var(--touch); width: var(--touch); min-height: var(--touch); }
  .training-plan-item__actions { flex-wrap: nowrap; }
  .training-plan-icon-close { min-width: var(--touch); width: var(--touch); min-height: var(--touch); padding-inline: 0; }
  .training-plan-header-actions { flex-wrap: nowrap; }
  .training-plan-distribute-button { padding-inline: 9px; }
  .training-plan-save-icon { min-width: var(--touch); width: var(--touch); min-height: var(--touch); }
  .training-plan-shell { padding: 8px; gap: 8px; }
  .training-plan-mode-tabs button,
  .training-plan-day-tab,
  .training-plan-add-button { min-height: var(--touch); }
  .training-plan-weekbar { align-items: stretch; flex-direction: column-reverse; }
  .training-plan-weekbar > strong { text-align: left; }
  .training-plan-week-nav { max-width: none; }
  .training-plan-athlete-controls,
  .training-plan-group-controls { grid-template-columns: 1fr; }
  .training-plan-primary-select { max-width: none; }
  .training-plan-group-row { min-height: 54px; padding: 8px 9px; }
  .training-plan-header { padding: 10px 11px; }
  .training-plan-footer { padding: 8px 10px max(8px, env(safe-area-inset-bottom)); }
  .training-plan-footer__meta span:last-child { display: none; }
  .training-plan-footer .button { min-width: 92px; }
}
@media (max-width: 359px) {
  .training-plan-grid { grid-template-columns: 1fr; }
  .training-plan-grid .training-plan-wide { grid-column: auto; }
}
/* T52: independent loads and reps per set; existing layouts untouched. */
.training-plan-sets-wrapper { display: grid; gap: 7px; min-width: 0; }
.training-plan-sets-switch { justify-self: start; font-size: .79rem; padding: 6px 9px; }
.training-plan-set-list { display: grid; gap: 6px; min-width: 0; }
.training-plan-set-row {
  display: grid; grid-template-columns: minmax(48px,.7fr) minmax(58px,1fr)
    minmax(96px,1.5fr) auto; align-items: end; gap: 5px; min-width: 0;
  padding: 6px; border: 1px solid var(--border); border-radius: 7px;
}
.training-plan-set-row strong { align-self: center; font-size: .77rem; }
.training-plan-set-row label { display: grid; gap: 2px; min-width: 0; font-size: .72rem; }
.training-plan-set-row input { min-width: 0; width: 100%; min-height: 40px; padding: 6px; }
.training-plan-set-row .training-plan-mini { min-width: 32px; min-height: 40px; }
@media (max-width: 480px) {
  .training-plan-set-row { grid-template-columns: 35px minmax(50px,.8fr) minmax(84px,1.3fr) auto; gap: 4px; padding: 4px; }
  .training-plan-set-row:has(label:nth-of-type(3)) { grid-template-columns: 35px repeat(3,minmax(0,1fr)) auto; }
}
/* T51: compact exercise editor only; all legacy values and controls stay. */
@media (max-width: 480px) {
  .training-plan-item { padding: 7px; gap: 5px; }
  .training-plan-item__header { gap: 5px; }
  .training-plan-child-list { gap: 5px; padding-left: 0; border-left: 0; }
  .training-plan-child { gap: 5px; padding: 6px; }
  .training-plan-exercise-grid { gap: 5px; }
  .training-plan-exercise-grid input,
  .training-plan-exercise-grid textarea { min-height: 40px; padding: 6px 8px; }
  .training-plan-item-editor { min-width: 0; }
}
/* Narrow-day editor: retain all six actions without horizontal overflow. */
@media (max-width: 480px) {
  .training-plan-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    padding-top: max(10px, env(safe-area-inset-top));
  }
  .training-plan-header-actions {
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 4px;
  }
  .training-plan-distribute-button,
  .training-plan-document-button {
    display: inline-flex;
    min-width: var(--touch);
    width: var(--touch);
    min-height: var(--touch);
    padding: 0;
    align-items: center;
    justify-content: center;
  }
  .training-plan-distribute-button span:last-child,
  .training-plan-document-button span:last-child { display: none; }
  .training-plan-mini { min-width: var(--touch); width: var(--touch); min-height: var(--touch); }
  .training-plan-header > div,
  .training-plan-body > *,
  .training-plan-group-controls > *,
  .training-plan-athlete-controls > * { min-width: 0; }
}
/* Group overview: show meaningful labels even when a phone is narrow. */
@media (max-width: 480px) {
  .training-plan-group-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, auto);
    min-height: var(--touch);
    padding: 9px 10px;
  }
  .training-plan-group-row__main { min-width: 0; overflow-wrap: anywhere; }
  .training-plan-group-row__status { min-width: 0; max-width: 38vw; }
  .training-plan-group-row__status strong,
  .training-plan-group-row__status span {
    overflow-wrap: anywhere;
    text-align: right;
  }
  .training-plan-attendance-badge {
    max-width: 100%;
    overflow-wrap: anywhere;
    white-space: normal;
  }
}

`;

export const ULC_TRAINING_PLANS_SCRIPT =
  ULC_TRAINING_PLAN_MODEL_SCRIPT +
  ULC_TRAINING_PLAN_OVERVIEW_SCRIPT +
  ULC_TRAINING_PLAN_EDITOR_SCRIPT +
  ULC_TRAINING_PLAN_PICKER_SCRIPT +
  ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT;
