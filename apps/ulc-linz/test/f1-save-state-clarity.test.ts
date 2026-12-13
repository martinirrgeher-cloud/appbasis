import { describe, expect, it } from "vitest";
import { ULC_U12_HTML, ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_HTML, ULC_U14_SCRIPT, ULC_KIDS_HTML, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_TRAINING_PLANS_HTML } from "../worker/training-plans-ui";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "../worker/training-plan-persistence-controller-script";
import { ULC_TRAINING_BLOCKS_HTML } from "../worker/training-blocks-ui";
import { ULC_TRAINING_DOCUMENTATION_HTML, ULC_TRAINING_DOCUMENTATION_SCRIPT } from "../worker/training-documentation-ui";
import { ULC_NETWORK_STATUS_SCRIPT } from "../worker/network-status-ui";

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

  it("keeps manual documentation save feedback fresh after athlete/day changes", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    expect(script).toContain('trainingDocumentationDirty ? "Ungespeichert – manuell speichern" : "Gespeichert"');
    expect(script).toContain('trainingDocumentationElements.saveState.dataset.state = "saving"');
    expect(script).toContain('trainingDocumentationElements.saveState.textContent = "Speichert …"');
    expect(script).toContain('error?.code === "TRAINING_DOCUMENTATION_CONFLICT"');
    expect(script).not.toContain('error?.payload?.error?.code === "TRAINING_DOCUMENTATION_CONFLICT"');
  });

  it("explains that only unsent drafts may resume on reconnection", () => {
    expect(ULC_NETWORK_STATUS_SCRIPT).toContain("Fehlgeschlagene oder unklare Speicheranfragen werden nicht automatisch wiederholt.");
    expect(ULC_NETWORK_STATUS_SCRIPT).toContain("Noch nicht gesendete Änderungen können je nach Modul automatisch gespeichert werden.");
  });
});
