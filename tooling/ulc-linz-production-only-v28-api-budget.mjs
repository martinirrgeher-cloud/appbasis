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
// One review lane per regular segment. The repository-wide AP20 status
// inventory is shared only inside each fresh plan (<=11 calls + final readback).
// Per segment: 44 prior maximum - 11 shared status reads = 33; reserve 37.
// Four pending segments: 224 per plan, 752 remaining, 976 total <= 1000.
export const V28_REGULAR_SEGMENT_REST_BOUND=37;
export const V28_REGULAR_PLAN_FIXED_BOUND=V28_FINAL_PLAN_REST_BOUND+12;
export const V28_REGULAR_MAX_PENDING_SQUASHES=4;
// Source-only checkpoint has one complete independent evidence replay; it is
// never a provider write. The later release uses the current review inventory
// digest fence (three reads per historical PR) plus the bounded active lane.
export const AP26_MAINTENANCE_REST_PER_SEGMENT=20;
export const AP26_MAINTENANCE_REST_FIXED=40;
export const AP26_MAINTENANCE_REVIEW_READS=81; // 27 x reviews, inline comments, issue comments
export function v28RemainingRestBudget({historicalSegments,phase,mode="worker-first"}={}){
  if(mode==="ap26-maintenance-checkpoint"){
    must(Number.isSafeInteger(historicalSegments)&&historicalSegments>=1&&historicalSegments<=32&&phase==="checkpoint","invalid maintenance history or phase");
    return AP26_MAINTENANCE_REST_FIXED+AP26_MAINTENANCE_REST_PER_SEGMENT*historicalSegments;
  }
  if(mode==="regular-update-ap26-checkpoint"){
    must(Number.isSafeInteger(historicalSegments)&&historicalSegments>=2&&historicalSegments<=V28_REGULAR_MAX_PENDING_SQUASHES,"invalid active maintenance bridge size");
    // Checkpoint itself is always a critical bot-reviewed maintenance commit;
    // no functional acceptance, no AP20 recorder scan, one retained CI log.
    const plan=V28_REGULAR_PLAN_FIXED_BOUND+18+V28_REGULAR_SEGMENT_REST_BOUND*(historicalSegments-1)+AP26_MAINTENANCE_REVIEW_READS;
    const remaining={admission:4*plan+80,preflight:3*plan+80,upload:2*plan+50,deploy:plan+32};
    must(Object.hasOwn(remaining,phase),"invalid checkpoint budget boundary");
    return remaining[phase];
  }
  must(Number.isSafeInteger(historicalSegments)&&historicalSegments>=1&&historicalSegments<=31,"invalid history size");
  must(mode==="worker-first"||mode==="regular-update"&&historicalSegments<=V28_REGULAR_MAX_PENDING_SQUASHES,"invalid budget mode or regular-update history size");
  // Each regular segment still requires its own recorder-run scan and evidence.
  const perSegment=mode==="regular-update"?V28_REGULAR_SEGMENT_REST_BOUND:V28_HISTORICAL_REST_BOUND;
  const plan=perSegment*historicalSegments+(mode==="regular-update"?V28_REGULAR_PLAN_FIXED_BOUND:V28_FINAL_PLAN_REST_BOUND);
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
