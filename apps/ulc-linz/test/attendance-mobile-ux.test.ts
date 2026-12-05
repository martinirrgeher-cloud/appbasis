import { describe, expect, it } from "vitest";
import { ULC_U12_HTML, ULC_U12_CSS, ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_HTML, ULC_U14_CSS, ULC_U14_SCRIPT, ULC_KIDS_HTML, ULC_KIDS_CSS, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";

describe("Attendance mobile UX across Kids, U12 and U14", () => {
  for (const [area, html, css, script] of [
    ["U12", ULC_U12_HTML, ULC_U12_CSS, ULC_U12_SCRIPT],
    ["U14", ULC_U14_HTML, ULC_U14_CSS, ULC_U14_SCRIPT],
    ["Kindertraining", ULC_KIDS_HTML, ULC_KIDS_CSS, ULC_KIDS_SCRIPT],
  ] as const) {
    it(area + ": keeps original attendance checkbox, right-aligned fixed status and identity-only info overlay", () => {
      const prefix = area === "Kindertraining" ? "kids" : area.toLowerCase();
      expect(css).toContain("." + prefix + "-person__identity");
      expect(css).toContain("grid-template-columns:minmax(0,1fr) 108px");
      expect(css).toContain("grid-column:2; justify-self:end; width:108px");
      expect(script).toContain('identity.className = "' + prefix + '-person__identity"');
      expect(script).toContain("identity.append(name);");
      expect(script).toContain("label.append(answer);");
      expect(script).toContain("row.append(identity, label);");
      expect(script).toContain("identity.append(info);");
      expect(script).toContain('info.textContent = "ⓘ";');
      expect(script).toContain('info.setAttribute("aria-haspopup", "dialog");');
      expect(script).toContain('info.setAttribute("aria-controls", "' + prefix + '-details-dialog");');
      expect(script).toContain('info.dataset.' + prefix + 'InfoId = person.athleteId;');
      expect(script).toContain('input.dataset.' + prefix + 'AthleteId = person.athleteId;');
      expect(script).toContain("if (person.notes || person.contacts.length > 0) {");
      expect(script).toContain("person.contacts.some((contact) => contact.isEmergency)");
      expect(script).toContain("open" + (area === "Kindertraining" ? "Kids" : area) + "AthleteDetails(info.dataset." + prefix + "InfoId)");
      expect(html).toContain('id="' + prefix + '-details-dialog"');
      // Notes and contact fields remain in the dialog, not the roster row.
      const roster = script.slice(script.indexOf("function render" + (area === "Kindertraining" ? "Kids" : area) + "Attendance()"), script.indexOf("function " + (area === "Kindertraining" ? "kids" : prefix) + "CalendarWeekStart"));
      expect(roster).not.toContain("contact.phone");
      expect(roster).not.toContain("contact.contactName");
      expect(script).toContain("const person = " + prefix + "Snapshot?.participants.find(");
      expect(script).toContain('notesBody.textContent = person.notes?.trim()');
      expect(script).toContain('phone.textContent = "Telefon: " + contact.phone');
    });

    it(area + ": retains category gear without introducing a second category action", () => {
      const prefix = area === "Kindertraining" ? "kids" : area.toLowerCase();
      expect(html.match(new RegExp('data-youth-category-area="' + (area === "Kindertraining" ? "kindertraining" : prefix) + '"', "g"))).toHaveLength(1);
      expect(html).toContain("⚙");
      expect(css).toContain("." + prefix + "-category-shortcut { position:absolute; top:6px; right:9px;");
      expect(css).toContain("background:transparent; color:var(--secondary)");
      expect(css).toContain("padding-right:62px");
    });
  }

  it("Kids: puts date navigation, current training and reload on ONE mobile row", () => {
    expect(ULC_KIDS_HTML).toContain('id="kids-date" required aria-label="Trainingstag auswählen"');
    expect(ULC_KIDS_HTML).toContain('id="kids-today" aria-label="Zum aktuellen Training" title="Zum aktuellen Training">Aktuell</button>');
    expect(ULC_KIDS_HTML).toContain('id="kids-reload"');
    const mobile = ULC_KIDS_CSS.slice(ULC_KIDS_CSS.indexOf("/* Kids only: date, current-training"));
    expect(mobile).toContain("grid-template-columns: minmax(0, 1fr) auto;");
    expect(mobile).toContain(".kids-date-shortcuts {\n    grid-column: 2;\n    grid-row: 1;");
    expect(mobile).toContain(".kids-date-nav {\n    grid-column: 1;\n    grid-row: 1;");
    expect(mobile).not.toContain("grid-row: 2;");
    // No calendar/navigation behavior is changed. The previous calendar rule stays effective.
    expect(ULC_KIDS_SCRIPT).toContain("const kidsFollowGroupCalendar = true;");
    expect(ULC_U12_SCRIPT).toContain("const u12FollowGroupCalendar = false;");
    expect(ULC_U14_SCRIPT).toContain("const u14FollowGroupCalendar = false;");
  });
});
