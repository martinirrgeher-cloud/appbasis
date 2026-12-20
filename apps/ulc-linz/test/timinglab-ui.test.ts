import { expect, it, vi } from "vitest";
import { timingScript } from "../worker/timinglab-ui";
import { audience } from "../worker/timinglab";
import { ULC_LINZ_APP_HTML } from "../worker/ui";

it("opens only the configured origin and hands off once, to the exact ready popup, until session reset",async () => {
  const origin = "https://timing.invalid";
  const grant = {appOrigin:origin,token:"synthetic",audience};
  const popup = {location:{replace:vi.fn()},postMessage:vi.fn(),close:vi.fn()};
  const listeners = new Map<string,(event?:unknown)=>Promise<void>>();
  const node = (id:string) => ({
    addEventListener:(name:string,fn:()=>Promise<void>)=>listeners.set(id+name,fn),
    replaceChildren:vi.fn(),
  });
  const doc = {...node(""),getElementById:node};
  const win = {...node(""),open:vi.fn(()=>popup),removeEventListener:(key:string)=>listeners.delete(key)};
  const request = vi.fn(async () => grant);
  new Function("document","window","location","requestJson",timingScript)(doc,win,{origin:"https://ulc.invalid"},request);
  expect(ULC_LINZ_APP_HTML).toContain('id="tl-link"');
  expect(ULC_LINZ_APP_HTML).toContain("Messmethode · VideoLab");
  expect(ULC_LINZ_APP_HTML).toContain("Messmethode · Lichtschranke");
  await listeners.get("tl-linkclick")!();
  expect(popup.location.replace).toHaveBeenCalledWith(origin+"/");
  const ready = {origin,source:popup,data:{type:"timinglab-ready",audience}};
  for (const patch of [{origin:"https://other.invalid"},{source:{}},{data:{type:"timinglab-ready",audience:"video"}}])
    listeners.get("message")!({...ready,...patch});
  expect(popup.postMessage).not.toHaveBeenCalled();
  listeners.get("message")!(ready);
  expect(popup.postMessage).toHaveBeenCalledWith({type:"timinglab-grant",...grant},origin);
  expect(listeners.has("message")).toBe(false);
  await listeners.get("tl-linkclick")!();
  listeners.get("ulc-videolab-session-reset")!();
  expect(listeners.has("message")).toBe(false);
});
