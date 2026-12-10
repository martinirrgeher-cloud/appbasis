import assert from "node:assert/strict";
import test from "node:test";

import {
  verifyGeneratedAppPreview,
  verifyGeneratedAppPreviewUi,
} from "./generated-app-preview-smoke.mjs";

const BASE_URL = "https://appbasis-demo.example.test";

const HTML = '<!doctype html><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'";

test("accepts a generated preview UI only with the expected security boundary", async () => {
  const result = await verifyGeneratedAppPreviewUi({
    baseURL: BASE_URL,
    fetchImpl: async () =>
      new Response(HTML, {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "content-security-policy": CSP,
        },
      }),
  });

  assert.deepEqual(result, { status: "ui-reachable" });
});

test("generic preview smoke composes health, UI and fail-closed runtime checks", async () => {
  const observed = [];
  const result = await verifyGeneratedAppPreview({
    baseURL: BASE_URL,
    appId: "demo",
    fetchImpl: async (url) => {
      observed.push(String(url));
      const pathname = new URL(url).pathname;
      if (pathname === "/api/health") {
        return Response.json({ status: "ok", appId: "demo" });
      }
      if (pathname === "/") {
        return new Response(HTML, {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": CSP,
          },
        });
      }
      return Response.json(
        {
          error: {
            code: "SESSION_INVALID",
            message: "A valid session is required.",
          },
        },
        { status: 401 },
      );
    },
  });

  assert.deepEqual(result, {
    health: { status: "ok", appId: "demo" },
    ui: { status: "ui-reachable" },
    runtime: { status: "session-required" },
  });
  assert.deepEqual(observed, [
    BASE_URL + "/api/health",
    BASE_URL + "/",
    BASE_URL + "/api/tasks",
  ]);
});

test("versioned preview UI must supply both public immutable code assets on the same origin", async () => {
  const script = "/assets/ulc-app-p02-12abc.js";
  const stylesheet = "/assets/ulc-app-p02-34def.css";
  const html = '<!doctype html><link rel="stylesheet" href="' + stylesheet +
    '"><script type="module" src="' + script + '"></script>';
  const requests = [];
  const result = await verifyGeneratedAppPreviewUi({
    baseURL: BASE_URL,
    fetchImpl: async (url, init) => {
      requests.push({ url: String(url), method: init?.method });
      const path = new URL(url).pathname;
      if (path === "/") {
        return new Response(html, {
          headers: { "content-type": "text/html", "content-security-policy": CSP },
        });
      }
      if (path === script || path === stylesheet) {
        return new Response(path === script ? "export const app = true;" : "body { display: block; }", {
          headers: {
            "content-type": path === script ? "text/javascript" : "text/css",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      }
      throw new Error("Unrecognized outgoing network path");
    },
  });
  assert.equal(result.status, "ui-reachable");
  assert.deepEqual(requests.map((x) => x.url), [
    BASE_URL + "/", BASE_URL + stylesheet, BASE_URL + script,
  ]);
  assert.ok(requests.every((x) => x.method === "GET"));
});

test("rejects poisoned versioned assets and does not fetch noncanonical or external URLs", async () => {
  const script = "/assets/ulc-app-p02-12abc.js";
  const stylesheet = "/assets/ulc-app-p02-34def.css";
  for (const variant of ["wrong-cache", "cookie", "missing", "empty"]) {
    const html = '<!doctype html><link rel="stylesheet" href="' + stylesheet +
      '"><script type="module" src="' + script + '"></script>';
    await assert.rejects(verifyGeneratedAppPreviewUi({
      baseURL: BASE_URL,
      fetchImpl: async (url) => {
        const path = new URL(url).pathname;
        if (path === "/") return new Response(html, {
          headers: { "content-type": "text/html", "content-security-policy": CSP },
        });
        return new Response(variant === "empty" ? "" : "safe", {
          status: variant === "missing" ? 404 : 200,
          headers: {
            "content-type": path === script ? "text/javascript" : "text/css",
            "cache-control": variant === "wrong-cache"
              ? "no-store" : "public, max-age=31536000, immutable",
            ...(variant === "cookie" ? { "set-cookie": "unexpected=1" } : {}),
          },
        });
      },
    }), /versioned asset failed integrity\/availability checks/);
  }
  const malicious = '<link rel="stylesheet" href="/assets/ulc-app-good.css">' +
    '<script type="module" src="https://evil.example/steal.js"></script>';
  const observed = [];
  await assert.rejects(verifyGeneratedAppPreviewUi({
    baseURL: BASE_URL,
    fetchImpl: async (url) => {
      observed.push(url);
      return new Response(malicious, {
        headers: { "content-type": "text/html", "content-security-policy": CSP },
      });
    },
  }), /missing generated assets/);
  assert.deepEqual(observed, [BASE_URL + "/"]);
});

test("rejects generated preview HTML without required CSP", async () => {
  await assert.rejects(
    verifyGeneratedAppPreviewUi({
      baseURL: BASE_URL,
      fetchImpl: async () =>
        new Response(HTML, {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    }),
    /security headers are incomplete/,
  );
});
