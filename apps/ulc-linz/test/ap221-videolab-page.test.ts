import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_HELP_TOPICS } from "../worker/help-catalog";
import { ULC_HELP_CONTEXTS } from "../worker/help-center-ui";

const page = ULC_LINZ_APP_HTML.slice(
  ULC_LINZ_APP_HTML.indexOf('data-app-section="useful"'),
  ULC_LINZ_APP_HTML.indexOf('data-app-section="video-statistics"'),
);
const actions = ULC_LINZ_APP_SCRIPT.slice(
  ULC_LINZ_APP_SCRIPT.indexOf('  const connect=document.getElementById("vl-connect");'),
  ULC_LINZ_APP_SCRIPT.indexOf("  // Home is a shortcut to the SAME server-derived"),
);
const shortcutSource = ULC_LINZ_APP_SCRIPT.slice(
  ULC_LINZ_APP_SCRIPT.indexOf("async function openVideoLabMasterdata()"),
  ULC_LINZ_APP_SCRIPT.indexOf("function syncCountdownViewportInsets()"),
);

describe("AP22.1 compact VideoLab entry and existing masterdata shortcut", () => {
  it("renders three initially hidden and disabled actions without a standalone install link", () => {
    expect(page).toContain('id="vl-connect" type="button" hidden disabled>VideoLab verbinden und öffnen</button>');
    expect(page).toContain('data-open-view="video-statistics" hidden disabled>Messungen ansehen</button>');
    expect(page).toContain('id="vl-masterdata" type="button" hidden disabled>VideoLab-Stammdaten</button>');
    expect(page).toContain('id="vl-connect-status" role="status" hidden');
    expect(page.match(/<button\b/g)).toHaveLength(3);
    expect(page).not.toContain("VideoLab öffnen / installieren");
    expect(page).not.toContain("App installieren");
    expect(page).not.toContain("<a ");
    expect(page).toContain("Videos bleiben am Gerät.");
    expect(page).toContain("Nur ausdrücklich bestätigte Messungen freigegebener Athleten");
  });

  it("independently gates each action and its status for all eight combinations", () => {
    const refresh = new Function(
      "document", "masterdataReady", "videoLabConnectionReady", "videoLabStatisticsReady", actions,
    );
    for (let mask = 0; mask < 8; mask++) {
      const masterdata = Boolean(mask & 1);
      const connection = Boolean(mask & 2);
      const statistics = Boolean(mask & 4);
      const button = () => ({ hidden:true, disabled:true });
      const master = button(), link = button(), stats = button(), status = { hidden:true };
      const doc = {
        getElementById: (id: string) => ({
          "vl-connect":link, "vl-masterdata":master, "vl-connect-status":status,
        } as Record<string, unknown>)[id] ?? null,
        querySelectorAll: (selector: string) => selector === '[data-open-view="video-statistics"]' ? [stats] : [],
      };
      refresh(doc, masterdata, connection, statistics);
      expect(master).toEqual({ hidden:!masterdata, disabled:!masterdata });
      expect(link).toEqual({ hidden:!connection, disabled:!connection });
      expect(stats).toEqual({ hidden:!statistics, disabled:!statistics });
      expect(status.hidden).toBe(!connection);
      // Reset/permission loss cannot leave an earlier destination exposed.
      refresh(doc, false, false, false);
      expect(master).toEqual({ hidden:true, disabled:true });
      expect(link).toEqual({ hidden:true, disabled:true });
      expect(stats).toEqual({ hidden:true, disabled:true });
      expect(status.hidden).toBe(true);
    }
  });

  it("uses the guarded masterdata destination and selects its real VideoLab tab only after successful current-session navigation", async () => {
    const make = new Function(
      "document", "navigateAppSection", "showMasterdataTab", "masterdataReady", "masterdataSessionGeneration",
      shortcutSource + "\nreturn {open:openVideoLabMasterdata, reset:()=>{masterdataSessionGeneration++;}, deny:()=>{masterdataReady=false;}};",
    );
    for (const scenario of ["success","no-access","hidden","disabled","guard-refusal","home-fallback","session-reset","access-revoked"] as const) {
      const control = { hidden:scenario==="hidden", disabled:scenario==="disabled" };
      let current = "useful";
      const navigation: string[] = [], tabs: string[] = [];
      let reset=()=>{}, deny=()=>{};
      const doc = {
        getElementById: (id: string) => id==="vl-masterdata" ? control : null,
        querySelector: () => ({ dataset:{appSection:current} }),
      };
      const nav = async (target: string) => {
        navigation.push(target);
        if (scenario==="guard-refusal") return false;
        current = scenario==="home-fallback" ? "home" : "masterdata";
        if (scenario==="session-reset") reset();
        if (scenario==="access-revoked") deny();
        return true;
      };
      const api = make(doc,nav,(tab: string)=>tabs.push(tab),scenario!=="no-access",1);
      reset=api.reset;deny=api.deny;
      await api.open();
      expect(navigation).toEqual(["no-access","hidden","disabled"].includes(scenario)?[]:["masterdata"]);
      expect(tabs).toEqual(scenario==="success"?["video-disciplines"]:[]);
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain('document.getElementById("vl-masterdata")?.addEventListener("click", () => void openVideoLabMasterdata());');
    expect(ULC_LINZ_APP_HTML).toContain('data-masterdata-tab="video-disciplines">Disziplinen</button>');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if(target==="video-disciplines" || target==="video-schemas" || target==="video-distance-schemas") document.dispatchEvent(new CustomEvent("ulc-videolab-catalog-open",{detail:target}));');
  });

  it("keeps help anchors and explains only the available entry paths", () => {
    const byId = new Map(ULC_HELP_TOPICS.map(topic=>[topic.id,topic]));
    const tools = byId.get("tools");
    expect(tools?.steps.join(" ")).toContain("**VideoLab-Stammdaten**");
    expect(tools?.steps.join(" ")).toContain("**VideoLab verbinden und öffnen**");
    expect(tools?.steps.join(" ")).toContain("**Messungen ansehen**");
    expect(tools?.related).toContain("masterdata.disciplines");
    expect(JSON.stringify(ULC_HELP_TOPICS)).not.toContain("VideoLab öffnen / installieren");
    expect(byId.get("videolab.connection")?.steps.join(" ")).toContain("24 Stunden");
    expect(ULC_HELP_CONTEXTS).toContainEqual({anchor:'[data-app-section="useful"] h1',topic:"tools"});
    expect(ULC_HELP_CONTEXTS).toContainEqual({anchor:"#useful .utility-card:has(#vl-connect) h2",topic:"videolab.connection"});
  });
});
