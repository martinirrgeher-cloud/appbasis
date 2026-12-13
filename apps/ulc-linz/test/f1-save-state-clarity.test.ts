import { describe, expect, it } from "vitest";
import { ULC_U12_HTML, ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_HTML, ULC_U14_SCRIPT, ULC_KIDS_HTML, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_TRAINING_PLANS_HTML, ULC_TRAINING_PLANS_CSS } from "../worker/training-plans-ui";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "../worker/training-plan-persistence-controller-script";
import { ULC_TRAINING_BLOCKS_HTML, ULC_TRAINING_BLOCKS_CSS } from "../worker/training-blocks-ui";
import { ULC_TRAINING_DOCUMENTATION_HTML, ULC_TRAINING_DOCUMENTATION_SCRIPT } from "../worker/training-documentation-ui";
import { ULC_NETWORK_STATUS_SCRIPT } from "../worker/network-status-ui";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_CORE_CSS, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("ULC F1 save-state clarity across modules", () => {
  it("announces save states politely in the attendance, plan, block and documentation editors", () => {
    for (const html of [ULC_U12_HTML, ULC_U14_HTML, ULC_KIDS_HTML,
      ULC_TRAINING_PLANS_HTML, ULC_TRAINING_BLOCKS_HTML, ULC_TRAINING_DOCUMENTATION_HTML]) {
      expect(html).toMatch(/id="(?:u12|u14|kids|training-plan|training-block|training-documentation)-save-state"[^>]*role="status"[^>]*aria-live="polite"/);
    }
  });

  it("distinguishes unsent attendance drafts from uncertain POST results in all three youth views", () => {
    for (const script of [ULC_U12_SCRIPT, ULC_U14_SCRIPT, ULC_KIDS_SCRIPT]) {
      expect(script).toContain("Ungespeichert – Autosave ausstehend");
      expect(script).toContain("Noch nicht gesendete Änderungen werden nach Wiederverbindung automatisch gespeichert.");
      expect(script).toContain("zuerst den Speicherstand prüfen");
      expect(script).toContain("Speichert …");
      expect(script).not.toContain("Nach Wiederverbindung wird erneut gespeichert.");
    }
  });

  it("does not claim that a pending training-plan debounce is already saving", () => {
    const script = ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT;
    expect(script).toContain("Ungespeichert – Autosave ausstehend");
    expect(script).toContain("Weitere Änderungen offen");
    expect(script).toContain('trainingPlanSetSaveState("saving", "Speichert …")');
    expect(script).not.toContain('trainingPlanSetSaveState("dirty", "Speichert automatisch …")');
    expect(script).toContain("Speicherstand prüfen");
  });

  it("keeps autosave feedback fresh and preserves a manual retry path in documentation", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    expect(script).toContain('"Ungespeichert – Autosave ausstehend"');
    expect(script).toContain('setTrainingDocumentationSaveState("saving", "Speichert …")');
    expect(script).toContain('"Prüfen & speichern"');
    expect(script).toContain("trainingDocumentationSaveInFlight");
    expect(script).toContain('error?.code === "TRAINING_DOCUMENTATION_CONFLICT"');
    expect(script).not.toContain('error?.payload?.error?.code === "TRAINING_DOCUMENTATION_CONFLICT"');
  });

  it("explains that only unsent drafts may resume on reconnection", () => {
    expect(ULC_NETWORK_STATUS_SCRIPT).toContain("Fehlgeschlagene oder unklare Speicheranfragen werden nicht automatisch wiederholt.");
    expect(ULC_NETWORK_STATUS_SCRIPT).toContain("Noch nicht gesendete Änderungen können je nach Modul automatisch gespeichert werden.");
  });
});

