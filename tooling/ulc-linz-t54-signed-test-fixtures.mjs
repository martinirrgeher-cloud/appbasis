/**
 * TP-03: preserve exact signed T54 historical test bytes without tracking
 * redundant test copies. NO release, SQL, network or provider activity.
 * All outputs are under a caller-owned disposable build root.
 */
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";

export const T54_SIGNED_TESTS=Object.freeze([
  Object.freeze({name:"exercise-options-lifecycle",source:"apps/ulc-linz/test/k03b-t54-exercise-options-lifecycle.test.ts",target:"t54-exercise-options-lifecycle.test.ts",blobSha:"f2c917064a14f9e3518221a139ffdd4fef5cdc9b"}),
  Object.freeze({name:"training-block-category-gate",source:"apps/ulc-linz/test/k03b-t54-training-block-category-gate.test.ts",target:"t54-training-block-category-gate.test.ts",blobSha:"42c3963b97ed673a0744efc6179cef0aa2d804c7"}),
  Object.freeze({name:"standard-module-inactive-duplicates",source:"apps/ulc-linz/test/k03b-t54-standard-module-inactive-duplicates.test.ts",target:"t54-standard-module-inactive-duplicates.test.ts",blobSha:"3eaf835e1b5faf02e57709218cdd7c7ebc7e659b"})
]);

export function assertT54SignedTestBytes(bytes,blobSha){
  if(!Buffer.isBuffer(bytes)||typeof blobSha!=="string"||!/^[a-f0-9]{40}$/.test(blobSha))
    throw Error("T54 historical fixture bytes/hash invalid");
  const actual=createHash("sha1").update("blob "+bytes.length+"\\0").update(bytes).digest("hex");
  if(actual!==blobSha)throw Error("T54 historical signed test source drift: "+blobSha);
}

export async function overlayT54SignedTests(buildRoot){
  if(typeof buildRoot!=="string"||!buildRoot.trim())
    throw Error("T54 historical fixture requires a disposable build root");
  const destination=join(buildRoot,"apps/ulc-linz/test");
  for(const entry of T54_SIGNED_TESTS){
    const bytes=await readFile(new URL("../"+entry.source,import.meta.url));
    assertT54SignedTestBytes(bytes,entry.blobSha);
    await mkdir(destination,{recursive:true});
    await writeFile(join(destination,entry.target),bytes,{mode:0o644});
  }
}
