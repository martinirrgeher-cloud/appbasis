/** N4.4b offline public artifact contract. No provider transport or release authority. */
import {createHash,randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const MAX=32*1024*1024, MAX_PARTS=128;
// Bound multipart framing separately from the retained subject/payload ceiling.
const MAX_MULTIPART=MAX+MAX_PARTS*(1024+84)+84;
const KIND='ulc-worker-public-upload-artifact-v1';
const stop=(ok,why)=>{if(!ok)throw Error('ULC public upload artifact STOP: '+why);};
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const moduleName=v=>typeof v==='string'&&v.length<=240&&!/\s/.test(v)&&/^[A-Za-z0-9_@.-]+(?:\/[A-Za-z0-9_@.-]+)*$/.test(v)&&v.split('/').every(x=>x!=='.'&&x!=='..')&&v!=='metadata';
const MIME=new Set(['application/javascript+module','application/javascript','text/javascript','application/wasm','application/octet-stream','text/plain','application/json','application/source-map']);
const utf8=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
function json(b){try{return JSON.parse(utf8(b));}catch{throw Error('ULC public upload artifact STOP: invalid JSON');}}
function bounded(b,max=MAX){stop(Buffer.isBuffer(b)&&b.length>0&&b.length<=max,'missing or oversized bytes');return Buffer.from(b);}
function headerText(b){stop(b.every(x=>x===13||x===10||(x>=32&&x<=126)),'non-ASCII multipart header');return b.toString('ascii');}
// Wrangler 4.121.0 reports public npm dependency inventory. This is a
// narrowly supported representation, not permission to accept other metadata.
const packageName=v=>typeof v==='string'&&v.length<=214&&!/\s/.test(v)&&/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(v);
const pinnedVersion=v=>typeof v==='string'&&v.length<=64&&!/\s/.test(v)&&/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(v);
export function assertPublicPackageDependencies(rows){
  stop(Array.isArray(rows)&&rows.length>0&&rows.length<=200,'invalid public dependency inventory');
  const seen=new Set();
  for(const row of rows){
    stop(keys(row,['name','packageJsonVersion','installedVersion'])&&
      packageName(row.name)&&pinnedVersion(row.packageJsonVersion)&&
      row.installedVersion===row.packageJsonVersion&&!seen.has(row.name),
      'invalid/duplicate or unpinned public package dependency');
    seen.add(row.name);
  }
  return true;
}
// Explicitly small supported metadata subset for the offline pilot. Unknown
// production features must be reviewed before expanding this contract.
function metadata(raw){
  const m=json(raw);stop(raw.equals(Buffer.from(JSON.stringify(m))),'noncanonical or duplicate metadata');
  const fields=new Set(['main_module','bindings','compatibility_date','compatibility_flags','keep_bindings','annotations','logpush','observability','placement','limits','tail_consumers','package_dependencies']);
  stop(m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).every(k=>fields.has(k))&&moduleName(m.main_module),'unsupported metadata');
  stop(typeof m.compatibility_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(m.compatibility_date),'missing compatibility date');
  stop(Array.isArray(m.bindings)&&m.bindings.length<=MAX_PARTS,'invalid bindings');
  const names=new Set();for(const b of m.bindings){
    stop(typeof b?.name==='string'&&/^[A-Z][A-Z0-9_]{0,127}$/.test(b.name)&&!names.has(b.name)&&!/(SECRET|TOKEN|PASSWORD|PRIVATE_KEY|DATABASE_URL)/i.test(b.name),'nonpublic or duplicate binding');names.add(b.name);
    stop((b.type==='plain_text'&&keys(b,['type','name','text'])&&typeof b.text==='string')||(b.type==='hyperdrive'&&keys(b,['type','name','id'])&&hex(b.id,32)),'unsupported/nonpublic binding');
  }
  if(Object.hasOwn(m,'package_dependencies'))assertPublicPackageDependencies(m.package_dependencies);
  // Non-binding metadata is matched byte-for-byte to the independent pin.
  return m;
}
function identity(p){stop(keys(p,['sourceSha','treeSha','targetSha256','metadataSha256'])&&hex(p.sourceSha,40)&&hex(p.treeSha,40)&&hex(p.targetSha256,64)&&hex(p.metadataSha256,64),'missing independent identity/metadata pin');return {sourceSha:p.sourceSha,treeSha:p.treeSha,targetSha256:p.targetSha256,metadataSha256:p.metadataSha256};}
function validate(parts,p){
  stop(Array.isArray(parts)&&parts.length>=2&&parts.length<=MAX_PARTS,'incomplete multipart');
  let total=0;const names=new Set();let m;
  for(const part of parts){stop(keys(part,['name','filename','type','bytes'])&&!names.has(part.name),'duplicate or invalid part');names.add(part.name);const b=bounded(part.bytes);total+=b.length;stop(total<=MAX,'artifact too large');
    if(part.name==='metadata'){stop(part.filename===null||['metadata.json','metadata','blob'].includes(part.filename),'invalid metadata filename');stop(part.type==='application/json'||part.type==='text/plain','invalid metadata MIME');stop(hash(b)===p.metadataSha256,'public metadata differs from independent pin');m=metadata(b);}
    else stop(moduleName(part.name)&&part.filename===part.name&&MIME.has(part.type),'unsupported module name/MIME');
  }
  stop(m&&names.has(m.main_module),'main module missing');
}
// Capture the exact part bytes from Wrangler's serialized multipart outfile.
// This parser rejects extra bytes, unknown headers, duplicate parts and malformed boundaries.
function parseMultipart(raw,max=MAX_MULTIPART){
  const body=bounded(raw,max),first=body.indexOf('\r\n');
  stop(first>2&&first<=80,'missing multipart boundary');const start=headerText(body.subarray(0,first));
  stop(/^--[A-Za-z0-9_-]{1,70}$/.test(start),'invalid multipart boundary');const delimiter=Buffer.from('\r\n'+start),parts=[];
  let cursor=first+2;
  while(true){
    const end=body.indexOf('\r\n\r\n',cursor);stop(end>=cursor&&end-cursor<=1024,'invalid part headers');
    const lines=headerText(body.subarray(cursor,end)).split('\r\n');
    stop(lines.length===1||lines.length===2,'unsupported multipart headers');
    const disposition=/^Content-Disposition: form-data; name="([^"\r\n]+)"(?:; filename="([^"\r\n]+)")?$/i.exec(lines[0]);
    stop(disposition,'invalid multipart disposition');
    const type=lines[1]===undefined?'text/plain':/^Content-Type: ([a-z0-9+./-]+)$/i.exec(lines[1])?.[1];stop(type,'invalid content type');
    const pos=body.indexOf(delimiter,end+4);stop(pos>=0,'unclosed multipart');
    parts.push({name:disposition[1],filename:disposition[2]??null,type:type.toLowerCase(),bytes:Buffer.from(body.subarray(end+4,pos))});stop(parts.length<=MAX_PARTS,'too many parts');
    cursor=pos+delimiter.length;
    if(body.subarray(cursor,cursor+2).equals(Buffer.from('--'))){cursor+=2;stop(cursor===body.length||(cursor+2===body.length&&body.subarray(cursor).equals(Buffer.from('\r\n'))),'trailing multipart bytes');break;}
    stop(body.subarray(cursor,cursor+2).equals(Buffer.from('\r\n')),'ambiguous multipart delimiter');cursor+=2;
  }
  return {parts,boundary:start.slice(2)};
}
export function capturePublicUpload(raw,approved){
  const p=identity(approved),{parts}=parseMultipart(raw);
  validate(parts,p);
  return encode(parts,p);
}
function encode(parts,p){
  const manifest={kind:KIND,...p,parts:parts.map(x=>({name:x.name,filename:x.filename,type:x.type,length:x.bytes.length,sha256:hash(x.bytes)}))};
  const h=Buffer.from(JSON.stringify(manifest));stop(h.length<=65536,'manifest too large');const len=Buffer.alloc(4);len.writeUInt32BE(h.length);return bounded(Buffer.concat([len,h,...parts.map(x=>x.bytes)]));
}
export function inspectPublicUpload(artifact,approved,expectedSha256){
  const raw=bounded(artifact),p=identity(approved);stop(hex(expectedSha256,64)&&hash(raw)===expectedSha256,'artifact bytes changed');
  stop(raw.length>=5,'truncated artifact');const n=raw.readUInt32BE();stop(n>0&&n<=65536&&4+n<raw.length,'invalid manifest length');
  const header=raw.subarray(4,4+n),m=json(header);
  stop(keys(m,['kind',...Object.keys(p),'parts'])&&m.kind===KIND&&Object.entries(p).every(([k,v])=>m[k]===v)&&Array.isArray(m.parts)&&m.parts.length<=MAX_PARTS,'foreign artifact identity');
  let at=4+n;const parts=m.parts.map(x=>{stop(keys(x,['name','filename','type','length','sha256'])&&Number.isSafeInteger(x.length)&&x.length>0&&at+x.length<=raw.length&&hex(x.sha256,64),'bad part length/digest');const bytes=Buffer.from(raw.subarray(at,at+x.length));at+=x.length;stop(hash(bytes)===x.sha256,'part bytes changed');return {name:x.name,filename:x.filename,type:x.type,bytes};});
  stop(at===raw.length,'trailing artifact bytes');validate(parts,p);stop(encode(parts,p).equals(raw),'noncanonical artifact');
  return {parts,workerArtifactSha256:expectedSha256,artifactBytesVerified:true,signatureVerified:false,providerUploadVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
// Offline replay consumes only the verified artifact; no compiler, file paths,
// network, secret injection or alternate module sources. A future protected
// adapter must separately verify its actual request's public part projection.
export async function replayPublicUpload({artifact,approved,expectedSha256}){
  const raw=bounded(artifact),pin=identity(approved),inspected=inspectPublicUpload(raw,pin,expectedSha256);
  // FormData string fields silently drop the explicitly declared MIME type;
  // Blob fields add a filename. Serialize the validated part projection as
  // binary instead. Only previously validated ASCII tokens become headers.
  const boundary=chooseBoundary(inspected.parts);
  const body=serializeMultipart(inspected.parts,boundary);
  stop(capturePublicUpload(body,pin).equals(raw),'serialized public upload differs from verified artifact');
  return {body,contentType:`multipart/form-data; boundary=${boundary}`,workerArtifactSha256:expectedSha256,publicPartParity:true,providerUploadVerified:false,allowsRelease:false,deploymentAuthorized:false};
}


// N4.4d offline production-shaped admission and request projection. The policy
// must come from an independently trusted caller, not from compiler metadata.
// This pure source contract authenticates neither caller nor policy; no provider
// transport, signing, environment secrets or production authorization.
const PRODUCTION_ORIGIN='https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev';
const PRODUCTION_ANNOTATION_TAG='ulc-linz-permanent-production-only';
const POLICY_KEYS=['sourceSha','treeSha','targetSha256','metadataSha256','workerArtifactSha256','applicationHyperdriveId','securityLogHyperdriveId','packageDependencies'];
const exact=(a,b,message)=>stop(isDeepStrictEqual(a,b),message);
export function productionUploadAnnotations(sourceSha){
  stop(hex(sourceSha,40),'invalid annotation source SHA');
  return {'workers/message':'Permanent Production-only reviewed '+sourceSha,'workers/tag':PRODUCTION_ANNOTATION_TAG};
}
function productionAdmission(artifact,policy,productionConfig){
  stop(keys(policy,POLICY_KEYS),'missing independent production metadata policy');
  const pin=identity({sourceSha:policy.sourceSha,treeSha:policy.treeSha,targetSha256:policy.targetSha256,metadataSha256:policy.metadataSha256});
  stop(hex(policy.applicationHyperdriveId,32)&&hex(policy.securityLogHyperdriveId,32)&&policy.applicationHyperdriveId!==policy.securityLogHyperdriveId,'invalid independent Hyperdrive identities');
  assertPublicPackageDependencies(policy.packageDependencies);
  const vars={APPBASIS_BASE_URL:PRODUCTION_ORIGIN,APPBASIS_BUILD_SHA:pin.sourceSha};
  const hyperdrive=[{binding:'HYPERDRIVE',id:policy.applicationHyperdriveId},{binding:'SECURITY_LOG_HYPERDRIVE',id:policy.securityLogHyperdriveId}];
  exact(productionConfig,{
    $schema:'./node_modules/wrangler/config-schema.json',name:'appbasis-ulc-linz-production',main:'./worker/canonical-protected.ts',
    compatibility_date:'2026-08-21',compatibility_flags:['nodejs_compat'],
    workers_dev:true,preview_urls:false,keep_vars:true,vars,hyperdrive,
  },'production config differs from independent policy');
  stop(hash(Buffer.from(JSON.stringify(productionConfig)))===pin.targetSha256,'production target digest differs');
  const inspected=inspectPublicUpload(artifact,pin,policy.workerArtifactSha256);
  const part=inspected.parts.find(p=>p.name==='metadata'),m=metadata(part.bytes);
  const expectedKeys=['main_module','bindings','compatibility_date','compatibility_flags','keep_bindings','annotations','package_dependencies'];
  if(Object.hasOwn(m,'tail_consumers'))expectedKeys.push('tail_consumers');
  stop(keys(m,expectedKeys),'unknown or missing production metadata field');
  exact(m.main_module,'canonical-protected.js','unexpected production entrypoint');
  exact(m.compatibility_date,'2026-08-21','unexpected production compatibility date');
  exact(m.compatibility_flags,['nodejs_compat'],'unexpected production compatibility flags');
  exact(m.annotations,productionUploadAnnotations(pin.sourceSha),'unexpected production annotations');
  if(Object.hasOwn(m,'tail_consumers'))exact(m.tail_consumers,[],'unexpected production tail consumers');
  const byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
  exact([...m.bindings].sort(byName),[
    {type:'plain_text',name:'APPBASIS_BASE_URL',text:vars.APPBASIS_BASE_URL},
    {type:'plain_text',name:'APPBASIS_BUILD_SHA',text:pin.sourceSha},
    {type:'hyperdrive',name:'HYPERDRIVE',id:policy.applicationHyperdriveId},
    {type:'hyperdrive',name:'SECURITY_LOG_HYPERDRIVE',id:policy.securityLogHyperdriveId},
  ],'unexpected production public binding inventory');
  stop(Array.isArray(m.keep_bindings),'missing production retention policy');
  exact([...m.keep_bindings].sort(),['json','plain_text','secret_key','secret_text'],'unexpected production retention policy');
  assertPublicPackageDependencies(m.package_dependencies);
  exact([...m.package_dependencies].sort(byName),[...policy.packageDependencies].sort(byName),'unexpected production package inventory');
  stop(inspected.parts.some(p=>p.name===m.main_module&&p.type==='application/javascript+module'),'unexpected production main MIME');
  return {pin,parts:inspected.parts};
}
export function admitProductionPublicUpload({artifact,policy,productionConfig}){
  productionAdmission(artifact,policy,productionConfig);
  return {workerArtifactSha256:policy.workerArtifactSha256,publicMetadataMatchesPolicy:true,
    policyAuthenticated:false,signatureVerified:false,providerUploadVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
function chooseBoundary(parts){
  for(let i=0;i<8;i++){
    const candidate='ulc-n44b-'+randomBytes(24).toString('hex');
    const marker=Buffer.from('\r\n--'+candidate);
    if(parts.every(p=>!p.bytes.includes(marker)))return candidate;
  }
  throw Error('ULC public upload artifact STOP: could not select collision-free multipart boundary');
}
function serializeMultipart(parts,boundary){
  const chunks=[];
  for(const p of parts){
    const disposition=`Content-Disposition: form-data; name="${p.name}"${p.filename===null?'':`; filename="${p.filename}"`}`;
    chunks.push(Buffer.from(`--${boundary}\r\n${disposition}\r\nContent-Type: ${p.type}\r\n\r\n`,'ascii'),p.bytes,Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`,'ascii'));
  return Buffer.concat(chunks);
}
function syntheticProjection(parts,syntheticSecret){
  // Deliberately only accept the reserved synthetic fixture format; never read
  // a real secret or accept arbitrary credentials in this offline slice.
  stop(typeof syntheticSecret==='string'&&syntheticSecret.length===83&&/^ulc-n44d-synthetic-[a-f0-9]{64}$/.test(syntheticSecret),'synthetic secret required');
  return secretProjection(parts,syntheticSecret);
}
function secretProjection(parts,secret){
  stop(typeof secret==='string'&&Buffer.byteLength(secret)>=32&&Buffer.byteLength(secret)<=1024&&
    Buffer.from(secret).toString('utf8')===secret&&!/[\u0000-\u001f\u007f]/.test(secret),'invalid secret projection input');
  const bytes=Buffer.from(secret);
  stop(parts.every(p=>!p.bytes.includes(bytes)),'secret already exists in public artifact');
  return parts.map(p=>{
    if(p.name!=='metadata')return p;
    const m=metadata(p.bytes);
    m.bindings.push({name:'BETTER_AUTH_SECRET',type:'secret_text',text:secret});
    return {...p,bytes:Buffer.from(JSON.stringify(m))};
  });
}
const SYNTHETIC_MULTIPART_MAX=MAX_MULTIPART+4096;
// Re-parse the exact candidate request bytes and verify projection, not a
// manifest or a caller assertion. Only the single appended secret row may
// differ; all part order, names, filenames, MIME and public payloads are fixed.
export function verifySyntheticProductionUpload({artifact,policy,productionConfig,syntheticSecret,body,contentType}){
  const admitted=productionAdmission(artifact,policy,productionConfig);
  const expected=syntheticProjection(admitted.parts,syntheticSecret);
  verifyProjection({artifact,admitted,expected,body,contentType});
  return {workerArtifactSha256:policy.workerArtifactSha256,publicPartParity:true,syntheticSecretProjectionVerified:true,
    policyAuthenticated:false,signatureVerified:false,providerUploadVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
function verifyProjection({artifact,admitted,expected,body,contentType}){
  const {parts,boundary}=parseMultipart(body,SYNTHETIC_MULTIPART_MAX);
  stop(contentType===`multipart/form-data; boundary=${boundary}`,'request content type/boundary differs');
  stop(parts.length===expected.length,'request part inventory differs');
  for(let i=0;i<parts.length;i++){
    const p=parts[i],e=expected[i];
    stop(p.name===e.name&&p.filename===e.filename&&p.type===e.type&&p.bytes.equals(e.bytes),'request public projection or synthetic secret differs');
  }
  // Exact canonical transport representation, including metadata MIME and
  // filename. No alternate headers/trailing bytes or unbound parts.
  stop(serializeMultipart(parts,boundary).equals(body),'noncanonical request serialization');
  const publicParts=parts.map(p=>{
    if(p.name!=='metadata')return p;
    const m=json(p.bytes);
    m.bindings.pop(); // exact appended row already verified byte-for-byte
    return {...p,bytes:Buffer.from(JSON.stringify(m))};
  });
  validate(publicParts,admitted.pin);
  stop(encode(publicParts,admitted.pin).equals(artifact),'request public projection does not match artifact');
}
export function buildSyntheticProductionUpload({artifact,policy,productionConfig,syntheticSecret}){
  const admitted=productionAdmission(artifact,policy,productionConfig);
  const parts=syntheticProjection(admitted.parts,syntheticSecret);
  const boundary=chooseBoundary(parts),body=serializeMultipart(parts,boundary);
  const contentType=`multipart/form-data; boundary=${boundary}`;
  const result=verifySyntheticProductionUpload({artifact,policy,productionConfig,syntheticSecret,body,contentType});
  // Secret-bearing body is transient and must never be logged/archived.
  return {body,contentType,...result};
}

/** Shared actual request construction, no HTTP transport or release authority.
 * The future protected controller must authenticate policy, read live state
 * and enforce the upload-start fence before submitting these exact bytes.
 * Caller must keep this transient body out of logs and erase it in finally.
 */
export function buildExactProductionUploadRequest({artifact,policy,productionConfig,secret}){
  const admitted=productionAdmission(artifact,policy,productionConfig);
  const expected=secretProjection(admitted.parts,secret);
  const boundary=chooseBoundary(expected),body=serializeMultipart(expected,boundary);
  const contentType=`multipart/form-data; boundary=${boundary}`;
  try{verifyProjection({artifact,admitted,expected,body,contentType});}
  catch(e){body.fill(0);throw e;}
  return {body,contentType,workerArtifactSha256:policy.workerArtifactSha256,publicPartParity:true,
    policyAuthenticated:false,signatureVerified:false,providerUploadVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
