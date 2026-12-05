import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML } from "../worker/ui";
// The production source is evidence-pinned. T17 alone copies this reviewed text into an isolated Worker build.
import { ULC_LINZ_PRIVACY_HTML } from "../../../releases/ulc-linz/t17/reviewed-privacy-info-ui";

describe("T02: publicly available privacy notice without unrequested mail distribution", () => {
  it("keeps the existing privacy link immediately after the login form", () => {
    expect(ULC_LINZ_APP_HTML).toMatch(
      /id="login-form"[\s\S]*?<\/form>\s*<p class="summary"><a href="\/datenschutz">Datenschutzinformation<\/a><\/p>/,
    );
    expect(ULC_LINZ_APP_HTML).toContain('href="/datenschutz"');
  });

  it("offers a privacy page without requiring sign-in or new consent controls", () => {
    expect(ULC_LINZ_PRIVACY_HTML).toContain("Datenschutzinformation");
    expect(ULC_LINZ_PRIVACY_HTML).toContain("Stand: 5. Dezember 2026");
    expect(ULC_LINZ_PRIVACY_HTML).toContain("ohne Anmeldung");
    expect(ULC_LINZ_PRIVACY_HTML).toContain('href="/datenschutz"');
    expect(ULC_LINZ_PRIVACY_HTML).toContain("mailto:martin.irrgeher@gmail.com");
    expect(ULC_LINZ_PRIVACY_HTML).not.toContain("einmalig per E-Mail");
    expect(ULC_LINZ_PRIVACY_HTML).not.toContain("bei Einführung zusätzlich");
  });

  it("does not imply passive availability alone informed non-app contacts", () => {
    expect(ULC_LINZ_PRIVACY_HTML).toContain("Personen ohne eigenen App-Zugang");
    expect(ULC_LINZ_PRIVACY_HTML).toContain("Erhebung ihrer Kontaktdaten");
    expect(ULC_LINZ_PRIVACY_HTML).toContain("auf diese Information hingewiesen werden");
  });
});
