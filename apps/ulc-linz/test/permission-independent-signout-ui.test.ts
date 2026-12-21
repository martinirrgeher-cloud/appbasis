import { describe, expect, it, vi } from "vitest";
import {
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

type View = "login" | "password" | "app";

function viewSwitcher() {
  const start = ULC_LINZ_APP_SCRIPT.indexOf("function showView(view) {");
  const end = ULC_LINZ_APP_SCRIPT.indexOf("\nfunction setBusy(", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);

  const elements = {
    loginView: { hidden: false },
    passwordView: { hidden: true },
    appView: { hidden: true },
    headerSignOut: { hidden: true },
  };
  const document = {
    body: { classList: { remove: vi.fn() } },
    dispatchEvent: vi.fn(),
  };
  const closeCountdownSettings = vi.fn();
  const run = new Function(
    "elements", "document", "closeCountdownSettings",
    "let videoLabStatisticsEpoch=0, videoLabStatisticsReady=true;\n" +
    ULC_LINZ_APP_SCRIPT.slice(start, end) + "\nreturn {showView, state:()=>({epoch:videoLabStatisticsEpoch,ready:videoLabStatisticsReady})};",
  )(elements, document, closeCountdownSettings) as {showView:(view:View)=>void;state:()=>{epoch:number;ready:boolean}};

  return { run:run.showView, state:run.state, elements, document };
}

describe("ULC session exit independent of module permissions", () => {
  it("places an accessible sign-out control outside permission-filtered app navigation", () => {
    const headerSignOut = ULC_LINZ_APP_HTML.indexOf('id="app-header-sign-out"');
    const appView = ULC_LINZ_APP_HTML.indexOf('id="app-view"');
    expect(headerSignOut).toBeGreaterThanOrEqual(0);
    expect(headerSignOut).toBeLessThan(appView);
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="app-header-sign-out" class="app-header__signout" type="button" hidden aria-label="Abmelden oder Benutzer wechseln"',
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      ".app-header__signout[hidden] { display: none !important; }",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'headerSignOut: document.querySelector("#app-header-sign-out")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'elements.headerSignOut?.addEventListener("click", () => void handleSignOut())',
    );
  });

  it("shows sign-out in every app session even when all module routes are unavailable", () => {
    const { run, elements, state, document } = viewSwitcher();
    // No module-rights / navigation flags are involved in the decision.
    run("app");
    expect(elements.appView.hidden).toBe(false);
    expect(elements.headerSignOut.hidden).toBe(false);
    run("password");
    expect(elements.headerSignOut.hidden).toBe(true);
    run("login");
    expect(elements.headerSignOut.hidden).toBe(true);
    expect(state()).toEqual({epoch:3,ready:false});
    expect(document.dispatchEvent.mock.calls.map(call=>call[0]?.type)).toEqual([
      "ulc-videolab-session-reset","ulc-role-profiles-session-reset","ulc-ap15-session-reset",
      "ulc-videolab-session-reset","ulc-role-profiles-session-reset","ulc-ap15-session-reset",
      "ulc-videolab-session-reset","ulc-role-profiles-session-reset","ulc-ap15-session-reset",
    ]);
  });

  it("uses the existing server-side sign-out and respects in-flight write guards", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'await requestJson("/api/auth/sign-out", { method: "POST" })',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (backgroundAttendanceSaves.size > 0)",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (elements.headerSignOut) elements.headerSignOut.disabled = true;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (elements.headerSignOut) elements.headerSignOut.disabled = false;",
    );
  });
});
