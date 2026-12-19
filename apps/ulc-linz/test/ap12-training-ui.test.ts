import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML } from "../worker/ui";
import { ULC_TRAINING_DOCUMENTATION_SCRIPT } from "../worker/training-documentation-ui";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "../worker/training-plan-persistence-controller-script";
import { ULC_LIST_INTERACTION_SCRIPT } from "../worker/design-system";

describe("AP12 shared training controls", () => {
  it("uses the same navigation on all six views and retains each statistics form", () => {
    expect(ULC_LINZ_APP_HTML.match(/ ulc-date-nav"/g)).toHaveLength(6);
    for (const prefix of ["u12", "u14", "kids"]) {
      const form = ULC_LINZ_APP_HTML.split('id="' + prefix + '-statistics-filter">')[1]?.split("</form>")[0];
      for (const field of ["from", "to", "export"]) {
        expect(form).toContain('id="' + prefix + '-statistics-' + field + '"');
      }
    }
  });

  it("keeps disclosure state with the draft item across reorder without changing saved fields", () => {
    const source = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    const run = new Function(`
      const document = { createElement: () => ({
        children: [], append(...nodes) { this.children.push(...nodes); },
        setAttribute(key, value) { this[key] = value; },
        addEventListener(key, listener) { this[key] = listener; },
      }) };
      function trainingDocumentationPerformedControl() { return {}; }
      ${source.slice(source.indexOf("const trainingDocumentationExpansion ="), source.indexOf("function trainingDocumentationBlockElement("))}
      return (item, index, child) => {
        const {head, body} = trainingDocumentationItemHeader(document.createElement(), item, index, child, true);
        return {toggle: head.children[0].children[0], body};
      };
    `)();
    const item = { name: "Sprint", kind: "exercise" };
    const { toggle, body } = run(item, 1, 0);
    expect(toggle["aria-controls"]).toBe(body.id);
    expect(body.hidden).toBe(true);
    toggle.click();
    expect(toggle["aria-expanded"]).toBe("true");
    expect(body.hidden).toBe(false);
    expect(run(item, 2, 0).body.hidden).toBe(false);
    expect(run({ ...item }, 1, 0).body.hidden).toBe(true);
    expect(item).toEqual({ name: "Sprint", kind: "exercise" });
  });

  it.each([
    ["overviewAttendanceFilter", "overview", "Overview"],
    ["attendanceFilter", "athlete", "Week"],
  ])("removes %s through its change handler and returns focus", (key, mode, view) => {
    const script = ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT;
    const start = script.indexOf("trainingPlanElements." + key + '?.addEventListener("change"');
    const listener = script.slice(start, script.indexOf("\n});", start) + 4);
    const run = new Function(`
      let trainingPlanOverviewAttendanceFilter = "all", trainingPlanAttendanceFilter = "all";
      const values = [];
      function renderTrainingPlan${view}() { values.push(trainingPlan${mode === "overview" ? "Overview" : ""}AttendanceFilter); }
      const container = {
        replaceChildren() { this.childElementCount = 0; },
        append(button) { this.button = button; this.childElementCount++; },
      };
      const document = {
        querySelector: id => id === "#training-plan-${mode}-chips" ? container : null,
        createElement: () => ({ setAttribute() {}, append() {}, addEventListener(k, fn) { this[k] = fn; } }),
      };
      const select = {
        value: "excused", focus() { this.focused = true; },
        addEventListener(k, fn) { this[k] = fn; }, dispatchEvent(e) { this[e.type](); },
      };
      const trainingPlanElements = { ${key}: select };
      ${ULC_LIST_INTERACTION_SCRIPT}
      ${listener}
      select.change();
      container.button.click();
      return [values, container.hidden, select.focused];
    `);
    expect(run()).toEqual([["excused", "all"], true, true]);
  });
});
