import { describe, expect, it } from "vitest";
import { ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT as controller } from "../worker/masterdata-catalog-controller-script";
import { ULC_LINZ_APP_HTML as html, ULC_LINZ_APP_CSS as css } from "../worker/ui";

describe("AP22 masterdata presentation", () => {
  it("uses the existing tab targets and current tab selection for both categories", () => {
    expect(controller).toContain('["general", "Allgemein", "athletes"]');
    expect(controller).toContain('["video", "VideoLab", "video-disciplines"]');
    expect(controller).toContain("showMasterdataTab(firstTab)");
    expect(controller).toContain("syncMasterdataPresentation(target)");
    expect(controller).toContain("bindMasterdataPresentation(root)");
    expect(css).toContain('[data-presentation-category="general"] [data-presentation-category="video"]');
    expect(css).toContain('[data-presentation-category="video"] [data-presentation-category="general"]');
    for (const tab of ["athletes", "trainers", "groups", "options", "video-disciplines", "video-schemas", "video-distance-schemas", "role-profiles"]) {
      expect(html).toContain('data-masterdata-tab="' + tab + '"');
    }
    expect(html).toMatch(/data-masterdata-tab="options" hidden/);
    expect(html).toMatch(/data-masterdata-tab="role-profiles" hidden/);
  });
});

describe("AP23 athlete card presentation", () => {
  it("relocates the original checkbox, with its original label and status", () => {
    expect(html.match(/id="vl-athlete-enabled"/g)).toHaveLength(1);
    expect(html).toContain('id="vl-athlete-enabled" type="checkbox" disabled');
    expect(html).toContain("Für VideoLab freigeben");
    expect(controller).toContain("anchor.after(setting)");
    expect(controller).toContain("anchor.parentElement.after(feedback)");
    expect(css).toContain(".vl-athlete-setting:has(input:checked)");
    expect(css).toContain(".vl-athlete-setting:has(input:disabled)");
    expect(css).toContain(".vl-athlete-setting:has(input:focus-visible)");
    expect(html).toContain('id="vl-athlete-selection-status"');
  });
});
