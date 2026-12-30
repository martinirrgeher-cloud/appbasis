/** Reserve the remaining GitHub REST primary budget before an irreversible
 * V28 Worker-first operation. The token/repository quota is shared; no
 * estimate can promise that unrelated concurrent clients will not consume it.
 * No token replacement, retry, caching of mutable remote evidence, or write. */
const must=(v,why)=>{if(!v)throw Error("V28 API BUDGET STOP: "+why);};
// Per historical segment: linked PR + PR + three review inventories + branch
// PR inventory + four workflow inventories + <=four job inventories + Main CI.
// Fixed bound covers final PR, signed baseline, compiled log request,
// current Main fences and AP20's two bounded 10-page scans + first-page checks.
export const V28_HISTORICAL_REST_BOUND=15;
export const V28_FINAL_PLAN_REST_BOUND=64;
// One review lane per regular segment, enforced in the controller. Bound:
// 1 linked PR + 1 PR + 4 inventories + 8 workflow/job reads + 1 Main CI +
// 2 log requests + 22 bounded AP20 pagination reads (10 pages + readback
// each) + 1 workflow + 2 comment readbacks + 1 base PR + 1 recorder job = 44.
// Reserve 48 per segment, retaining the existing fixed 64 and phase reserves.
// Three pending segments: 208 per plan, 704 remaining, 912 total <= 1000.
export const V28_REGULAR_SEGMENT_REST_BOUND=48;
export const V28_REGULAR_MAX_PENDING_SQUASHES=3;
export function v28RemainingRestBudget({historicalSegments,phase,mode="worker-first"}={}){
  must(Number.isSafeInteger(historicalSegments)&&historicalSegments>=1&&historicalSegments<=31,"invalid history size");
  must(mode==="worker-first"||mode==="regular-update"&&historicalSegments<=V28_REGULAR_MAX_PENDING_SQUASHES,"invalid budget mode or regular-update history size");
  // Each regular segment can independently require two bounded recorder scans,
  // readbacks, four CI inventories/jobs, Main CI and two job-log fetches.
  const perSegment=mode==="regular-update"?V28_REGULAR_SEGMENT_REST_BOUND:V28_HISTORICAL_REST_BOUND;
  const plan=perSegment*historicalSegments+V28_FINAL_PLAN_REST_BOUND;
  // Build reuses the same-job preflight plan. Upload's immediate readback
  // reuses the just-authenticated upload plan; every write boundary and the
  // final receipt still run a fresh complete source proof.
  const remaining={preflight:3*plan+80,upload:2*plan+50,deploy:plan+32};
  must(Object.hasOwn(remaining,phase),"invalid budget boundary");
  return remaining[phase];
}
export function assertV28RestBudget({rate,historicalSegments,phase,mode="worker-first"}={}){
  const required=v28RemainingRestBudget({historicalSegments,phase,mode});
  const core=rate?.resources?.core;
  must(Number.isSafeInteger(core?.limit)&&core.limit>0&&Number.isSafeInteger(core.remaining)&&
    core.remaining>=0&&core.remaining<=core.limit&&Number.isSafeInteger(core.reset)&&core.reset>0,
    "authenticated core quota unavailable");
  must(core.remaining>=required,"insufficient remaining core quota before "+phase+" ("+core.remaining+" < "+required+")");
  return Object.freeze({phase,historicalSegments,remaining:core.remaining,required,reset:core.reset});
}
export async function readV28RestBudget({token,historicalSegments,phase,mode="worker-first",request=fetch}={}){
  must(typeof token==="string"&&token.length>0,"authenticated token required");
  const response=await request("https://api.github.com/rate_limit",{
    headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
    redirect:"error",signal:AbortSignal.timeout(30000)});
  must(response.ok,"GitHub rate-limit read failed");
  return assertV28RestBudget({rate:await response.json(),historicalSegments,phase,mode});
}
