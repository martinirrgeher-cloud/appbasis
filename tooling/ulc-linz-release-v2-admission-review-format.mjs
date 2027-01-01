/** Format-only inspection of a personally authenticated external review.
 * Normalize ordinary line endings for parsing, NEVER for the immutable pin.
 * This module cannot authorize a merge, bypass the recorder or validate CI.
 */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const MARKER="<!-- ulc-independent-review:v1 ";
const SHA=/^[a-f0-9]{40}$/;
const verdictLine=/^(?:AP[0-9]+(?:\.[0-9]+)? )?REVIEW (PASS|FAIL)$/;
const normalize=text=>{
  if(typeof text!=="string")return null;
  const normalized=text.replace(/\r\n/g,"\n");
  return /[\r\0]/.test(normalized)?null:normalized;
};
const trimHorizontal=line=>line.replace(/^[\t ]+|[\t ]+$/g,"");
function verdictStatus(report){
  const normalized=normalize(report);
  if(normalized===null)return "INVALID_LINE_ENDINGS";
  const verdicts=normalized.split("\n").map(line=>verdictLine.exec(trimHorizontal(line))?.[1]).filter(Boolean);
  if(verdicts.includes("FAIL"))return "REVIEW_FAIL";
  if(verdicts.length>1)return "MULTIPLE_VERDICTS";
  return verdicts.length===1?"PASS":"MISSING_VERDICT";
}
export const hasCanonicalExternalReviewPass=report=>verdictStatus(report)==="PASS";
export function externalReviewPin({prNumber,baseSha,headSha,comment}={}){
  return "ULC-INDEPENDENT-REVIEW-V1:"+prNumber+":"+baseSha+":"+headSha+":"+comment.id+":"+
    createHash("sha256").update(comment.body,"utf8").digest("hex");
}

export function inspectExternalReviewFormat({body,prNumber,baseSha,headSha}={}){
  const fail=(code,report)=>({ok:false,code,...(report===undefined?{}:{report})});
  const text=normalize(body);
  if(text===null)return fail("INVALID_LINE_ENDINGS");
  if(!Number.isSafeInteger(prNumber)||prNumber<=0||!SHA.test(baseSha||"")||!SHA.test(headSha||""))
    return fail("INVALID_EXPECTED_SCOPE");
  if(!text.startsWith(MARKER))return fail("MISSING_HEADER");
  const header=/^<!-- ulc-independent-review:v1 ([^\n]+?) -->/.exec(text);
  if(!header)return fail("MALFORMED_HEADER");
  const rest=text.slice(header[0].length);
  // A second attestation, even inside the report, is never admitted.
  if(/<!--[\t ]*ulc-independent-review:/i.test(rest))return fail("MULTIPLE_HEADERS");
  let metadata;
  try{metadata=JSON.parse(header[1]);}catch{return fail("MALFORMED_METADATA");}
  if(!metadata||Array.isArray(metadata)||typeof metadata!=="object")return fail("MALFORMED_METADATA");
  // JSON.parse alone silently keeps the last value of duplicate keys.
  // The documented attestation is flat; reject repeated decoded key names
  // (including escaped spellings) rather than interpret ambiguous metadata.
  const keyTokens=[...header[1].matchAll(/"(?:[^"\\]|\\.)*"/g)]
    .filter(token=>/^[\t ]*:/.test(header[1].slice(token.index+token[0].length)))
    .map(token=>JSON.parse(token[0]));
  if(new Set(keyTokens).size!==keyTokens.length)return fail("DUPLICATE_METADATA_KEY");

  if(metadata.prNumber!==prNumber||metadata.baseSha!==baseSha||metadata.headSha!==headSha||
    metadata.provider!=="codex-chat"||metadata.verdict!=="PASS"||metadata.independent!==true||
    metadata.noOpenFindings!==true||metadata.ownerConfirmed!==true)return fail("METADATA_MISMATCH");
  // Allow one or more newline separators, including blank lines containing
  // spaces/tabs. The known copy/paste failure can concatenate the header
  // directly with REVIEW PASS; permit only that unambiguous verdict line.
  const separator=/^[\t ]*\n(?:[\t ]*\n)*/.exec(rest);
  const report=separator?rest.slice(separator[0].length):rest.replace(/^[\t ]+/,"");
  if(!separator&&verdictLine.exec(trimHorizontal(report.split("\n")[0]))?.[1]!=="PASS")
    return fail("INVALID_HEADER_BOUNDARY");
  if(report.length<40||!report.includes(headSha))return fail("INCOMPLETE_REPORT");
  const code=verdictStatus(report);
  return code==="PASS"?{ok:true,code,report}:fail(code,report);
}

// CLI reads an exact GitHub comment JSON object from stdin, not a rendered
// Markdown view or a newline-normalizing shell variable. Its hash is always
// over the original UTF-8 bytes represented by the stored body string.
function main(){
  try{
    const [pr,baseSha,headSha,...extra]=process.argv.slice(2);
    if(extra.length||!/^\d+$/.test(pr||"")||!SHA.test(baseSha||"")||!SHA.test(headSha||""))
      throw Error("USAGE: node ulc-linz-release-v2-admission-review-format.mjs PR BASE HEAD < comment.json");
    let c;try{c=JSON.parse(readFileSync(0,"utf8"));}catch{throw Error("INVALID_COMMENT_JSON");}
    if(!Number.isSafeInteger(c?.id)||c.id<=0||c.user?.login!=="martinirrgeher-cloud"||c.user?.type!=="User"||
      c.author_association!=="OWNER"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(c.created_at||"")||
      c.created_at!==c.updated_at)throw Error("INVALID_OWNER_COMMENT");
    const result=inspectExternalReviewFormat({body:c.body,prNumber:Number(pr),baseSha,headSha});
    if(!result.ok)throw Error(result.code);
    const pin=externalReviewPin({prNumber:Number(pr),baseSha,headSha,comment:c});
    console.log(JSON.stringify({status:"FORMAT_ONLY_PASS",pin,mergeAuthorized:false}));
  }catch(error){
    console.error(JSON.stringify({status:"FORMAT_ONLY_FAIL",reason:error.message,mergeAuthorized:false}));
    process.exitCode=1;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
