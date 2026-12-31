/** Canonical ordering for a trusted pg_restore --list of a schema-only archive.
 * The resulting list is for SQL rendering/comparison ONLY, never execution.
 * No object is dropped and no SQL body, ownership or ACL is normalized here.
 */
export function canonicalArchiveTocList(input) {
  if(typeof input!=="string")throw new Error("Expected text TOC");
  const entries=[], descriptors=new Set(), ids=new Set();
  for(const line of input.split("\n")){
    if(line==="" || line.startsWith(";"))continue;
    const match=/^(\d+); (\d+) (\d+) (\S.*)$/.exec(line);
    if(!match || descriptors.has(match[4]) || ids.has(match[1]))throw new Error("Unsupported or ambiguous schema archive TOC");
    descriptors.add(match[4]);ids.add(match[1]);
    entries.push({line,descriptor:match[4]});
  }
  if(!entries.length)throw new Error("Empty schema archive TOC");
  entries.sort((a,b)=>a.descriptor<b.descriptor?-1:a.descriptor>b.descriptor?1:0);
  return entries.map(x=>x.line).join("\n")+"\n";
}
