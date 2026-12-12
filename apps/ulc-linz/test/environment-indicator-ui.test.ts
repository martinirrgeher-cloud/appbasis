import { describe, expect, it } from "vitest";
import {
 ULC_ENVIRONMENT_HTML, ULC_ENVIRONMENT_CSS, ULC_ENVIRONMENT_SCRIPT,
 ULC_PRODUCTION_ORIGIN, ULC_TEST_HOST, ULC_PRODUCTION_HOST,
} from "../worker/environment-indicator-ui";
import {ULC_LINZ_APP_HTML, ULC_LINZ_APP_CSS, ULC_LINZ_APP_SCRIPT} from "../worker/ui";

type Element = { hidden: boolean; dataset: {mode?:string}; textContent:string };
function render(hostname:string) {
 const nodes = new Map<string,Element>();
 for(const id of ["ulc-environment-indicator","ulc-environment-label","ulc-environment-message","ulc-environment-canonical-link"]) {
  nodes.set("#"+id,{hidden:true,dataset:{},textContent:""});
 }
 const window={location:{hostname}};
 const document={querySelector:(key:string)=>nodes.get(key)||null};
 new Function("window","document",ULC_ENVIRONMENT_SCRIPT)(window,document);
 return {
  banner:nodes.get("#ulc-environment-indicator")!,
  label:nodes.get("#ulc-environment-label")!,
  message:nodes.get("#ulc-environment-message")!,
  link:nodes.get("#ulc-environment-canonical-link")!,
 };
}
describe("ULC canonical production versus separate test Worker indicator",()=>{
 it("keeps the canonical production app entirely free of an environment banner",()=>{
  const x=render(ULC_PRODUCTION_HOST);
  expect(x.banner.hidden).toBe(true);
  expect(x.label.textContent).toBe("");
  expect(x.message.textContent).toBe("");
  expect(x.link.hidden).toBe(true);
  // Repeated evaluation must not revive the previously removed production badge.
  expect(ULC_ENVIRONMENT_SCRIPT).not.toContain('label.textContent = "PRODUKTIV"');
  expect(ULC_ENVIRONMENT_CSS).not.toContain('data-mode="production"');
 });
 it("shows TESTVERSION and a direct production link on the old workers.dev hostname",()=>{
  const x=render(ULC_TEST_HOST);
  expect(x.banner.hidden).toBe(false);
  expect(x.banner.dataset.mode).toBe("test");
  expect(x.label.textContent).toBe("TESTVERSION");
  expect(x.message.textContent).toContain("Testumgebung");
  expect(x.link.hidden).toBe(false);
  expect(ULC_ENVIRONMENT_HTML).toContain('href="'+ULC_PRODUCTION_ORIGIN+'/"');
 });
 it("never treats any unknown hostname or preview as production",()=>{
  for(const name of ["localhost","appbasis-ulc-linz-production.example.com","other.martin-irrgeher.workers.dev",""]) {
   const x=render(name);
   expect(x.banner.dataset.mode).toBe("other");
   expect(x.label.textContent).toBe("NICHT PRODUKTIV");
   expect(x.link.hidden).toBe(false);
  }
 });
 it("is present in login, password change and authenticated app shell without modifying auth code",()=>{
  expect(ULC_LINZ_APP_HTML).toContain('id="ulc-environment-indicator"');
  expect(ULC_LINZ_APP_HTML.indexOf('id="ulc-environment-indicator"')).toBeLessThan(ULC_LINZ_APP_HTML.indexOf('id="login-view"'));
  expect(ULC_LINZ_APP_HTML).toContain('id="login-form"');
  expect(ULC_LINZ_APP_HTML).toContain('id="password-view"');
  expect(ULC_LINZ_APP_HTML).toContain('id="app-view"');
  expect(ULC_LINZ_APP_SCRIPT).toContain("configureUlcEnvironmentIndicator();");
  expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/auth/sign-in"');
  expect(ULC_LINZ_APP_SCRIPT).toContain('requestJson("/api/auth/sign-out"');
  expect(ULC_LINZ_APP_CSS).toContain(ULC_ENVIRONMENT_CSS);
  expect(ULC_ENVIRONMENT_CSS).toContain('[hidden]');
 });
});
