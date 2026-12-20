// Shadow-only planner. Never use this output to skip an existing required job.
import { classifyUlcScope } from "./ci-ulc-scope.mjs";
import { execFileSync } from "node:child_process";

export function dependencyClosure(manifests, changedPaths){
  if(!Array.isArray(manifests)||!manifests.length||!Array.isArray(changedPaths)||!changedPaths.length)throw Error("missing inventory");
  const nodes=new Map(), roots=new Set();
  for(const {root,manifest} of manifests){
    if(!/^(apps|modules|packages)\/[a-z0-9-]+$/.test(root)||roots.has(root)||!/^@appbasis\/[a-z0-9-]+$/.test(manifest?.name)||nodes.has(manifest.name))throw Error("invalid workspace");
    roots.add(root);
    const deps=new Set();
    for(const field of ["dependencies","devDependencies","peerDependencies","optionalDependencies"]){
      for(const [name,version] of Object.entries(manifest[field]??{})){
        if(typeof version!=="string")throw Error("invalid dependency");
        if(name.startsWith("@appbasis/")||version.startsWith("workspace:"))deps.add(name);
      }
    }
    nodes.set(manifest.name,{root,deps});
  }
  for(const {deps} of nodes.values())for(const dep of deps)if(!nodes.has(dep))throw Error("unknown workspace dependency");
  const active=new Set(),done=new Set();
  function visit(name){
    if(active.has(name))throw Error("dependency cycle");
    if(done.has(name))return;
    active.add(name);
    for(const dep of nodes.get(name).deps)visit(dep);
    active.delete(name);done.add(name);
  }
  for(const name of nodes.keys())visit(name);
  const affected=new Set();
  for(const path of changedPaths){
    if(typeof path!=="string"||path.includes("..")||path.includes("//"))throw Error("invalid path");
    const entry=[...nodes].find(([,v])=>path.startsWith(v.root+"/"));
    if(!entry)throw Error("nonworkspace change");
    affected.add(entry[0]);
  }
  // Reverse closure: all consumers of changed components.
  let previous;
  do{
    previous=affected.size;
    for(const [name,{deps}] of nodes)if([...deps].some(dep=>affected.has(dep)))affected.add(name);
  }while(previous!==affected.size);
  // Forward closure: dependencies needed to test those consumers.
  const required=new Set(affected);
  function add(name){for(const dep of nodes.get(name).deps)if(!required.has(dep)){required.add(dep);add(dep);}}
  for(const name of affected)add(name);
  return {affected:[...affected].sort(),workspaceChecks:[...required].sort()};
}

export function previewScope(input){
  const full={scope:"full",reason:"unproven or nonlocal change",required:["all"],activation:false};
  try {
    if(input?.event!=="pull_request"||! /^[0-9a-f]{40}$/.test(input.base??"")||! /^[0-9a-f]{40}$/.test(input.head??"")||input.base===input.head)return full;
    const git=(...args)=>execFileSync("git",args,{cwd:input.cwd??process.cwd(),encoding:"utf8",maxBuffer:4*1024*1024});
    if(git("rev-parse","HEAD").trim()!==input.head)return full;
    git("merge-base","--is-ancestor",input.base,input.head);
    const raw=git("diff","--raw","--no-renames","--no-abbrev","-z",input.base,input.head,"--").split("\0");
    if(raw.pop()!==""||!raw.length||raw.length%2||raw.length>300)return full;
    for(let i=0;i<raw.length;i+=2){
      if(!/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(raw[i])||
        !/^(apps|modules|packages)\/[a-z0-9-]+\/(?:src|worker|test)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|css)$/.test(raw[i+1]))return full;
    }
    const paths=git("ls-tree","-r","--name-only",input.head).split("\n").filter(p=>/^(apps|modules|packages)\/[^/]+\/package\.json$/.test(p));
    const manifests=paths.map(path=>({root:path.slice(0,-13),manifest:JSON.parse(git("show",input.head+":"+path))}));
    const changedPaths=git("diff","--name-only","-z",input.base,input.head,"--").split("\0").filter(Boolean);
    const graph=dependencyClosure(manifests,changedPaths);
    return {scope:classifyUlcScope(input)==="ulc-local"?"ulc-local-candidate":"workspace-candidate",reason:"manifest closure only; non-import dependencies not certified",
      required:["all"],candidate:graph,activation:false};
  } catch {return full;}
}
