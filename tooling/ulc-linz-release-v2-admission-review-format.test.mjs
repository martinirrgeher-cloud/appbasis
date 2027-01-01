import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {inspectExternalReviewFormat,hasCanonicalExternalReviewPass,externalReviewPin} from "./ulc-linz-release-v2-admission-review-format.mjs";

const scope={prNumber:1099,baseSha:"14311e701eb20dc5e68cbd82a51557ff9a2594f6",headSha:"fee6ddac2231292965206c76e12cb07302ba1338"};
const metadata={...scope,provider:"codex-chat",verdict:"PASS",independent:true,noOpenFindings:true,ownerConfirmed:true};
const header="<!-- ulc-independent-review:v1 "+JSON.stringify(metadata)+" -->";
const report="REVIEW PASS\n\nIndependent cumulative review of "+scope.headSha+"; no open findings.";
const body=header+"\n\n"+report;
const inspect=(text,expected=scope)=>inspectExternalReviewFormat({body:text,...expected});
const comment={id:8277310615,user:{login:"martinirrgeher-cloud",type:"User"},author_association:"OWNER",created_at:"2027-01-01T08:48:37Z",updated_at:"2027-01-01T08:48:37Z",body};

test("AP26 review format: both observed copy/paste representations and ordinary blank lines are admitted",()=>{
  for(const candidate of [body,body.replaceAll("\n","\r\n"),header+report,header+"\n"+report,
    header+" \t\r\n\t \r\n\n"+report,header+"\n\n  REVIEW PASS  \n\n"+scope.headSha+" unchanged; no findings",
    header+"\t"+report,header+"\n\n"+report.replace("REVIEW PASS","AP26.1 REVIEW PASS")]){
    assert.equal(inspect(candidate).ok,true,JSON.stringify(candidate));
  }
  assert.equal(hasCanonicalExternalReviewPass("report\r\nAP26.1 REVIEW PASS\r\n"),true);
  assert.equal(hasCanonicalExternalReviewPass("report\nAP26.1 RELEASE CONTROLLER REVIEW PASS"),false);
});

test("AP26 review format: ambiguous, incomplete, conflicting or foreign evidence fails closed",()=>{
  const variants=[
    ["MISSING_HEADER","\n"+body],
    ["MALFORMED_HEADER",body.replace(" -->","-- >")],
    ["MALFORMED_METADATA",body.replace('"prNumber":1099','"prNumber":')],
    ["DUPLICATE_METADATA_KEY",body.replace('"prNumber":1099','"prNumber":1098,"prNumber":1099')],
    ["DUPLICATE_METADATA_KEY",body.replace('"prNumber":1099','"prNumber":1098,"pr\\u004eumber":1099')],
    ["MULTIPLE_HEADERS",body+"\n"+header],
    ["MULTIPLE_HEADERS",body+"\n<!-- ulc-independent-review:v2 malformed -->"],
    ["INVALID_HEADER_BOUNDARY",header+"Other words\n"+report],
    ["INVALID_LINE_ENDINGS",body.replace("\n\n","\r")],
    ["INCOMPLETE_REPORT",header+"\n\nREVIEW PASS"],
    ["INCOMPLETE_REPORT",body.replace("Independent cumulative review of "+scope.headSha,"Other commit")],
    ["MISSING_VERDICT",body.replace("REVIEW PASS","Report says PASS")],
    ["REVIEW_FAIL",body+"\n REVIEW FAIL \r\n"],
    ["REVIEW_FAIL",body.replace("REVIEW PASS","REVIEW FAIL")],
    ["MULTIPLE_VERDICTS",body+"\nAP26.1 REVIEW PASS"],
    ["METADATA_MISMATCH",body.replace('"ownerConfirmed":true','"ownerConfirmed":false')],
    ["METADATA_MISMATCH",body.replace('"provider":"codex-chat"','"provider":"other"')],
    ["METADATA_MISMATCH",body.replace('"independent":true','"independent":false')],
    ["METADATA_MISMATCH",body.replace('"noOpenFindings":true','"noOpenFindings":false')],
    ["METADATA_MISMATCH",body.replace('"verdict":"PASS"','"verdict":"FAIL"')],
  ];
  for(const [code,candidate] of variants)assert.equal(inspect(candidate).code,code,JSON.stringify(candidate));
  for(const expected of [{...scope,prNumber:1098},{...scope,headSha:"a".repeat(40)},{...scope,baseSha:"b".repeat(40)}])
    assert.equal(inspect(body,expected).code,"METADATA_MISMATCH");
  for(const text of ["REVIEW PASS\r\nREVIEW FAIL","REVIEW PASS\nREVIEW PASS","REVIEW PASS\r",null])
    assert.equal(hasCanonicalExternalReviewPass(text),false);
});

test("AP26 review format: pins remain byte-exact and CLI cannot authorize a merge",()=>{
  const crlf={...comment,body:body.replaceAll("\n","\r\n")};
  const pin=c=>externalReviewPin({...scope,comment:c});
  assert.notEqual(pin(comment),pin(crlf));
  assert.equal(pin(crlf).split(":").at(-1),createHash("sha256").update(crlf.body,"utf8").digest("hex"));
  const path=fileURLToPath(new URL("./ulc-linz-release-v2-admission-review-format.mjs",import.meta.url));
  const run=c=>spawnSync(process.execPath,[path,String(scope.prNumber),scope.baseSha,scope.headSha],{input:JSON.stringify(c),encoding:"utf8"});
  const pass=run(crlf);
  assert.equal(pass.status,0,pass.stderr);
  assert.deepEqual(JSON.parse(pass.stdout),{status:"FORMAT_ONLY_PASS",pin:pin(crlf),mergeAuthorized:false});
  for(const c of [{...crlf,body:body+"\nREVIEW FAIL"},{...crlf,updated_at:"2027-01-01T09:00:00Z"},
    {...crlf,user:{login:"not-owner",type:"User"}},{...crlf,author_association:"MEMBER"}]){
    const fail=run(c);
    assert.equal(fail.status,1);
    assert.equal(JSON.parse(fail.stderr).mergeAuthorized,false);
    assert.equal(fail.stdout,"");
  }
});