describe("ULC F1.2 shared save-feedback visuals", () => {
  it("uses the same core visual states without duplicate block/plan CSS rules", () => {
    expect(ULC_LINZ_APP_CORE_CSS).toContain('.app-save-state[data-state="draft"]');
    expect(ULC_LINZ_APP_CORE_CSS).toContain('.app-save-state[data-state="offline"]');
    expect(ULC_LINZ_APP_CORE_CSS).toContain('.app-save-state[data-state="conflict"]');
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('class="training-block-save-state app-save-state"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('class="training-plan-save-state app-save-state"');
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain('class="app-save-state" id="training-documentation-save-state"');
    expect(ULC_LINZ_APP_HTML).toContain('class="app-save-state" id="masterdata-save-state"');
    for (const html of [ULC_U12_HTML, ULC_U14_HTML, ULC_KIDS_HTML]) {
      expect(html).toMatch(/class="app-save-state" id="(?:u12|u14|kids)-save-state" data-state="neutral"/);
    }
    expect(ULC_TRAINING_BLOCKS_CSS).not.toContain(".training-block-save-state[data-state=");
    expect(ULC_TRAINING_PLANS_CSS).not.toContain(".training-plan-save-state[data-state=");
  });

  it("does not paint an uncreated or readonly plan as successfully saved", () => {
    expect(ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT).toContain('trainingPlanSetSaveState("neutral", "Nur Lesen")');
    expect(ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT).toContain('trainingPlanSelected ? "saved" : "neutral"');
  });
});

describe("ULC F1.3 nonblocking background-save recovery", () => {
  it("keeps ordinary view switches nonblocking and exposes an explicit return action", async () => {
    const start = ULC_LINZ_APP_SCRIPT.indexOf("const backgroundAttendanceSaves = new Map();");
    const end = ULC_LINZ_APP_SCRIPT.indexOf("async function navigateAppSection(", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const listeners = new Map<string, () => void>();
    const message = { textContent: "" };
    const status = {
      dataset: {} as Record<string, string>,
      hidden: true,
      removeAttribute(name: string) { if (name === "data-state") delete this.dataset.state; },
    };
    const returnButton = {
      dataset: {} as Record<string, string>,
      hidden: true,
      textContent: "",
      addEventListener(name: string, handler: () => void) { listeners.set(name, handler); },
    };
    const navigated: string[] = [];
    const elements = {
      backgroundSaveStatus: status,
      backgroundSaveMessage: message,
      backgroundSaveReturn: returnButton,
    };
    const harness = new Function("elements", "navigateAppSection",
      ULC_LINZ_APP_SCRIPT.slice(start, end) +
      "; return { backgroundFlushAttendanceOnLeave, clearBackgroundAttendanceSaveError };")(
        elements, (section: string) => { navigated.push(section); },
      ) as {
        backgroundFlushAttendanceOnLeave:
          (section: string, dirty: boolean, failed: boolean, flush: () => Promise<boolean>) => void;
        clearBackgroundAttendanceSaveError: (section: string) => void;
      };
    let calls = 0;
    let complete!: (result: boolean) => void;
    const pending = new Promise<boolean>((resolve) => { complete = resolve; });
    harness.backgroundFlushAttendanceOnLeave("training-plans", true, false, () => {
      calls++;
      return pending;
    });
    expect(status.dataset.state).toBe("saving");
    expect(returnButton.hidden).toBe(true);
    await Promise.resolve();
    expect(calls).toBe(1);
    // A second view switch must join the same request instead of issuing a POST.
    harness.backgroundFlushAttendanceOnLeave("training-plans", true, false, () => {
      calls++;
      return Promise.resolve(true);
    });
    expect(calls).toBe(1);
    complete(false);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(status.dataset.state).toBe("failed");
    expect(message.textContent).toContain("Speicherstand unklar");
    expect(returnButton.dataset.section).toBe("training-plans");
    expect(returnButton.hidden).toBe(false);
    listeners.get("click")?.();
    expect(navigated).toEqual(["training-plans"]);
    // Returning to the view is not authorization to retry an ambiguous POST.
    harness.backgroundFlushAttendanceOnLeave("training-plans", true, true, () => {
      calls++;
      return Promise.resolve(true);
    });
    expect(calls).toBe(1);
    harness.clearBackgroundAttendanceSaveError("training-plans");
    expect(status.hidden).toBe(true);
    expect(returnButton.hidden).toBe(true);
  });

  it("keeps CAS-writer guards and does not introduce navigation retries", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("backgroundFlushAttendanceOnLeave(\"training-documentation\"");
    expect(ULC_LINZ_APP_SCRIPT).toContain("backgroundFlushAttendanceOnLeave(\"training-plans\"");
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (backgroundAttendanceSaves.has(section)) return;");
    expect(ULC_LINZ_APP_SCRIPT).toContain('elements.backgroundSaveReturn?.addEventListener("click"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("void navigateAppSection(section);");
    expect(ULC_NETWORK_STATUS_SCRIPT).toContain("Fehlgeschlagene oder unklare Speicheranfragen werden nicht automatisch wiederholt.");
  });
});
