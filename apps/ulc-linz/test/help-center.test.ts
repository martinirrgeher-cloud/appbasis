import { describe, expect, it } from "vitest";
import { ULC_HELP_TOPICS } from "../worker/help-catalog";
import { ULC_HELP_CONTEXTS, ULC_HELP_CENTER_SCRIPT } from "../worker/help-center-ui";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("AP21 central contextual help", () => {
  it("retains the 69 original topic IDs plus five read-only exercise-detail topics and valid cross-references", () => {
    const ids = new Set(ULC_HELP_TOPICS.map(topic => topic.id));
    expect(ULC_HELP_TOPICS).toHaveLength(74);
    expect(ids.size).toBe(74);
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

  it("distinguishes read-only exercise information from editing a training block", () => {
    const info = ULC_HELP_CONTEXTS.find(context => context.anchor === "#training-block-info-title");
    const editor = ULC_HELP_CONTEXTS.find(context => context.anchor === "#training-block-editor-title");
    expect(info?.topic).toBe("exercises.detail.base");
    expect(info?.tabs?.topics).toEqual({
      basis: "exercises.detail.base",
      hinweise: "exercises.detail.notes",
      zuordnung: "exercises.detail.assignment",
      parameter: "exercises.detail.parameters",
      videos: "exercises.detail.videos",
    });
    expect(editor?.topic).toBe("blocks.base");
    expect(ULC_HELP_CONTEXTS.find(context => context.anchor === ".training-block-exercises-card h3")?.topic).toBe("blocks.parameters");
    const byId = new Map(ULC_HELP_TOPICS.map(topic => [topic.id, topic]));
    const fields = ["Einordnung", "Trainerhinweise", "geeigneten Gruppen", "Standardwert", "Video-Link"];
    Object.values(info?.tabs?.topics ?? {}).forEach((id, i) => {
      const topic = byId.get(id);
      expect(topic?.steps.join(" ")).toContain(fields[i]);
      expect(topic?.notes?.join(" ")).toMatch(/Ansehen|angesehen/);
      expect(topic?.steps.join(" ")).not.toMatch(/speichere|hochladen|bearbeite/i);
    });
    expect(byId.get("blocks.base")?.related).toEqual(expect.arrayContaining([
      "blocks.notes", "blocks.assignment", "blocks.parameters", "blocks.videos", "blocks.versions",
    ]));
    // Re-opening exercise info resets both the shown data and selected tab.
    const open = ULC_LINZ_APP_SCRIPT.slice(
      ULC_LINZ_APP_SCRIPT.indexOf("async function showTrainingBlockExerciseInfo(id)"),
      ULC_LINZ_APP_SCRIPT.indexOf("function setTrainingBlockInfoTab(tab)"),
    );
    expect(open).toContain('setTrainingBlockInfoTab("basis")');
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
