import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,readFile,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {assertDirectoryAncestors,exportTree,sourcePaths} from "./ulc-linz-k03b-parity.mjs";

async function setup(t){
  const root=await mkdtemp(join(tmpdir(),"ulc-k03b-path-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const source=join(root,"source");
  await mkdir(join(source,"apps/ulc-linz/worker"),{recursive:true});
  await mkdir(join(source,"apps/ulc-linz/test"),{recursive:true});
  await writeFile(join(source,"apps/ulc-linz/worker","one.ts"),"export const one = 1;\n");
  await writeFile(join(source,"apps/ulc-linz/test","two.test.ts"),"export const two = 2;\n");
  return {root,source};
}
test("K03b: complete worker/test source is readable without symlinks",async t=>{
  const {source}=await setup(t);
  const files=await sourcePaths(source);
  assert.deepEqual(files,[
    "apps/ulc-linz/test/two.test.ts",
    "apps/ulc-linz/worker/one.ts",
  ]);
});
test("K03b: reject worker root that is itself a symlink",async t=>{
  const {root,source}=await setup(t);
  const other=join(root,"other");
  await mkdir(join(other,"apps/ulc-linz"),{recursive:true});
  await symlink(join(source,"apps/ulc-linz/worker"),
    join(other,"apps/ulc-linz/worker"),"dir");
  await mkdir(join(other,"apps/ulc-linz/test"));
  await assert.rejects(sourcePaths(other),/symlink or non-directory/);
});
test("K03b: reject a symlink in an ancestor directory",async t=>{
  const {root,source}=await setup(t);
  await symlink(source,join(root,"alias"),"dir");
  await assert.rejects(assertDirectoryAncestors(join(root,"alias",
    "apps/ulc-linz/worker")),/symlink or non-directory/);
  await assert.rejects(sourcePaths(join(root,"alias")),/symlink or non-directory/);
});
test("K03b: never write an export through a symlink into assembled Stage",async t=>{
  const {root,source}=await setup(t);
  const files=await sourcePaths(source);
  await symlink(source,join(root,"stage-alias"),"dir");
  await assert.rejects(exportTree(source,join(root,"stage-alias","exported"),
    files),/symlink or non-directory/);
  await assert.rejects(readFile(join(source,"exported","apps/ulc-linz/worker/one.ts")),
    {code:"ENOENT"});
});
test("K03b: never write an export directly inside the assembled Stage",async t=>{
  const {source}=await setup(t);
  const files=await sourcePaths(source);
  await assert.rejects(exportTree(source,join(source,"exported"),files),
    /export target inside assembled source/);
  await assert.rejects(readFile(join(source,"exported","apps/ulc-linz/worker/one.ts")),
    {code:"ENOENT"});
});
test("K03b: safe export copies bytes, refuses overwrite",async t=>{
  const {root,source}=await setup(t);
  const files=await sourcePaths(source);
  const target=join(root,"exported");
  await exportTree(source,target,files);
  assert.deepEqual(await sourcePaths(target),files);
  for(const name of files)
    assert.deepEqual(await readFile(join(target,name)),await readFile(join(source,name)));
  await assert.rejects(exportTree(source,target,files),/output already exists/);
});
