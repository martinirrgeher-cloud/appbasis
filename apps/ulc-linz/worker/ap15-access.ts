/** AP15: authorization recheck inside the canonical write/read transaction.
 * Follows P03/AP14's principal-parent, role and membership lock order.
 * Only a session-derived identity may reach this function, never body actor/role.
 */
import type { Ap15Actor, Ap15Sql, Ap15Transaction } from "./ap15-review-postgres";

export type Ap15ProposalSurface = "masterdata" | "exercise-catalog";
export type Ap15AccessMode = "propose" | "review" | "existing-edit";
export class Ap15AccessDenied extends Error {
  readonly code = "AP15_ACCESS_DENIED";
  constructor(){super("AP15_ACCESS_DENIED");}
}
function deny():never {throw new Ap15AccessDenied();}
function identifier(x:unknown):string {
  if(typeof x!=="string"||!x||x.length>200||x.trim()!==x||/[\u0000-\u001f\u007f]/.test(x))return deny();
  return x;
}
function exact(rows:readonly Record<string,unknown>[],key:string,value:string):void {
  if(rows.length!==1||rows[0]?.[key]!==value)deny();
}
export async function assertAp15Access(
  tx:Ap15Transaction,identityId:string,mode:Ap15AccessMode,surface:Ap15ProposalSurface,expectedOrganizationId?:string,
):Promise<Ap15Actor>{
  const identity=identifier(identityId);
  if((mode!=="propose"&&mode!=="review"&&mode!=="existing-edit")||(surface!=="masterdata"&&surface!=="exercise-catalog")||
     (mode==="review"&&surface!=="masterdata"))return deny();
  exact(await tx.unsafe("SELECT principal_id FROM appbasis_permission_principal WHERE principal_id=$1 FOR SHARE",[identity]),"principal_id",identity);
  // One live organization membership; no tenant selector supplied by the caller.
  const members=await tx.unsafe("SELECT organization_id,source_role,subject_id FROM ulc_linz_membership WHERE identity_id=$1 AND active=true AND ended_at IS NULL FOR SHARE",[identity]);
  if(members.length!==1||!members[0])return deny();
  const member=members[0],org=identifier(member.organization_id);
  if(expectedOrganizationId!==undefined&&org!==identifier(expectedOrganizationId))return deny();
  if(mode==="review"?member.source_role!=="admin":mode==="propose"?member.source_role!=="trainer":!["admin","trainer","functionary"].includes(String(member.source_role)))return deny();
  const role="ulc-linz:"+String(member.source_role);
  exact(await tx.unsafe("SELECT role_id FROM appbasis_permission_principal_role WHERE principal_id=$1 ORDER BY role_id FOR SHARE",[identity]),"role_id",role);
  exact(await tx.unsafe("SELECT role_id FROM appbasis_permission_role WHERE role_id=$1 AND state='active' FOR SHARE",[role]),"role_id",role);
  const capability="ulc-linz:module:"+(surface==="masterdata"?"athletes":"exercise_catalog")+":"+(mode==="propose"?"view":"edit");
  exact(await tx.unsafe("SELECT capability_id FROM appbasis_permission_capability WHERE capability_id=$1 FOR SHARE",[capability]),"capability_id",capability);
  if((await tx.unsafe("SELECT capability_id FROM appbasis_permission_principal_revoke WHERE principal_id=$1 AND capability_id=$2 FOR SHARE",[identity,capability])).length!==0)return deny();
  const grants=await tx.unsafe("SELECT capability_id FROM appbasis_permission_principal_grant WHERE principal_id=$1 AND capability_id=$2 FOR SHARE",[identity,capability]);
  const inherited=await tx.unsafe("SELECT capability_id FROM appbasis_permission_role_capability WHERE role_id=$1 AND capability_id=$2 FOR SHARE",[role,capability]);
  if(grants.length>1||inherited.length>1||!(grants[0]?.capability_id===capability||inherited[0]?.capability_id===capability))return deny();
  if(mode==="propose"){
    const trainer=identifier(member.subject_id);
    exact(await tx.unsafe("SELECT id FROM appbasis_trainer WHERE organization_id=$1 AND id=$2 AND is_active=true FOR SHARE",[org,trainer]),"id",trainer);
  }
  return {organizationId:org,identityId:identity};
}
export function ap15Actor(sql:Ap15Sql,identityId:string,mode:Ap15AccessMode,surface:Ap15ProposalSurface):PromiseLike<Ap15Actor>{
  return sql.begin(tx=>assertAp15Access(tx,identityId,mode,surface));
}
