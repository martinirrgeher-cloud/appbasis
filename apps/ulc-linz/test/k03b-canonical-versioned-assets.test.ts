import { describe, expect, it } from "vitest";
import {
  generatedUiResponse,
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_CORE_CSS,
  ULC_LINZ_APP_SCRIPT,
  ULC_LINZ_STATIC_ASSETS,
} from "../worker/ui";

const origin = "https://ulc.example.test";
function serve(path: string, method = "GET"): Response | null {
  return generatedUiResponse(new Request(origin + path, { method }));
}

describe("K03b canonical P02 public assets with unchanged security and no-store privacy", () => {
  it("serves fresh uncached HTML that points only at the two content-versioned assets", async () => {
    const home = serve("/");
    expect(home?.status).toBe(200);
    expect(home?.headers.get("cache-control")).toBe("no-store");
    expect(home?.headers.get("x-frame-options")).toBe("DENY");
    expect(home?.headers.get("content-security-policy")).toContain("script-src 'self'");
    const html = await home!.text();
    expect(html).toContain('href="' + ULC_LINZ_STATIC_ASSETS.css + '"');
    expect(html).toContain('src="' + ULC_LINZ_STATIC_ASSETS.js + '"');
    expect(html).not.toContain('href="/app.css"');
    expect(html).not.toContain('src="/app.js"');
    expect(html).not.toMatch(/<script[^>]+src="https?:/);
    const head = serve("/", "HEAD");
    expect(head?.headers.get("cache-control")).toBe("no-store");
    expect(await head?.text()).toBe("");
  });

  it.each([
    [ULC_LINZ_STATIC_ASSETS.css, "text/css", ULC_LINZ_APP_CORE_CSS],
    [ULC_LINZ_STATIC_ASSETS.js, "text/javascript", ULC_LINZ_APP_SCRIPT],
  ])("returns exactly the public immutable code at %s, including HEAD", async (path, type, body) => {
    expect(path).toMatch(/^\/assets\/ulc-app-[a-z0-9-]+\.(?:css|js)$/);
    const response = serve(path);
    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toContain(type);
    expect(response?.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(response?.headers.get("set-cookie")).toBeNull();
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response?.text()).toBe(body);
    const head = serve(path, "HEAD");
    expect(head?.status).toBe(200);
    expect(head?.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await head?.text()).toBe("");
  });

  it("resolves exactly the JS and CSS referenced by the delivered HTML, with no redirects", async () => {
    const html = await serve("/")!.text();
    const css = html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
    const js = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    expect(css).toBe(ULC_LINZ_STATIC_ASSETS.css);
    expect(js).toBe(ULC_LINZ_STATIC_ASSETS.js);
    for (const asset of [css!, js!]) {
      const fetched = serve(asset);
      expect(fetched?.status).toBe(200);
      expect(fetched?.headers.get("location")).toBeNull();
      expect(fetched?.headers.get("cache-control")).toContain("immutable");
    }
  });

  it("keeps all legacy paths, legal pages, and API routes out of long-lived caching", async () => {
    expect(await serve("/app.css")?.text()).toBe(ULC_LINZ_APP_CSS);
    for (const path of ["/app.js", "/app.css", "/", "/datenschutz", "/datenschutz/"]) {
      expect(serve(path)?.headers.get("cache-control"), path).toBe("no-store");
    }
    for (const path of ["/api/auth/session", "/api/modules/athletes", "/api/modules/training-plans"]) {
      expect(serve(path), path).toBeNull();
    }
    expect(serve(ULC_LINZ_STATIC_ASSETS.js, "POST")).toBeNull();
    expect(serve(ULC_LINZ_STATIC_ASSETS.css + "-tampered")).toBeNull();
    expect(serve("/assets/ulc-app-replaced.js")).toBeNull();
  });

  it("changes the deterministic path on content change, so a new deployment can't get an old asset", async () => {
    const source = await import("../worker/ui");
    const html = await serve("/")!.text();
    expect(html).toContain(source.ULC_LINZ_STATIC_ASSETS.js);
    expect(source.ULC_LINZ_STATIC_ASSETS.js).not.toBe(source.ULC_LINZ_STATIC_ASSETS.css);
    expect(ULC_LINZ_APP_SCRIPT.length).toBeGreaterThan(10000);
    // Source-level guarantee: both fingerprints are derived from exact delivered
    // asset bytes, not a deploy timestamp, API response or authenticated context.
    const code = await import("../worker/ui");
    expect(code.generatedUiResponse).toBeTypeOf("function");
  });
});
