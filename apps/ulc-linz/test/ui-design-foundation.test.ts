import { describe, expect, it } from "vitest";
import { ULC_DESIGN_SYSTEM_CSS, ULC_DIALOG_CSS, ULC_PAGE_LAYOUT_CSS, ULC_LIST_INTERACTION_CSS, ULC_LIST_INTERACTION_SCRIPT } from "../worker/design-system";
import { renderAppBasisEmbeddedFoundationCss } from "../../../packages/ui/embedded-foundation";
import appTheme from "../appbasis.theme.json";
import {
  ULC_LINZ_APP_CSS, ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";
import {
  ULC_U12_CSS, ULC_U12_HTML, ULC_U12_SCRIPT,
} from "../worker/u12-ui";
import {
  ULC_U14_CSS, ULC_U14_HTML, ULC_U14_SCRIPT,
  ULC_KIDS_CSS, ULC_KIDS_HTML, ULC_KIDS_SCRIPT,
} from "../worker/youth-attendance-ui";
import { ULC_PWA_MANIFEST } from "../worker/pwa";

describe("ULC UI-01: shared brand foundation with isolated youth-page pilot", () => {
  it("reads ULC brand from the standard AppFactory theme and rejects malformed tokens", () => {
    expect(appTheme).toEqual({
      schemaVersion: 1,
      brandMark: "UL",
      accentColor: "#147a46",
    });
    expect(ULC_DESIGN_SYSTEM_CSS).toBe(
      renderAppBasisEmbeddedFoundationCss(appTheme),
    );
    const blue = renderAppBasisEmbeddedFoundationCss({ accentColor: "#2563EB" });
    expect(blue).toContain("--ab-brand-primary: #2563eb;");
    expect(blue).toContain("--ab-brand-contrast: #ffffff;");
    expect(renderAppBasisEmbeddedFoundationCss({ accentColor: "#ffff00" }))
      .toContain("--ab-brand-contrast: #000000;");
    for (const accentColor of ["red", "#123", "#00ff00;body{display:none}", ""]) {
      expect(() => renderAppBasisEmbeddedFoundationCss({ accentColor })).toThrow();
    }
  });

  it("uses the official PWA green as the shared interactive accent", () => {
    expect(ULC_PWA_MANIFEST.theme_color).toBe("#147a46");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-brand-primary: #147a46;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-brand-soft: color-mix(in srgb, var(--ab-brand-primary) 12%, #ffffff);");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-state-warning-border: #d4a017;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-state-warning-tint: #facc15;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-state-warning-edge: #eab308;");
    expect(ULC_LINZ_APP_CSS).toContain(ULC_DESIGN_SYSTEM_CSS);
    expect(ULC_LINZ_APP_CSS).toContain("--accent: var(--ab-brand-primary);");
    expect(ULC_LINZ_APP_CSS).toContain("--accent-foreground: var(--ab-brand-contrast);");
    expect(ULC_LINZ_APP_CSS).toContain("--page: var(--ab-surface-page);");
    expect(ULC_LINZ_APP_CSS).toContain("--card: var(--ab-surface-card);");
    // Countdown's "prepare" blue is a state color, not global navigation branding.
    expect(ULC_LINZ_APP_CSS).toContain("--prepare: #1d4ed8;");
  });

  it("uses the existing PWA logo rather than a disconnected text placeholder", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      '<img class="app-brand__mark" src="/icon-192.png" alt="" aria-hidden="true" width="40" height="40" />',
    );
    expect(ULC_LINZ_APP_HTML).toContain('aria-label="ULC Linz Startseite"');
    expect(ULC_LINZ_APP_CSS).toContain("object-fit: contain;");
  });

  it("keeps the previously accepted primary navigation and accessible active states", () => {
    for (const view of ["home", "attendance", "training-documentation"]) {
      expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="' + view + '"');
    }
    expect(ULC_LINZ_APP_HTML).toContain('id="app-nav-more"');
    expect(ULC_LINZ_APP_HTML).toContain('id="app-sign-out"');
    expect(ULC_LINZ_APP_CSS).toContain(
      ".app-nav__link.is-active { background: var(--ab-brand-soft); color: var(--ab-brand-primary); }",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      '#app-nav-attendance[aria-expanded="true"] { background: var(--ab-brand-soft);',
    );
  });

  it("provides coherent page-header, panel and touch-target primitives", () => {
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-space-2: 8px;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-radius-card: 12px;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("--ab-touch-target: 44px;");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain(".ab-page-header {");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain(".ab-page-header__copy h1 {");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain(".ab-icon-button {");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain(".ab-surface {");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain(".ab-surface--warning {");
    expect(ULC_DESIGN_SYSTEM_CSS).toContain("@media (prefers-reduced-motion: reduce)");
    expect(ULC_LINZ_APP_CSS).toContain("--touch: 44px;");
  });

  it("AP4: aligns catalog and user-administration dialog controls with the shared touch target", () => {
    for (const id of ["exercise-catalog-filter-close", "exercise-catalog-import-close", "exercise-catalog-close"]) {
      expect(ULC_LINZ_APP_HTML).toMatch(new RegExp('id="' + id + '"[^>]*aria-label="[^"]+" title="Schließen">✕</button>'));
    }
    expect(ULC_LINZ_APP_CSS).toContain(ULC_DIALOG_CSS);
    expect(ULC_DIALOG_CSS).toContain("--ulc-dialog-close-size: 32px;");
    expect(ULC_DIALOG_CSS).toContain("width: var(--ab-touch-target);");
    expect(ULC_DIALOG_CSS).toContain("height: var(--ab-touch-target);");
    expect(ULC_DIALOG_CSS).toContain("font-size: 16px;");
    expect(ULC_DIALOG_CSS).toContain("pointer-events: none;");
    for (const selector of [".exercise-catalog-overlay-close", ".user-admin-dialog__close", ".masterdata-overlay-close", "#training-block-close", ".training-plan-icon-close", "#u12-details-close", "#u14-details-close", "#kids-details-close", "#countdown-settings-close", "#youth-category-close"]) {
      expect(ULC_DIALOG_CSS).toContain(selector);
    }
    expect(ULC_DIALOG_CSS).toContain("--ulc-dialog-scrim: rgb(15 23 42 / 48%);");
    expect(ULC_DIALOG_CSS).toContain("border-radius: var(--ab-radius-card);");
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-import-close" type="button" aria-label="Importvorschau schließen" title="Schließen">✕</button>');
    expect(ULC_LINZ_APP_CSS).toContain(".user-admin-dialog__footer .button { min-height: var(--ab-touch-target); }");
    expect(ULC_LINZ_APP_CSS).toContain('input[type="checkbox"]:not([data-calendar-weekday]) {');
    expect(ULC_LINZ_APP_CSS).toContain(".exercise-catalog-check input { margin: 0; }");
  });

  it("AP4.3: shares the approved page and list hierarchy without hiding existing controls", () => {
    expect(ULC_LINZ_APP_CSS).toContain(ULC_PAGE_LAYOUT_CSS);
    for (const token of ["--ab-page-title-size: 22px;", "--ulc-section-title-size: 18px;", "--ulc-body-size: 14px;", "--ulc-detail-size: 12px;", "--ulc-list-row-min: 48px;"]) {
      expect(ULC_PAGE_LAYOUT_CSS).toContain(token);
    }
    expect(ULC_PAGE_LAYOUT_CSS).toContain("min-height: var(--ulc-list-row-min);");
    expect(ULC_PAGE_LAYOUT_CSS).toContain("padding-inline: var(--ab-space-3);");
    expect(ULC_PAGE_LAYOUT_CSS).toContain(".app-section .masterdata-list,");
    expect(ULC_PAGE_LAYOUT_CSS).toContain(".app-section .exercise-catalog-list {");
    expect(ULC_PAGE_LAYOUT_CSS).not.toContain("display: none !important");
    for (const id of ["athlete-show-inactive", "exercise-catalog-new", "exercise-catalog-filter-close", "masterdata-import-close"]) {
      expect(ULC_LINZ_APP_HTML).toContain('id="' + id + '"');
    }
  });

  it("AP4.4: shares filter chips and action sheets with preserved control IDs", () => {
    expect(ULC_LINZ_APP_CSS).toContain(ULC_LIST_INTERACTION_CSS);
    expect(ULC_LINZ_APP_SCRIPT).toContain(ULC_LIST_INTERACTION_SCRIPT);
    expect(() => new Function(ULC_LIST_INTERACTION_SCRIPT)).not.toThrow();
    for (const id of ["exercise-catalog-actions-open", "exercise-catalog-actions-dialog", "exercise-catalog-export", "exercise-catalog-import-open", "exercise-catalog-template", "exercise-catalog-active-filters", "training-block-active-filters", "training-block-filter-dialog"]) {
      expect(ULC_LINZ_APP_HTML.split('id="' + id + '"')).toHaveLength(2);
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain('elements.exerciseCatalogSubcategoryFilter, "", "Unterkategorie"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('control.dispatchEvent(new Event("change", { bubbles: true }))');
    expect(ULC_LIST_INTERACTION_SCRIPT).toContain("dialog.showModal()");
    expect(ULC_LIST_INTERACTION_SCRIPT).toContain("dialog.close()");
    expect(ULC_LIST_INTERACTION_SCRIPT).not.toContain("innerHTML");
  });

  it("AP4.5: keeps search and filter controls local to lists and preserves account actions", () => {
    for (const prefix of ["athlete", "trainer", "group"]) {
      for (const suffix of ["list-search", "list-filter-open", "list-filter-dialog", "list-active-filters", "show-inactive"]) {
        expect(ULC_LINZ_APP_HTML.split('id="' + prefix + '-' + suffix + '"')).toHaveLength(2);
      }
    }
    for (const id of ["masterdata-actions-dialog", "masterdata-import-open", "masterdata-template", "masterdata-export", "user-admin-list-role-filter", "user-admin-status-filter", "user-admin-filter-dialog"]) {
      expect(ULC_LINZ_APP_HTML.split('id="' + id + '"')).toHaveLength(2);
    }
    const lists = ULC_LINZ_APP_SCRIPT.split("function renderMasterdataLists(snapshot) {")[1]?.split("function renderMasterdata(snapshot) {")[0] || "";
    expect(lists).toContain("masterdataListGroupMatches");
    expect(lists).not.toMatch(/renderMasterdata.*Overlay|renderMasterdataAssignmentOptions|requestJson/);
    expect(ULC_LINZ_APP_SCRIPT).toContain('roleFilter === "all" || user.sourceRole === roleFilter');
    expect(ULC_LINZ_APP_SCRIPT).toContain('addAction(actions, "Rechte"');
    expect(ULC_LIST_INTERACTION_SCRIPT).toContain('if (checkbox) control.checked = defaultValue;');
  });

  it("uses exactly the same pilot design in U12, U14 and Kindertraining", () => {
    for (const [prefix, html, css, script] of [
      ["u12", ULC_U12_HTML, ULC_U12_CSS, ULC_U12_SCRIPT],
      ["u14", ULC_U14_HTML, ULC_U14_CSS, ULC_U14_SCRIPT],
      ["kids", ULC_KIDS_HTML, ULC_KIDS_CSS, ULC_KIDS_SCRIPT],
    ] as const) {
      expect(html).toContain('class="' + prefix + '-head ab-page-header"');
      expect(html).toContain('class="' + prefix + '-head__title ab-page-header__copy"');
      expect(html).toContain('class="' + prefix + '-date-toolbar ab-surface"');
      expect(html).toContain('class="card ' + prefix + '-savebar ab-surface"');
      expect(html).toContain('class="' + prefix + '-content-card ab-surface"');
      expect(html).toContain('class="' + prefix + '-notes-card ab-surface"');
      expect(html).toContain('class="' + prefix + '-trainers-card ab-surface"');
      expect(html).toContain('class="' + prefix + '-category-shortcut ab-icon-button"');
      expect(css).toContain('font-size:var(--ab-page-title-size)');
      expect(css).toContain('min-height:var(--ab-touch-target)');
      expect(css).toContain('border-color:var(--ab-state-warning-border)');
      expect(css).toContain('var(--ab-state-warning-edge)');
      expect(script).toContain(prefix + 'Ui.contentCard?.classList.toggle("' +
        prefix + '-reminder-pending", missing.content)');
      expect(script).toContain(prefix + 'Ui.trainersCard?.classList.toggle("' +
        prefix + '-reminder-pending", missing.trainers)');
      expect(script).toContain('trainerIds: [...' + prefix + 'TrainerPresent].sort()');
      expect(() => new Function(script)).not.toThrow();
    }
  });

  it("moves only youth notes immediately after trainers while preserving save/navigation", () => {
    const html = ULC_U12_HTML;
    const date = html.indexOf('id="u12-date"');
    const savebar = html.indexOf('id="u12-save-state"');
    const content = html.indexOf('id="u12-content-card"');
    const trainers = html.indexOf('id="u12-trainers-card"');
    const roster = html.indexOf('id="u12-days"');
    const notes = html.indexOf('id="u12-notes-card"');
    const sections = [date, savebar, content, trainers, notes, roster];
    expect(sections.every((index) => index > 0)).toBe(true);
    expect(sections).toEqual([...sections].sort((a, b) => a - b));
    expect(ULC_U12_SCRIPT).toContain("function scheduleU12AutoSave()");
    expect(ULC_U12_SCRIPT).toContain("function u12MissingTrainingDetails()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("setAppNavMoreOpen(false)");
  });
});
