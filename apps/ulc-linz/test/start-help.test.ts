import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_CSS, ULC_LINZ_APP_HTML } from "../worker/ui";
import { ULC_START_HELP_HTML } from "../worker/start-help-ui";

describe("ULC start help", () => {
  const homeStart = ULC_LINZ_APP_HTML.indexOf('data-app-section="home"');
  const helpStart = ULC_LINZ_APP_HTML.indexOf('id="ulc-quick-help"');
  const masterdataStart = ULC_LINZ_APP_HTML.indexOf('data-app-section="masterdata"');
  const help = ULC_START_HELP_HTML;

  it("preserves five detailed topics inside authenticated central help, not on Start", () => {
    expect(homeStart).toBeGreaterThan(0);
    expect(helpStart).toBeGreaterThan(ULC_LINZ_APP_HTML.indexOf('id="ulc-help-center"'));
    expect(helpStart).toBeLessThan(homeStart);
    expect(ULC_LINZ_APP_HTML.slice(homeStart, masterdataStart)).not.toContain('id="ulc-quick-help"');
    expect(helpStart).toBeLessThan(masterdataStart);
    for (const topic of ["Anmeldung", "Anwesenheit", "Trainingsplanung", "Trainingsdokumentation", "Stammdaten &amp; Benutzer"]) {
      expect(help).toContain("<strong>" + topic + "</strong>");
    }
    expect((help.match(/<details /g) ?? []).length).toBe(5);
    expect((help.match(/<\/details>/g) ?? []).length).toBe(5);
    expect((help.match(/<ol>/g) ?? []).length).toBe(5);
    expect((help.match(/<li>/g) ?? []).length).toBeGreaterThanOrEqual(24);
    expect(help).not.toMatch(/<form|<input|fetch\(|data-nav-view=|data-open-view=/);
    expect(help).toContain('aria-labelledby="ulc-quick-help-title"');
  });

  it("distinguishes autosave in planning from manual documentation save", () => {
    expect(help).toContain("Die Planung speichert Änderungen <strong>automatisch</strong>");
    expect(help).toContain("Tippe auf <strong>Speichern</strong>");
    expect(help).toContain("<strong>Inhalte zuordnen</strong>");
    expect(help).toContain("Erneut versuchen");
    expect(help).toContain("temporäres Passwort");
  });

  it("uses scoped theme-based styles and accessible mobile disclosures", () => {
    expect(ULC_LINZ_APP_CSS).toContain(".ulc-help__header");
    expect(ULC_LINZ_APP_CSS).toContain("var(--ab-brand-soft)");
    expect(ULC_LINZ_APP_CSS).toContain(".ulc-help__summary:focus-visible");
    expect(ULC_LINZ_APP_CSS).toContain("@media (max-width: 400px)");
    expect(ULC_LINZ_APP_CSS).toContain("prefers-reduced-motion");
    expect(help).toContain("ab-disclosure");
  });
});

describe("AP21 help topic navigation", () => {
  it("uses one native disclosure group for the five existing topics", () => {
    const help = ULC_START_HELP_HTML;
    const topics = [...help.matchAll(/<details class="ulc-help__topic"([^>]*)>/g)];
    expect(topics).toHaveLength(5);
    for (const topic of topics) {
      expect(topic[1]).toBe(' name="ulc-start-help-topics"');
    }
    expect(help.match(/<summary class="ulc-help__summary ab-disclosure">/g)).toHaveLength(5);
    expect(help).not.toMatch(/<details[^>]*\sopen(?:[\s=>])/);
  });

  it("keeps the existing steps readable on narrow displays", () => {
    expect(ULC_LINZ_APP_CSS).toMatch(/\.ulc-help__body\s*\{[^}]*font-size:\s*\.95rem;[^}]*line-height:\s*1\.6;/);
    expect(ULC_LINZ_APP_CSS).toMatch(/@media \(max-width: 400px\)\s*\{[\s\S]*?\.ulc-help__body\s*\{[^}]*font-size:\s*1rem;/);
  });
});
