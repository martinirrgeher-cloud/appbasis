import {execFileSync} from "node:child_process";
import {readFileSync,statSync} from "node:fs";
import {resolve,posix} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const CODE=/\.(?:[cm]?js|[cm]?ts|tsx|jsx|json|jsonc|yml|yaml|md|sql|html|sh)$/i;
const TEXT_LIMIT=1024*1024;
const TRACKED=/(?:\.github\/workflows|tooling|apps|modules|packages|docs|releases)\/[A-Za-z0-9._/-]+\.(?:tsx|mjs|cjs|jsx|jsonc|yaml|json|yml|sql|md|ts|js|sh)(?=$|[^A-Za-z0-9._/-])/g;
const RELATIVE=/["'](\.{1,2}\/[^"'\n\s]+)["']/g;
const EXTENSIONS=["",".mjs",".cjs",".js",".ts",".tsx",".json",".jsonc",".yml",".yaml","/index.ts","/index.mjs"];

export function trackedPaths(){
  return execFileSync("git",["ls-files","-z"],{cwd:ROOT,encoding:"utf8",maxBuffer:12*1024*1024})
    .split("\0").filter(Boolean).map(x=>x.replaceAll("\\","/"));
}
function candidates(from,ref){
  const clean=ref.split(/[?#]/)[0];
  if(!clean||clean.startsWith("https:"))return [];
  const base=clean.startsWith("./")||clean.startsWith("../")
    ?posix.normalize(posix.join(posix.dirname(from),clean))
    :clean.replace(/^\.\//,"");
  return EXTENSIONS.map(s=>base+s).filter(x=>!x.startsWith("../")&&!x.startsWith("/"));
}
function extractEdges(from,body,existing){
  const out=new Set();
  const text=body.replaceAll("\\/","/");
  for(const match of text.matchAll(TRACKED)){
    const path=match[0];
    if(existing.has(path)&&path!==from)out.add(path);
  }
  for(const match of text.matchAll(RELATIVE)){
    for(const path of candidates(from,match[1])){
      if(existing.has(path)&&path!==from){out.add(path);break;}
    }
  }
  return out;
}
export function analyzeCallgraph({files,contents}){
  const existing=new Set(files);
  const edges=new Map();
  const incoming=new Map();
  const roots=new Set();
  const manualCandidates=[];
  const unknownContent=[];
  for(const file of files){
    const body=contents.get(file);
    if(body===undefined){if(CODE.test(file))unknownContent.push(file);continue;}
    if(!CODE.test(file))continue;
    const targets=extractEdges(file,body,existing);
    edges.set(file,targets);
    for(const to of targets){
      if(!incoming.has(to))incoming.set(to,new Set());
      incoming.get(to).add(file);
    }
    if(/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file)||
       /(^|\/)package\.json$/.test(file)||
       /^(?:apps|modules|packages)\/[^/]+\/test\/.*\.test\.[cm]?[jt]sx?$/.test(file)||
       /^apps\/ulc-linz\/(?:worker\/index\.ts|index\.html|src\/main\.tsx)$/.test(file)){
      roots.add(file);
    }
    if(/(?:process\.argv|import\.meta\.main|#!\/usr\/bin\/env)/.test(body)&&
       /^tooling\/.*\.(?:mjs|js)$/.test(file))manualCandidates.push(file);
  }
  const reachable=new Set(roots),queue=[...roots];
  for(let i=0;i<queue.length;i++){
    for(const target of edges.get(queue[i])||[]){
      if(!reachable.has(target)){reachable.add(target);queue.push(target);}
    }
  }
  const tooling=files.filter(x=>/^tooling\/.*\.(?:mjs|cjs|js|ts|tsx)$/.test(x));
  const toolingTests=tooling.filter(x=>/\.test\.[cm]?[jt]sx?$/.test(x));
  const workflowFiles=files.filter(x=>/^\.github\/workflows\/[^/]+\.ya?ml$/.test(x));
  const testFiles=files.filter(x=>/\.test\.[cm]?[jt]sx?$/.test(x));
  const manualSet=new Set(manualCandidates);
  const unreached=tooling.filter(x=>!reachable.has(x));
  const unreferenced=unreached.filter(x=>!incoming.has(x));
  const unknownScriptReferences=tooling.filter(x=>
    /\.(?:mjs|cjs|js)$/.test(x)&&!reachable.has(x)&&!manualSet.has(x));
  return Object.freeze({
    sourceFiles:files.length,workflowFiles:workflowFiles.length,
    testFiles:testFiles.length,toolingFiles:tooling.length,
    toolingTests:toolingTests.length,rootCount:roots.size,
    referenced:reachable.size,unknownContent:unknownContent.length,
    unreachedTooling:unreached.length,unreferencedTooling:unreferenced.length,
    manualEntrypoints:manualCandidates.filter(x=>!reachable.has(x)).length,
    staticUnreferencedTooling:unreferenced.slice(0,100).sort(),
    manualOnlyExamples:manualCandidates.filter(x=>!reachable.has(x)).slice(0,30).sort(),
    unknownScriptReferences:unknownScriptReferences.length,
    safety:"Candidate inventory only. Indirect imports, generated sources, dynamic commands and manually started workflows require independent proof before deleting any file."
  });
}
// Inventory is a planning aid. A textual mention is not a test execution
// and lack of an explicit mention is not evidence that a test is obsolete.
const TEST_PATH=/\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const TEST_LITERAL=/[A-Za-z0-9._/-]+\.(?:test|spec)\.[cm]?[jt]sx?(?![\w./-])/gi;
const MIGRATION_PATH=/(?:\/migrations?\/.*\.sql$|^tooling\/[^/]*migration[^/]*\.sql$)/i;
export function buildTestInventory({files,contents}){
  const paths=[...new Set(files)].sort();
  const tests=paths.filter(path=>TEST_PATH.test(path));
  const testSet=new Set(tests);
  const references=new Map(tests.map(path=>[path,new Set()]));
  const unresolved=new Set(),unknownSources=[];
  const sources=paths.filter(path=>/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path)||/(^|\/)package\.json$/.test(path));
  for(const source of sources){
    const body=contents.get(source);
    if(body===undefined){unknownSources.push(source);continue;}
    let candidates=[{label:source,text:body}];
    const manifest=source.endsWith("package.json");
    if(manifest){
      try{
        const scripts=JSON.parse(body).scripts??{};
        if(typeof scripts!=="object"||Array.isArray(scripts))throw Error("Invalid scripts");
        candidates=Object.entries(scripts).map(([name,value])=>{
          if(typeof value!=="string")throw Error("Invalid script");
          return {label:source+"#"+name,text:value};
        });
      }catch{unknownSources.push(source);continue;}
    }
    for(const {label,text} of candidates){
      for(const match of text.matchAll(TEST_LITERAL)){
        const literal=match[0],rootPath=posix.normalize(literal);
        // Package scripts normally execute from the package directory; do not
        // assume workflow working-directory, shell cd, or filters from text.
        const possible=new Set([rootPath]);
        if(manifest)possible.add(posix.normalize(posix.join(posix.dirname(source),literal)));
        const resolved=[...possible].filter(path=>testSet.has(path));
        if(resolved.length===1)references.get(resolved[0]).add(label);
        else unresolved.add(label+" :: "+literal);
      }
    }
  }
  const testFiles=tests.map(path=>({
    path,
    area:path.startsWith("apps/ulc-linz/")?"ulc-linz":path.startsWith("tooling/")?"tooling":"other",
    kind:/postgres|\.pg\./i.test(path)?"postgres-candidate":/browser|chromium|playwright/i.test(path)?"browser-candidate":"unclassified",
    explicitReferences:[...references.get(path)].sort(),
    disposition:"UNREVIEWED"
  }));
  const migrationCandidates=paths.filter(path=>MIGRATION_PATH.test(path));
  return {
    testFiles,migrationCandidates,
    summary:{
      tests:testFiles.length,
      explicitReferences:testFiles.filter(test=>test.explicitReferences.length>0).length,
      noExplicitReference:testFiles.filter(test=>test.explicitReferences.length===0).length,
      migrationCandidates:migrationCandidates.length,
      unresolvedReferences:unresolved.size,
      unknownSources:unknownSources.length,
      byArea:Object.fromEntries(["ulc-linz","tooling","other"].map(area=>[area,testFiles.filter(test=>test.area===area).length]))
    },
    unresolvedReferences:[...unresolved].sort(),unknownSources,
    safety:"Static inventory only. Runner discovery, actual execution, active assertions and applied migrations require separate evidence. No deletion or release authorization."
  };
}

export function scanRepository({inventory=false,includeInventorySummary=false}={}){
  const files=trackedPaths();
  const contents=new Map();
  for(const file of files){
    if(!CODE.test(file))continue;
    try{
      if(statSync(resolve(ROOT,file)).size>TEXT_LIMIT)continue;
      contents.set(file,readFileSync(resolve(ROOT,file),"utf8"));
    }catch{ /* missing or unreadable tracked file: classify as unknown, never delete */ }
  }
  const result=analyzeCallgraph({files,contents});
  if(!inventory)return includeInventorySummary?{...result,testInventorySummary:buildTestInventory({files,contents}).summary}:result;
  const revision=execFileSync("git",["rev-parse","HEAD"],{cwd:ROOT,encoding:"utf8"}).trim();
  const trackedWorktreeClean=execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd:ROOT,encoding:"utf8"}).trim()==="";
  return {...buildTestInventory({files,contents}),revision,trackedWorktreeClean};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const inventory=process.argv.includes("--inventory");
  const result=scanRepository({inventory,includeInventorySummary:process.argv.includes("--summary")});
  if(inventory)console.log(JSON.stringify(result,null,2));
  else if(process.argv.includes("--summary")){
    const safe={...result,staticUnreferencedTooling:result.staticUnreferencedTooling.slice(0,25),manualOnlyExamples:result.manualOnlyExamples.slice(0,10)};
    console.log(JSON.stringify(safe,null,2));
  }else console.log(JSON.stringify(result,null,2));
}
