/**
 * AppBasis Release V2: conservative, reusable Git-diff risk classifier.
 *
 * No credentials, remote provider calls, migrations or releases.
 * Only actual changed paths and newly added SQL can qualify as FAST/STANDARD.
 * Operator-supplied "risk" labels never override these results.
 */
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";

const RANK=Object.freeze({NONE:0,FAST:1,STANDARD:2,CRITICAL:3});
const SHA=/^[0-9a-f]{40}$/;
const FILE=/^[.a-zA-Z0-9][a-zA-Z0-9_./-]{0,299}$/;
const NAME="[a-z_][a-z0-9_]*";
const SAFE_TYPES="(?:text|uuid|integer|bigint|boolean|date|timestamptz)";
const SENSITIVE=/(^|[/. _-])(auth|login|identity|admin|accounts?|access|audit|api|sessions?|permissions?|roles?|grants?|acl|rls|security|privacy|secrets?|credentials?|tokens?|passwords?|migrations?|backups?|restores?|deploys?|releases?|cloudflare|neon|worker-config|data-erasure|lifecycle)([/. _-]|$)/i;
// SQL is special: generic "migrations/" cannot make every additive DDL
// critical, but auth/identity/restriction paths and target tables always must.
const SQL_SENSITIVE=/(^|[/. _-])(auth|login|identity|admin|accounts?|access|audit|api|sessions?|permissions?|roles?|grants?|acl|rls|security|privacy|secrets?|credentials?|tokens?|passwords?|backups?|restores?|deploys?|releases?|cloudflare|neon|worker-config|data-erasure|lifecycle)([/. _-]|$)/i;
const SQL_TARGET_SENSITIVE=/\bpublic\.[a-z_]*(?:auth|session|permission|identity|users?|accounts?|roles?|grants?|audit|security|verification|credentials?|recovery|oauth|mfa|security|privacy|secrets?|tokens?)[a-z_]*\b/i;
const NONRELEASE=/^(?:docs\/|[^/]+\.md$|CHANGELOG(?:\.md)?$|\.github\/ISSUE_TEMPLATE\/)/;
const TEST=/^(?:test\/|tests\/|apps\/[^/]+\/test\/|modules\/[^/]+\/test\/)/;
const APP=/^apps\/[a-z][a-z0-9-]*\//;
const MODULE=/^modules\/[a-z][a-z0-9-]*\//;

