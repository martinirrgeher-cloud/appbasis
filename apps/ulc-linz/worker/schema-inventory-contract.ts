/**
 * AP26: one exact public-table identity protocol shared by runtime, backup
 * and restore. Names are ASCII identifiers; sort in C collation, join with
 * LF (no trailing LF), SHA-256 UTF-8. Never reads personal rows.
 * The result is a schema identity, NOT a proof of object shape or ACL.
 */
export const ULC_PUBLIC_TABLE_INVENTORY_SQL = String.raw`(
  SELECT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    COALESCE(pg_catalog.string_agg(tablename::text, pg_catalog.chr(10) ORDER BY tablename::text COLLATE "C"), ''),
    'UTF8')), 'hex')
  FROM pg_catalog.pg_tables WHERE schemaname='public'
)`;

export type UlcSchemaInventoryProfile = Readonly<{
  version:number;
  contractPath:string;
  contractSha256:string;
  tableCount:number;
  inventorySha256:string;
  baseContract:"ap15"|"v27";
}>;

/** Validate the entire declaration before using any profile. No observed
 * digest may self-register, and no unknown/unsealed shape can be inferred
 * from a matching number of tables. Source tooling separately reconciles
 * every declaration with immutable migration and inventory bytes. */
export function ulcSchemaInventoryProfiles(registry:unknown):readonly UlcSchemaInventoryProfile[] {
  if(registry===null||typeof registry!=="object")throw Error("Invalid ULC schema registry");
  const r=registry as {formatVersion?:unknown;releaseInventoryVersion?:unknown;profiles?:unknown};
  if(r.formatVersion!==1||!Array.isArray(r.profiles)||r.profiles.length<2)
    throw Error("Invalid ULC schema registry version");
  const seen=new Set<string>();
  const profiles:UlcSchemaInventoryProfile[]=[];
  for(const [index,value] of r.profiles.entries()){
    if(!value||typeof value!=="object")throw Error("Invalid ULC schema profile");
    const p=value as UlcSchemaInventoryProfile;
    if(p.version!==26+index||!Number.isSafeInteger(p.tableCount)||p.tableCount<1||
      typeof p.contractPath!=="string"||!/^apps\/ulc-linz\/proposals\/[a-z0-9-]+\/compatibility(?:-candidate)?\.json$/.test(p.contractPath)||
      typeof p.contractSha256!=="string"||typeof p.inventorySha256!=="string"||
      !/^[a-f0-9]{64}$/.test(p.contractSha256)||!/^[a-f0-9]{64}$/.test(p.inventorySha256)||
      seen.has(p.inventorySha256)||p.baseContract!==(index===0?"ap15":"v27")||
      (index>0&&p.tableCount<=profiles[index-1]!.tableCount))
      throw Error("Invalid or non-additive ULC schema profile");
    seen.add(p.inventorySha256);
    profiles.push(Object.freeze({...p}));
  }
  if(!profiles.some(p=>p.version===r.releaseInventoryVersion))
    throw Error("ULC release inventory version not declared");
  return Object.freeze(profiles);
}

/** Existing protected modules require the reviewed base probes in addition
 * to a declared exact inventory. A later additive profile may reuse the
 * V27 base only after independent migration/ACL/privacy review; the new
 * feature must keep its own readiness seal. No release authorization here. */
export function matchUlcRuntimeInventoryProfile(
  profiles:readonly UlcSchemaInventoryProfile[], count:unknown, digest:unknown,
  v27Ready:unknown,
):UlcSchemaInventoryProfile|null{
  if(typeof count!=="number"||!Number.isSafeInteger(count)||typeof digest!=="string"||
    !/^[a-f0-9]{64}$/.test(digest))return null;
  const p=profiles.find(x=>x.tableCount===count&&x.inventorySha256===digest);
  return p&&(p.baseContract==="ap15"?v27Ready===null:v27Ready===true)?p:null;
}

/** Exact V28 compatibility-only inventory. The release registry remains
 * at V27, and neither this identity nor its probe activates V28 features. */
export const ULC_V28_LEGACY_COMPATIBILITY_INVENTORY = Object.freeze({
  tableCount:82,
  inventorySha256:"53ef35feab23f5419a9d44c22e4bee3932f1cfe46c4035280dbd350b2882527f",
});
export function isUlcV28LegacyInventoryAccepted(count:unknown,digest:unknown,v27Ready:unknown,v28CompatibilityReady:unknown):boolean {
  return v27Ready===true&&v28CompatibilityReady===true&&
    count===ULC_V28_LEGACY_COMPATIBILITY_INVENTORY.tableCount&&
    digest===ULC_V28_LEGACY_COMPATIBILITY_INVENTORY.inventorySha256;
}
