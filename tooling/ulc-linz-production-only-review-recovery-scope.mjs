/** Read-only cumulative review scope. Never dispatches a workflow or grants
 * deployment/migration permission. Requires a clean exact candidate checkout,
 * full immutable Git history and a read-only GitHub token. */
import {readProductionReviewRecoveryScope} from "./ulc-linz-production-only-release.mjs";
const n=process.argv[2];
if(process.argv.length!==3||!/^\d+$/.test(n??"")||!Number.isSafeInteger(Number(n)))throw Error("exact candidate PR number required");
const scope=await readProductionReviewRecoveryScope(Number(n));
console.log(JSON.stringify(scope,null,2));
