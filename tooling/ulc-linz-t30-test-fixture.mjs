/**
 * T30: TEST FILES ONLY in the two disposable, signed T29 Git worktrees.
 * Never modifies application source, migrations, live providers or checkout.
 * The pinned T19 tests predate the new T29 detail interface and option tests.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {readFile,writeFile,lstat,realpath} from "node:fs/promises";
import {basename,dirname,join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";

const OLD_WORKER_TEST="316c4e7b298eaefc2d44e8cbd87fc716beaf8028";
const NEW_WORKER_TEST="2ba454e50ee3e5da2b2e1f76004e93b5a3de5598";
const T29_OPTIONS_TEST="7242535c4967c4e38954e1e2b14491a76d438df4";
const original=String.raw`      async read() {
        return null;
      },
      async create(organizationId, _identityId, input) {`;
const updated=String.raw`      async read() {
        return null;
      },
      // T29 single-item API retrieves item + options together. This mock is
      // test-only; the live service uses a shared organization advisory lock.
      async readWithVocabulary(organizationId, identityId, exerciseId) {
        return {
          item: await this.read(organizationId, identityId, exerciseId),
          vocabulary: [],
        };
      },
      async create(organizationId, _identityId, input) {`;
function hash(content){
  const bytes=Buffer.isBuffer(content)?content:Buffer.from(content,"utf8");
  return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
}
function ensure(ok,message){if(!ok)throw Error("T30 test-fixture STOP: "+message);}
export async function overlaySignedT30Tests(root){
  ensure(typeof root==="string"&&resolve(root)===root,
    "target must be absolute");
  ensure(await realpath(root)===root,"target must be real path");
  const owner=dirname(root);
  ensure(["preview","production"].includes(basename(root))&&
    basename(owner).startsWith("ulc-t29-feature-worktree-")&&
    dirname(owner)===await realpath(tmpdir()),
    "only owned temporary T29 candidate worktrees accepted");
  const folder=join(root,"apps/ulc-linz/test");
  const stat=await lstat(folder);
  ensure(stat.isDirectory()&&!stat.isSymbolicLink(),"test folder invalid");
  const workerPath=join(folder,"worker.test.ts");
  const before=await readFile(workerPath);
  ensure(hash(before)===OLD_WORKER_TEST,"historical worker-test pin drift");
  const text=before.toString("utf8");
  ensure(text.split(original).length===2,"worker-test interface anchor ambiguous");
  const replacement=text.replace(original,()=>updated);
  ensure(hash(replacement)===NEW_WORKER_TEST,
    "test-only detail-interface overlay not pinned");
  // This is a signed T29 *historical* test overlay, not the current
  // canonical test file. Its original Git blob must never change when
  // K03b extends the live regression with stronger inactive-label checks.
  const currentPath=new URL(
    "../apps/ulc-linz/test/exercise-catalog-options.test.ts",import.meta.url);
  const currentStat=await lstat(currentPath);
  ensure(currentStat.isFile()&&!currentStat.isSymbolicLink(),
    "canonical options regression test is missing or redirected");
  const originalTest=spawnSync("git",["cat-file","blob",T29_OPTIONS_TEST],{
    cwd:resolve(dirname(fileURLToPath(import.meta.url)),".."),
    encoding:null,maxBuffer:4_000_000,
  });
  ensure(!originalTest.error&&originalTest.status===0&&
    Buffer.isBuffer(originalTest.stdout),
    "immutable T29 options regression blob unavailable");
  const options=originalTest.stdout;
  ensure(hash(options)===T29_OPTIONS_TEST,
    "T29 options regression source pin drift");
  const optionsPath=join(folder,"exercise-catalog-options.test.ts");
  await writeFile(optionsPath,options,{flag:"wx",mode:0o644});
  await writeFile(workerPath,replacement,{mode:0o644});
  ensure(hash(await readFile(workerPath))===NEW_WORKER_TEST &&
    hash(await readFile(optionsPath))===T29_OPTIONS_TEST,
    "temporary test overlay verification failed");
  return Object.freeze({workerTest:NEW_WORKER_TEST,optionsTest:T29_OPTIONS_TEST});
}
if(process.argv[1]&&
   new URL("file://"+resolve(process.argv[1])).href===import.meta.url){
  ensure(process.argv.length===3,"require exactly one worktree root");
  await overlaySignedT30Tests(process.argv[2]);
  console.log("T30 exact pinned TEST-ONLY fixtures applied.");
}
