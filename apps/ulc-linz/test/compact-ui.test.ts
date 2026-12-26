import { describe, expect, it } from "vitest";

import {
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC E4D.5 compact mobile layout", () => {
  it("pins Start, Anwesenheit and Doku while grouping secondary destinations under Mehr", () => {
    const primary = ULC_LINZ_APP_HTML.slice(
      ULC_LINZ_APP_HTML.indexOf('id="app-nav-primary"'),
      ULC_LINZ_APP_HTML.indexOf('id="app-nav-overflow"'),
    );
    expect(primary).toContain('data-nav-view="home" data-nav-priority="0">Start');
    expect(primary).toContain('data-nav-view="attendance" data-nav-priority="2" aria-expanded="false"');
    expect(primary).toContain('data-nav-view="training-documentation" data-nav-priority="4" disabled>Doku');
    expect(primary).not.toContain('data-nav-view="registration"');
    expect(primary).not.toContain('data-nav-view="training-plans"');
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-attendance-target="registration" hidden disabled',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-nav-view="training-plans" data-nav-priority="3" hidden disabled>Planung',
    );
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-group="training"');
    expect(ULC_LINZ_APP_HTML).toContain('<h3 class="app-nav__group-title">Trainingsinhalte</h3>');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="exercise-catalog"');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="training-blocks"');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-group="administration"');
    expect(ULC_LINZ_APP_HTML).toContain('<h3 class="app-nav__group-title">Verwaltung</h3>');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="masterdata"');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="users"');
    expect(ULC_LINZ_APP_HTML).toContain('id="app-sign-out"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("const APP_NAV_FIXED = Object.freeze([");
    expect(ULC_LINZ_APP_SCRIPT).toContain('control.hidden = !fixed && !available');
    expect(ULC_LINZ_APP_SCRIPT).toContain('control.disabled = !available');
    expect(ULC_LINZ_APP_SCRIPT).toContain('group.hidden = !hasVisibleItems');
    expect(ULC_LINZ_APP_SCRIPT).toContain("setAppNavMoreOpen(false);");
    expect(ULC_LINZ_APP_CSS).toContain(".app-nav__overflow {");
    expect(ULC_LINZ_APP_CSS).toContain(".app-nav__attendance-menu {");
    expect(ULC_LINZ_APP_HTML).toContain('id="app-nav-attendance-menu"');
    expect(ULC_LINZ_APP_CSS).toContain("bottom: calc(100% + 6px);");
    expect(ULC_LINZ_APP_CSS).toContain("max-height: min(72dvh, 620px)");
    expect(ULC_LINZ_APP_CSS).toContain("grid-template-columns: repeat(4, minmax(0, 1fr));");
  });

  it("shows athlete registration only after verified access, without losing its entry point", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="registration-dashboard" data-dashboard-view="registration" hidden>',
    );
    expect(ULC_LINZ_APP_HTML).toContain("<h2>Meine Trainingsanmeldung</h2>");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'if (section === "registration") return selfRegistrationReady;',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'card.hidden = !isAppNavigationAvailable(card.dataset.dashboardView || "")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"Nur mit einem verknüpften Athletenkonto verfügbar."',
    );
  });

  it("reduces vertical chrome without shrinking core touch targets below 44px", () => {
    expect(ULC_LINZ_APP_CSS).toContain("--touch: 44px;");
    expect(ULC_LINZ_APP_CSS).toContain(
      ".content { width: min(100%, 52rem); margin: 0 auto; padding: 12px 12px 86px; }",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".masterdata-row__action {\n  min-height: var(--touch);",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".kindertraining-status {\n  min-height: 44px;",
    );
  });

  it("keeps masterdata editors fully accessible within phone safe areas", () => {
    expect(ULC_LINZ_APP_CSS).toContain(".masterdata-athlete-dialog,\n  .masterdata-import-dialog {");
    expect(ULC_LINZ_APP_CSS).toContain("height: 100dvh;");
    expect(ULC_LINZ_APP_CSS).toContain(".masterdata-overlay-close {\n    flex: 0 0 44px;");
    expect(ULC_LINZ_APP_CSS).toContain("padding-bottom: max(12px, env(safe-area-inset-bottom));");
  });

  it("keeps a consistent mobile page hierarchy without changing touch targets", () => {
    expect(ULC_LINZ_APP_CSS).toContain("--ui-panel-padding: 14px;");
    expect(ULC_LINZ_APP_CSS).toContain(".app-section > .hero h1 {");
    expect(ULC_LINZ_APP_CSS).toContain(".section-heading h3 { line-height: 1.2;");
    expect(ULC_LINZ_APP_CSS).toContain("summary:focus-visible");
    expect(ULC_LINZ_APP_CSS).toContain("@media (prefers-reduced-motion: reduce)");
    expect(ULC_LINZ_APP_CSS).toContain("--touch: 44px;");
  });

  it("uses compact two-column mobile layouts where fields remain usable", () => {
    expect(ULC_LINZ_APP_CSS).toContain(
      ".masterdata-form .settings-grid {\n  grid-template-columns: repeat(2, minmax(0, 1fr));",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".kindertraining-selector .settings-grid {\n  grid-template-columns: minmax(0, 1.25fr) minmax(120px, .75fr);",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".kindertraining-session-card .settings-grid {\n  grid-template-columns: minmax(104px, .55fr) minmax(0, 1.45fr);",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      "@media (max-width: 359px) {",
    );
  });

  it("adds compact E6F4A athlete exchange downloads without client-owned scope", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-template"');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-export"');
    expect(ULC_LINZ_APP_CSS).toContain(".masterdata-exchange-actions {");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/athletes/template.xlsx"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/athletes/export.xlsx"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("downloadMasterdataWorkbook");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain(
      'organizationId: "verein-server"',
    );
  });

  it("keeps athlete import disabled for read-only Stammdaten access", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("let masterdataCanEdit = false;");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "masterdataCanEdit = masterdataReady && payload?.access?.edit === true && payload?.access?.delegatedSubject!==true;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "!masterdataReady || !masterdataCanEdit || masterdataExchangeBusy",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain('"Nur Lesen freigeschaltet."');
  });

  it("adds E6F4B athlete import preview and controlled apply overlay", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-open"');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-file"');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-preview" hidden');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-apply"');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-log"');
    expect(ULC_LINZ_APP_CSS).toContain(".masterdata-import-overlay {");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/athletes/import-preview"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/athletes/import-apply"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"x-appbasis-import-preview-token": masterdataImportPreviewToken',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("window.confirm(");
    expect(ULC_LINZ_APP_SCRIPT).toContain("STALE_IMPORT_PREVIEW");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"appbasis.athletes.import-result/v1"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"athleten-importprotokoll-"',
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("keeps masterdata actions beside row content on normal phone widths", () => {
    expect(ULC_LINZ_APP_CSS).toContain(
      "grid-template-columns: minmax(0, 1fr) auto;",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".masterdata-row__actions { grid-column: 2; grid-row: 1 / 3;",
    );
  });
});
