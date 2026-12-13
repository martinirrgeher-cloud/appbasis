import { describe, expect, it, vi } from "vitest";
import {
  ULC_LINZ_APP_CORE_CSS,
  ULC_LINZ_APP_SCRIPT,
  ULC_LINZ_DEFERRED_CSS_ASSETS,
  ULC_LINZ_STATIC_ASSETS,
  generatedUiResponse,
} from "../worker/ui";

type Link = {
  rel: string;
  href: string;
  listeners: Record<string, () => void>;
  remove: ReturnType<typeof vi.fn>;
  addEventListener(type: string, handler: () => void): void;
};

function makeStyleLoader() {
  const links: Link[] = [];
  const targets = new Map<string, {
    setAttribute: ReturnType<typeof vi.fn>;
    removeAttribute: ReturnType<typeof vi.fn>;
  }>();
  const document = {
    createElement(): Link {
      return {
        rel: "", href: "", listeners: {},
        remove: vi.fn(),
        addEventListener(type: string, handler: () => void) {
          this.listeners[type] = handler;
        },
      };
    },
    head: { appendChild(link: Link) { links.push(link); } },
    querySelector(selector: string) {
      const section = selector.match(/data-app-section="([^"]+)"/)?.[1];
      if (!section) return null;
      if (!targets.has(section)) {
        targets.set(section, { setAttribute: vi.fn(), removeAttribute: vi.fn() });
      }
      return targets.get(section)!;
    },
  };
  const start = ULC_LINZ_APP_SCRIPT.indexOf("const ulcDeferredStylePaths = ");
  const end = ULC_LINZ_APP_SCRIPT.indexOf("\nconst elements = {", start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const factory = new Function(
    "document", "elements", "showMessage",
    ULC_LINZ_APP_SCRIPT.slice(start, end) +
      "\nreturn { ulcWarmViewStyles, ulcPrepareViewStyles };",
  );
  const loader = factory(document, { appSessionMessage: {} }, vi.fn()) as {
    ulcWarmViewStyles(section: string): void;
    ulcPrepareViewStyles(section: string): void;
  };
  return { ...loader, links, targets };
}

describe("F2 intent-aware deferred CSS warmup", () => {
  it("never adds a feature stylesheet to login, home or an unrelated view", async () => {
    const loader = makeStyleLoader();
    loader.ulcWarmViewStyles("home");
    loader.ulcWarmViewStyles("registration");
    loader.ulcWarmViewStyles("attendance");
    expect(loader.links).toHaveLength(0);
    const html = await generatedUiResponse(new Request("https://ulc.test/"))!.text();
    expect(html).toContain(ULC_LINZ_STATIC_ASSETS.css);
    expect(html).not.toContain(ULC_LINZ_DEFERRED_CSS_ASSETS.training);
    expect(ULC_LINZ_APP_CORE_CSS).not.toContain(".training-plan-mode-panel");
  });

  it("starts catalog/training fetches only on view intent, with no duplicate load on click", async () => {
    const loader = makeStyleLoader();
    loader.ulcWarmViewStyles("training-plans");
    loader.ulcWarmViewStyles("training-blocks");
    expect(loader.links.map((link) => link.href)).toEqual([
      ULC_LINZ_DEFERRED_CSS_ASSETS.catalog,
      ULC_LINZ_DEFERRED_CSS_ASSETS.training,
    ]);
    loader.ulcPrepareViewStyles("training-plans");
    expect(loader.links).toHaveLength(2);
    loader.links[0]!.listeners.load!();
    loader.links[1]!.listeners.load!();
    await vi.waitFor(() => {
      expect(loader.targets.get("training-plans")?.removeAttribute)
        .toHaveBeenCalledWith("data-css-pending");
    });
    loader.ulcPrepareViewStyles("training-blocks");
    expect(loader.links).toHaveLength(2);
  });

  it("quietly discards a failed speculative fetch and retries normally on navigation", async () => {
    const loader = makeStyleLoader();
    loader.ulcWarmViewStyles("kids");
    expect(loader.links).toHaveLength(1);
    loader.links[0]!.listeners.error!();
    await vi.waitFor(() => expect(loader.links[0]!.remove).toHaveBeenCalledOnce());
    loader.ulcPrepareViewStyles("kids");
    expect(loader.links).toHaveLength(2);
    loader.links[1]!.listeners.load!();
    await vi.waitFor(() => {
      expect(loader.targets.get("kids")?.removeAttribute)
        .toHaveBeenCalledWith("data-css-pending");
    });
  });

  it("delegates pointer, touch and keyboard intent only while authenticated UI is visible", () => {
    const start = ULC_LINZ_APP_SCRIPT.indexOf("function ulcWarmControlStyles(event) {");
    const end = ULC_LINZ_APP_SCRIPT.indexOf(
      'for (const control of document.querySelectorAll("[data-nav-view]")) {', start,
    );
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const listeners = new Map<string, (event: unknown) => void>();
    const document = {
      addEventListener(event: string, handler: (event: unknown) => void) {
        listeners.set(event, handler);
      },
    };
    const elements = { appView: { hidden: true } };
    const warm = vi.fn();
    const factory = new Function(
      "document", "elements", "ulcWarmViewStyles",
      ULC_LINZ_APP_SCRIPT.slice(start, end),
    );
    factory(document, elements, warm);
    expect([...listeners.keys()]).toEqual(["pointerover", "focusin", "pointerdown"]);
    const control = {
      disabled: false,
      hidden: false,
      dataset: { navView: "training-plans" },
      closest(selector: string) { return selector === "[hidden]" ? null : this; },
    };
    listeners.get("pointerover")!({ target: control });
    expect(warm).not.toHaveBeenCalled();
    elements.appView.hidden = false;
    listeners.get("pointerover")!({ target: control });
    listeners.get("focusin")!({ target: control });
    expect(warm).toHaveBeenCalledTimes(2);
    expect(warm).toHaveBeenCalledWith("training-plans");
    control.disabled = true;
    listeners.get("pointerdown")!({ target: control });
    expect(warm).toHaveBeenCalledTimes(2);
    control.disabled = false;
    control.dataset.navView = "attendance";
    listeners.get("pointerdown")!({ target: control });
    expect(warm).toHaveBeenCalledTimes(2);
  });

  it("keeps the production app as one immutable JS asset: runtime splitting needs a separate guarded step", () => {
    const response = generatedUiResponse(new Request("https://ulc.test" + ULC_LINZ_STATIC_ASSETS.js));
    expect(response?.headers.get("cache-control")).toContain("immutable");
    expect(ULC_LINZ_APP_SCRIPT).toContain("void restoreSession();");
    expect(ULC_LINZ_APP_SCRIPT).toContain("backgroundFlushAttendanceOnLeave");
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });
});
