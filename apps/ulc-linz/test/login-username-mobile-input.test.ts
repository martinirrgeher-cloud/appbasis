import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("mobile login username input", () => {
  it("disables keyboard capitalization, autocorrect and spellcheck without changing autocomplete", () => {
    const input = ULC_LINZ_APP_HTML.match(/<input\s+id="login-username"[^>]*>/)?.[0];
    expect(input).toBeDefined();
    expect(input).toContain('autocomplete="username"');
    expect(input).toContain('autocapitalize="none"');
    expect(input).toContain('autocorrect="off"');
    expect(input).toContain('spellcheck="false"');
    expect(input).toContain("required");
  });

  it("keeps the existing password controls and permission-independent logout untouched", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="login-password" type="password" autocomplete="current-password" required');
    expect(ULC_LINZ_APP_HTML).toContain('id="app-header-sign-out" class="app-header__signout" type="button" hidden aria-label="Abmelden oder Benutzer wechseln"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('elements.headerSignOut?.addEventListener("click", () => void handleSignOut())');
  });
});
