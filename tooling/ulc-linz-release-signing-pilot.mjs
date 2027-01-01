/** Protected manual pilot only. Never invokes a signer, provider or ledger
 * writer. The existing job alone runs the pinned GitHub attestation action. */
import {mkdirSync,writeFileSync,readFileSync,lstatSync} from "node:fs";
import {join,isAbsolute} from "node:path";
import {verifySigningPilotLedger} from "./ulc-linz-release-ledger-config.mjs";
import {signingPilotSubjects,verifySigningPilotAttestation} from "./ulc-linz-release-attested-inputs.mjs";
const stop=(ok)=>{if(!ok)throw Error("SIGNING_PILOT_STOP");};
function boundedFile(path,max){
  stop(typeof path==="string"&&isAbsolute(path));
  const s=lstatSync(path);stop(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);
  const raw=readFileSync(path);stop(raw.length===s.size);return raw;
}
try{
  stop(process.argv.length===3&&["prepare","verify"].includes(process.argv[2])&&isAbsolute(process.env.RUNNER_TEMP??""));
  const context=await verifySigningPilotLedger(),expected=signingPilotSubjects(context);
  const dir=join(process.env.RUNNER_TEMP,"ulc-n4-signing-pilot");
  const subject=join(dir,"pilot-subject.json"),predicate=join(dir,"pilot-predicate.json");
  if(process.argv[2]==="prepare"){
    mkdirSync(dir,{mode:0o700});
    writeFileSync(subject,expected.subjectBytes,{flag:"wx",mode:0o600});
    writeFileSync(predicate,expected.predicateBytes,{flag:"wx",mode:0o600});
    console.log("N4_SIGNING_PILOT_INPUTS_PASS");
  }else{
    const raw=boundedFile(subject,65536),claim=boundedFile(predicate,65536);
    stop(raw.equals(expected.subjectBytes)&&claim.equals(expected.predicateBytes));
    // The verifier's child process does not need the private observation or pin.
    delete process.env.ULC_N4_LEDGER_ADMIN_OBSERVATION;
    delete process.env.ULC_N4_LEDGER_ADMIN_OBSERVATION_SHA256;
    const r=verifySigningPilotAttestation({context,subjectBytes:raw,bundleBytes:boundedFile(process.env.BUNDLE_PATH,4*1024*1024)});
    stop(r.pilotSignatureVerified&&!r.productionSignatureVerified&&!r.allowsRelease&&!r.deploymentAuthorized);
    console.log("N4_ISOLATED_SIGNING_PILOT_PASS "+JSON.stringify(r));
  }
}catch{console.error("N4_ISOLATED_SIGNING_PILOT_STOP");process.exitCode=1;}
