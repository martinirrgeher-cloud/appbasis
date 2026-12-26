import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_HELP_TOPICS } from "../worker/help-catalog";
import { ULC_HELP_CONTEXTS } from "../worker/help-center-ui";

const availability = ULC_LINZ_APP_SCRIPT.slice(
  ULC_LINZ_APP_SCRIPT.indexOf("function isAppNavigationAvailable(section)"),
  ULC_LINZ_APP_SCRIPT.indexOf("function refreshAppNavigation()"),
);
const showSection = ULC_LINZ_APP_SCRIPT.slice(
  ULC_LINZ_APP_SCRIPT.indexOf("function showAppSection(section)"),
  ULC_LINZ_APP_SCRIPT.indexOf("  // Measure only the actual DOM/scroll section switch"),
);
const selectSection = showSection + "\nreturn target;\n}";
const active = ULC_LINZ_APP_SCRIPT.slice(
  ULC_LINZ_APP_SCRIPT.indexOf("function syncAppNavigationActive(section)"),
  ULC_LINZ_APP_SCRIPT.indexOf("function refreshAppAvailability()"),
);

describe("AP22 independent Countdown and VideoLab menu presentation", () => {
  it("uses the two native navigation targets, initially hidden and disabled", () => {
    expect(ULC_LINZ_APP_HTML.match(/data-nav-view="countdown"/g)).toHaveLength(1);
    expect(ULC_LINZ_APP_HTML.match(/data-nav-view="useful"/g)).toHaveLength(1);
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="countdown" data-nav-priority="11" hidden disabled>Countdown</button>');
    expect(ULC_LINZ_APP_HTML).toContain('data-nav-view="useful" data-nav-priority="8" hidden disabled>VideoLab</button>');
    const start = ULC_LINZ_APP_HTML.indexOf('data-app-section="useful"');
    const end = ULC_LINZ_APP_HTML.indexOf('data-app-section="video-statistics"');
    const video = ULC_LINZ_APP_HTML.slice(start, end);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(video).toContain("<h1>VideoLab</h1>");
    expect(video).not.toContain('data-open-view="countdown"');
    expect(video).toContain('id="vl-connect" type="button" hidden disabled');
    expect(video).toContain('data-open-view="video-statistics" hidden disabled');
    expect(ULC_LINZ_APP_HTML).not.toContain("Nützliches");
    expect(ULC_LINZ_APP_HTML).toContain('data-open-view="home" aria-label="Zurück zur Startseite"');
  });

  it("preserves the former public install-card gate and independent protected module gates for every combination", () => {
    const resolve = new Function(
      "countdownReady", "masterdataReady", "videoLabConnectionReady", "videoLabStatisticsReady",
      "const selfRegistrationReady=false,u12Ready=false,u14Ready=false,kidsReady=false," +
        "kindertrainingReady=false,userAdminReady=false,exerciseCatalogReady=false," +
        "trainingBlocksReady=false,trainingPlansReady=false,trainingDocumentationReady=false;\n" +
        availability + "\n" + selectSection +
        "\nreturn ['countdown','useful','video-statistics'].map(section => " +
        "[isAppNavigationAvailable(section),showAppSection(section)]);",
    );
    for (let mask = 0; mask < 16; mask++) {
      const flags = [1,2,4,8].map(bit => (mask & bit) !== 0);
      const [countdown, masterdata, connection, statistics] = flags;
      const video = countdown || masterdata || connection || statistics;
      expect(resolve(...flags)).toEqual([
        [countdown, countdown ? "countdown" : "home"],
        [video, video ? "useful" : "home"],
        [statistics, statistics ? "video-statistics" : "home"],
      ]);
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if(connect){connect.hidden=!videoLabConnectionReady;connect.disabled=!videoLabConnectionReady;}",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "control.hidden = !videoLabStatisticsReady;\n    control.disabled = !videoLabStatisticsReady;",
    );
  });

  it("marks the actual destination active without disturbing the attendance mapping", () => {
    const make = (name: string) => {
      const state = { active: false };
      return { dataset: { navView: name }, state, classList: {
        toggle(key: string, value: boolean) { if (key === "is-active") state.active = value; },
      } };
    };
    const controls = ["home","countdown","useful","video-statistics","attendance"].map(make);
    const more = make("more");
    const document = { querySelectorAll: () => controls };
    const elements = { appNavMore: more, appNavOverflow: {
      querySelectorAll: (selector: string) => selector === "[data-nav-view]" ? controls.slice(1,4) : [],
    } };
    const select = new Function("document", "elements", active + "\nreturn syncAppNavigationActive;")(document,elements);
    for (const [section,target] of [
      ["countdown","countdown"],["useful","useful"],["video-statistics","video-statistics"],
      ["registration","attendance"],["kids","attendance"],["home","home"],
    ] as const) {
      select(section);
      expect(controls.filter(control => control.state.active).map(control => control.dataset.navView)).toEqual([target]);
      expect(more.state.active).toBe(["countdown","useful","video-statistics"].includes(target));
    }
  });

  it("keeps context help linked to its existing stable topic IDs and explains the direct routes", () => {
    const byId = new Map(ULC_HELP_TOPICS.map(topic => [topic.id,topic]));
    expect(byId.get("tools")?.title).toBe("VideoLab");
    expect(byId.get("tools")?.steps.join(" ")).toContain("Menüpunkt **VideoLab**");
    expect(byId.get("videolab.connection")?.steps.join(" ")).toContain("Menüpunkt **VideoLab**");
    expect(byId.get("countdown")?.steps.join(" ")).toContain("Menüpunkt **Countdown**");
    expect(JSON.stringify(ULC_HELP_TOPICS)).not.toContain("Nützliches");
    expect(ULC_HELP_CONTEXTS).toContainEqual({anchor:'[data-app-section="useful"] h1',topic:"tools"});
    expect(ULC_HELP_CONTEXTS).toContainEqual({anchor:'[data-app-section="countdown"] h1',topic:"countdown"});
  });
});