function reject(message){throw new Error("Release V2 STOP: "+message);}
function validPath(path){
  if(typeof path!=="string"||!FILE.test(path)||path.includes("//")||
     path.split("/").some(part=>part==="."||part==="..")||path.endsWith("/"))
    reject("invalid changed path");
  return path;
}
function ensureStatus(status){
  if(!/^[A-Z]$/.test(status))reject("invalid or unhandled git change type");
  return status;
}
function removeCommentsAndSplit(input){
  if(typeof input!=="string"||input.length===0||input.length>1024*1024)
    reject("SQL missing or unexpectedly large");
  const parts=[];let current="",state="plain",depth=0;
  for(let i=0;i<input.length;i++){
    const c=input[i],n=input[i+1];
    if(state==="line"){if(c==="\n"){state="plain";current+=" ";}continue;}
    if(state==="block"){
      if(c==="/"&&n==="*"){depth++;i++;continue;}
      if(c==="*"&&n==="/"){depth--;i++;if(depth===0){state="plain";current+=" ";}continue;}
      continue;
    }
    if(state==="quote"){
      current+=c;
      if(c==="'"){if(n==="'"){current+=n;i++;}else state="plain";}
      continue;
    }
    if(state==="identifier"){
      current+=c;
      if(c==='"'){if(n==='"'){current+=n;i++;}else state="plain";}
      continue;
    }
    if(c==="-"&&n==="-"){state="line";i++;continue;}
    if(c==="/"&&n==="*"){state="block";depth=1;i++;continue;}
    if(c==="'"){state="quote";current+=c;continue;}
    if(c==='"'){state="identifier";current+=c;continue;}
    if(c==="$"||c==="\\")reject("SQL dollar-body / psql meta-command requires CRITICAL review");
    if(c===";"){if(current.trim())parts.push(current.trim());current="";continue;}
    current+=c;
  }
  if(!["plain","line"].includes(state))reject("unterminated SQL token/comment");
  if(current.trim())reject("SQL must end with a semicolon");
  if(parts.length>40)reject("SQL migration unexpectedly long");
  return parts;
}
function splitColumns(body){
  const values=[];let chunk="",depth=0,inString=false;
  for(let i=0;i<body.length;i++){
    let c=body[i];
    if(c==="'"){chunk+=c;if(inString&&body[i+1]==="'"){chunk+="'";i++;}else inString=!inString;continue;}
    if(!inString){
      if(c==="(")depth++;
      if(c===")")depth--;
      if(depth<0) return null;
      if(c===","&&depth===0){values.push(chunk.trim());chunk="";continue;}
    }
    chunk+=c;
  }
  if(inString||depth!==0)return null;
  values.push(chunk.trim());
  return values;
}
function simpleNewTable(statement){
  const match=statement.match(new RegExp("^CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+public\\.("+NAME+")\\s*\\(([\\s\\S]+)\\)$","i"));
  if(!match)return false;
  const columns=splitColumns(match[2]);if(!columns||columns.length===0||columns.length>100)return false;
  let found=0;
  for(const column of columns){
    if(new RegExp("^PRIMARY\\s+KEY\\s*\\(\\s*"+NAME+"(?:\\s*,\\s*"+NAME+")*\\s*\\)$","i").test(column))continue;
    const pattern=new RegExp("^"+NAME+"\\s+"+SAFE_TYPES+
      "(?:\\s+NOT\\s+NULL)?(?:\\s+DEFAULT\\s+(?:NULL|true|false|-?[0-9]+|'(?:[^']|'')*'|now\\(\\)|gen_random_uuid\\(\\)))?(?:\\s+PRIMARY\\s+KEY)?$","i");
    if(!pattern.test(column))return false;
    found++;
  }
  return found>0;
}
function simpleAddColumn(statement){
  const pattern=new RegExp("^ALTER\\s+TABLE\\s+public\\."+NAME+
    "\\s+ADD\\s+COLUMN\\s+IF\\s+NOT\\s+EXISTS\\s+"+NAME+
    "\\s+"+SAFE_TYPES+"(?:\\s+NULL)?(?:\\s+DEFAULT\\s+(?:NULL|true|false|-?[0-9]+|'(?:[^']|'')*'))?$","i");
  return pattern.test(statement);
}
function simpleIndex(statement){
  const pattern=new RegExp("^CREATE\\s+INDEX\\s+CONCURRENTLY\\s+IF\\s+NOT\\s+EXISTS\\s+"+
    NAME+"\\s+ON\\s+public\\."+NAME+"\\s*\\(\\s*"+NAME+
    "(?:\\s*,\\s*"+NAME+")*\\s*\\)$","i");
  return pattern.test(statement);
}
export function inspectAdditiveSql(sql){
  try{
    let statements=removeCommentsAndSplit(sql);
    if(statements.length===0) return {safe:false,reason:"empty SQL"};
    const inTransaction=statements[0].toUpperCase()==="BEGIN"&&statements.at(-1).toUpperCase()==="COMMIT";
    if(inTransaction) statements=statements.slice(1,-1);
    if(inTransaction&&statements.some(simpleIndex))
      return {safe:false,reason:"CREATE INDEX CONCURRENTLY cannot run within BEGIN/COMMIT"};
    if(statements.length===0)return {safe:false,reason:"empty transaction"};
    if(statements.some(s=>/\b(?:BEGIN|COMMIT|ROLLBACK|DO|DROP|TRUNCATE|UPDATE|DELETE|INSERT|MERGE|GRANT|REVOKE|ALTER\s+DEFAULT|SECURITY\s+DEFINER|EXECUTE|REPLACE)\b/i.test(s)))
      return {safe:false,reason:"writes/permissions/destructive or complex SQL"};
    if(!statements.every(s=>simpleNewTable(s)||simpleAddColumn(s)||simpleIndex(s)))
      return {safe:false,reason:"SQL not in narrow additive DDL allowlist"};
    return {safe:true,reason:"strict additive SQL (no data/ACL mutation)",statements:statements.length};
  }catch(e){return {safe:false,reason:e instanceof Error?e.message:"cannot parse SQL"};}
}
export function classifyChange({path,status,content}){
  path=validPath(path);status=ensureStatus(status);
  if(!["A","M"].includes(status))return {path,status,risk:"CRITICAL",reason:"deletion/type change requires review"};
  if(path.startsWith(".github/workflows/")||path.startsWith("tooling/")||path==="package.json"||
     /(^|\/)(?:pnpm-lock\.yaml|package\.json|wrangler(?:\.[^/]+)?\.(?:toml|jsonc?)|tsconfig(?:\.[^/]+)?\.json)$/.test(path))
    return {path,status,risk:"CRITICAL",reason:"release/build/credential-capable infrastructure"};
  if(path.toLowerCase().endsWith(".sql")){
    if(SQL_SENSITIVE.test(path))
      return {path,status,risk:"CRITICAL",reason:"sensitive SQL source path (auth/identity/permissions)"};
    if(typeof content==="string"&&SQL_TARGET_SENSITIVE.test(content))
      return {path,status,risk:"CRITICAL",reason:"SQL touches a sensitive identity/authorization table"};
    const result=status==="A"?inspectAdditiveSql(content):{safe:false,reason:"existing migration modified"};
    return {path,status,risk:result.safe?"STANDARD":"CRITICAL",reason:result.reason};
  }
  if(SENSITIVE.test(path))
    return {path,status,risk:"CRITICAL",reason:"authentication/permissions/secret/privacy/backup-sensitive path"};
  if(NONRELEASE.test(path)||TEST.test(path)||path.endsWith(".test.ts")||path.endsWith(".test.mjs"))
    return {path,status,risk:"NONE",reason:"documentation or tests only"};
  if(APP.test(path)){
    if(/\.(?:css|scss|svg|png|jpg|jpeg|webp|ico)$/.test(path)||
       /^apps\/[a-z][a-z0-9-]*\/src\/.+\.(?:tsx|jsx)$/.test(path)||
       /^apps\/ulc-linz\/worker\/[a-z0-9-]+-ui\.ts$/.test(path))
      return {path,status,risk:"FAST",reason:"narrow client UI or static asset allowlist"};
    return {path,status,risk:"STANDARD",reason:"other application logic requires DB compatibility checks"};
  }
  if(MODULE.test(path))return {path,status,risk:"STANDARD",reason:"module implementation requires compatibility checks"};
  return {path,status,risk:"CRITICAL",reason:"unknown or structural path; fail closed"};
}
export function classifyReleaseChanges(changes,{baseSha,headSha}={}){
  if(!Array.isArray(changes)||changes.length===0)reject("no changed files");
  if(baseSha!==undefined&&!SHA.test(baseSha))reject("invalid base SHA");
  if(headSha!==undefined&&!SHA.test(headSha))reject("invalid head SHA");
  const seen=new Set(),details=[];
  for(const change of changes){
    if(seen.has(change.path))reject("duplicate changed path");
    seen.add(change.path);
    details.push(classifyChange(change));
  }
  details.sort((a,b)=>a.path.localeCompare(b.path));
  let risk="NONE";
  for(const detail of details)if(RANK[detail.risk]>RANK[risk])risk=detail.risk;
  const gates={
    NONE:{backup:false,restore:false,kind:"no production release"},
    FAST:{backup:false,restore:false,kind:"UI-only Worker release; Stage+auth+100% rollout/rollback proof"},
    STANDARD:{backup:true,restore:false,kind:"compatible expansion; origin-pinned backup + Stage migration + existing recovery drill"},
    CRITICAL:{backup:true,restore:true,kind:"protected fresh source backup + isolated recovery + separate operator approval"},
  }[risk];
  const manifest={schemaVersion:1,policy:"appbasis-release-v2",baseSha:baseSha||null,
    headSha:headSha||null,risk,backupRequired:gates.backup,
    isolatedRestoreRequired:gates.restore,releasePath:gates.kind,
    approvalRequired:risk!=="NONE",deploymentAuthorized:false,
    changedFiles:details};
  const checksum=createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  return Object.freeze({...manifest,manifestSha256:checksum});
}
function git(args,encoding="utf8"){
  return execFileSync("git",args,{encoding,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
}
export function classifyGitDiff(baseSha,headSha){
  if(!SHA.test(baseSha)||!SHA.test(headSha)||baseSha===headSha)reject("invalid or identical Git SHAs");
  const common=git(["merge-base",baseSha,headSha]).trim();
  if(!SHA.test(common))reject("git merge-base unavailable");
  const raw=git(["diff","--name-status","--no-renames","-z",common,headSha,"--"]);
  if(!raw.endsWith("\0"))reject("incomplete git diff record");
  const tokens=raw.split("\0").slice(0,-1),changes=[];
  if(tokens.length%2!==0)reject("unexpected Git name-status record");
  for(let i=0;i<tokens.length;i+=2){
    const status=tokens[i],path=validPath(tokens[i+1]);
    let content;
    if(path.endsWith(".sql")&&status==="A"){
      content=git(["show",headSha+":"+path]);
    }
    changes.push({status,path,content});
  }
  return classifyReleaseChanges(changes,{baseSha:common,headSha});
}
function argsMap(args){
  const params={};if(args.length%2!==0)reject("expected --base/--head/--output flags");
  for(let i=0;i<args.length;i+=2){
    if(!["--base","--head","--output"].includes(args[i])||params[args[i]]!==undefined)
      reject("unknown/duplicate CLI argument");
    params[args[i]]=args[i+1];
  }
  if(!params["--base"]||!params["--head"])reject("both SHAs required");
  return params;
}
if(process.argv[1]&&process.argv[1].endsWith("appbasis-release-v2-risk.mjs")){
  try{
    const flags=argsMap(process.argv.slice(2));
    const manifest=classifyGitDiff(flags["--base"],flags["--head"]);
    if(flags["--output"])writeFileSync(flags["--output"],JSON.stringify(manifest,null,2)+"\n",{flag:"wx",mode:0o600});
    process.stdout.write(JSON.stringify(manifest,null,2)+"\n");
  }catch(e){process.stderr.write(String(e?.message||e)+"\n");process.exitCode=1;}
}
