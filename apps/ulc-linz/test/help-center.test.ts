import { describe, expect, it } from "vitest";
import { ULC_HELP_TOPICS } from "../worker/help-catalog";
import { ULC_HELP_CONTEXTS, ULC_HELP_CENTER_SCRIPT } from "../worker/help-center-ui";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("AP21 central contextual help", () => {
  it("preserves all 69 catalog topics and valid cross-references", () => {
    const ids = new Set(ULC_HELP_TOPICS.map(topic => topic.id));
    expect(ULC_HELP_TOPICS).toHaveLength(69);
    expect(ids.size).toBe(69);
    for (const topic of ULC_HELP_TOPICS) {
      expect(topic.title).toBeTruthy();
      expect(topic.purpose).toBeTruthy();
      expect(topic.steps.length).toBeGreaterThan(0);
      for (const related of topic.related ?? []) expect(ids.has(related)).toBe(true);
    }
    for (const context of ULC_HELP_CONTEXTS) {
      expect(ids.has(context.topic)).toBe(true);
      for (const topic of Object.values(context.tabs?.topics ?? {})) {
        expect(ids.has(topic)).toBe(true);
      }
    }
  });

  it("maps all 15 page headings and all 34 selected tab contexts", () => {
    const pages = ULC_HELP_CONTEXTS.filter(context => context.anchor.startsWith("[data-app-section="));
    expect(pages).toHaveLength(15);
    const tabs = ULC_HELP_CONTEXTS.flatMap(context => Object.entries(context.tabs?.topics ?? {}));
    expect(tabs).toHaveLength(34);
    expect(new Set(tabs.map(entry => entry[1])).size).toBe(34);
    for (const context of pages) {
      const section = context.anchor.split('"')[1];
      expect(ULC_LINZ_APP_HTML).toContain('data-app-section="' + section + '"');
    }
    for (const context of ULC_HELP_CONTEXTS) {
      if (!context.tabs) continue;
      for (const key of Object.keys(context.tabs.topics)) {
        expect(ULC_LINZ_APP_HTML).toContain(context.tabs.attribute + '="' + key + '"');
      }
    }
  });

  it("mounts the help exactly once, within authenticated view and outside pages", () => {
    expect(ULC_LINZ_APP_HTML.match(/id="ulc-help-center"/g)).toHaveLength(1);
    expect(ULC_LINZ_APP_HTML.match(/id="ulc-help-menu"/g)).toHaveLength(1);
    expect(ULC_LINZ_APP_HTML.indexOf('id="ulc-help-center"')).toBeGreaterThan(ULC_LINZ_APP_HTML.indexOf('id="app-view"'));
    expect(ULC_LINZ_APP_HTML.indexOf('id="ulc-help-center"')).toBeLessThan(ULC_LINZ_APP_HTML.indexOf('data-app-section="home"'));
    expect(ULC_LINZ_APP_SCRIPT).toContain(ULC_HELP_CENTER_SCRIPT);
  });

  it("is standalone presentation code and does not request or persist anything", () => {
    expect(ULC_HELP_CENTER_SCRIPT).not.toMatch(/\b(fetch|requestJson|XMLHttpRequest|localStorage|sessionStorage|innerHTML|eval)\b\s*(?:\(|\.|=)/);
    expect(ULC_HELP_CENTER_SCRIPT).toContain("dialog.showModal()");
    expect(ULC_HELP_CENTER_SCRIPT).toContain("restore.focus({ preventScroll: true })");
    expect(ULC_HELP_CENTER_SCRIPT).toContain("event.stopImmediatePropagation()");
    expect(() => new Function(ULC_HELP_CENTER_SCRIPT)).not.toThrow();
  });
});
