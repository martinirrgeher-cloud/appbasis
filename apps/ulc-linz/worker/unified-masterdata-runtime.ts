import {PostgresAthleteMasterdataRepository} from "@appbasis/athletes";
import type {PermissionPostgresClient} from "@appbasis/permissions";
import type {GeneratedPostgresApplicationRuntime} from "./postgres";
import {UlcLinzAuthorizationDeniedError,type UlcLinzCurrentIdentity} from "./authorization";
import type {AthleteScopeAssignment} from "./athlete-module-scope";
import {filterGroupMasterdata,PostgresUlcGroupMasterdata,type UlcGroupMasterdataScope} from "./group-masterdata-postgres";
import {createUlcAthleteGroupAssignment,endUlcAthleteGroupAssignment} from "./athlete-group-assignment-postgres";
import {recordAp15PersonCreation} from "./ap15-review-postgres";
import type {AssertScopedTarget} from "./athlete-subject-runtime";

const deny=():never=>{throw new UlcLinzAuthorizationDeniedError();};

/** Use the established Stammdaten handlers and AP14 group operations, but
 * only against the caller's already locked V28 principal and exact scope.
 * No methods inherited from the pooled application runtime. */
export async function createUnifiedMasterdataRuntime(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,
  assertTarget:AssertScopedTarget,canEdit:boolean,ap15:boolean,current:UlcLinzCurrentIdentity){
  if(assignment.moduleKey!=="athletes"||current.identity.identityId!==assignment.identityId||
    (assignment.scope.kind!=="organization"&&assignment.scope.kind!=="groups"))return deny();
  const org=assignment.organizationId,actor=assignment.identityId,whole=assignment.scope.kind==="organization";
  const groupIds=assignment.scope.kind==="groups"?assignment.scope.groupIds:[];
  const repo=new PostgresAthleteMasterdataRepository(tx);
  const scope=(o:string)=>{if(o!==org)deny();};
  const edit=(o:string)=>{scope(o);if(!whole||!canEdit)deny();};
  let groupScope:UlcGroupMasterdataScope|undefined;
  if(!whole){
    for(const groupId of groupIds)await assertTarget({kind:"group",groupId});
    const rows=await tx.unsafe("SELECT to_char((now() AT TIME ZONE 'Europe/Vienna')::date,'YYYY-MM-DD') AS today");
    const today=rows[0]?.today;
    if(rows.length!==1||typeof today!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(today))return deny();
    // trainerId is an internal AP14 DTO field; it is not used as authority
    // in the bound V28 resolver, which admits both roles by principal ID.
    groupScope={organizationId:org,trainerId:actor,groupIds,today};
  }
  const bound={unsafe:tx.unsafe.bind(tx),begin:async <T>(fn:(q:PermissionPostgresClient)=>Promise<T>)=>fn(tx)};
  const groupMasterdata=groupScope&&canEdit?new PostgresUlcGroupMasterdata(bound,ap15,async(q,candidate)=>{
    if(q!==tx||candidate.identity.identityId!==actor||candidate.access!=="full"||!groupScope)return deny();
    return groupScope;
  }):undefined;
  const personEvent=async(kind:"athlete"|"trainer",id:string)=>{
    if(ap15)await recordAp15PersonCreation(tx,{organizationId:org,identityId:actor},kind,id);
  };
  const createAthlete=async(o:string,input:Parameters<typeof repo.createAthlete>[1],requestedActor?:string)=>{
    edit(o);if(requestedActor!==undefined&&requestedActor!==actor)deny();
    const result=await repo.createAthlete(o,input);await personEvent("athlete",result.id);return result;
  };
  const athleteMasterdata:GeneratedPostgresApplicationRuntime["athleteMasterdata"]={
    async readOrganizationSnapshot(o){scope(o);const result=await repo.readOrganizationSnapshot(o);return groupScope?filterGroupMasterdata(result,groupScope):result;},
    createAthlete,
    async createAthleteComplete(o,input,requestedActor){
      edit(o);if(requestedActor!==undefined&&requestedActor!==actor)deny();
      const athlete=await repo.createAthlete(o,input.athlete);
      const groupMembership=input.groupId===null?null:await createUlcAthleteGroupAssignment(tx,o,{athleteId:athlete.id,groupId:input.groupId,startedOn:input.startedOn??""});
      const contacts=[];
      for(const field of input.contacts){const contact=await repo.createAthleteContact(o,athlete.id,field);if(!contact)return deny();contacts.push(contact);}
      await personEvent("athlete",athlete.id);return {athlete,groupMembership,contacts};
    },
    async createTrainer(o,input,requestedActor){edit(o);if(requestedActor!==undefined&&requestedActor!==actor)deny();const result=await repo.createTrainer(o,input);await personEvent("trainer",result.id);return result;},
    async createTrainingGroup(o,input){edit(o);return repo.createTrainingGroup(o,input);},
    async updateTrainingGroup(o,id,input){edit(o);return repo.updateTrainingGroup(o,id,input);},
    async updateAthlete(o,id,input){edit(o);return repo.updateAthlete(o,id,input);},
    async updateAthleteIfUnchanged(o,id,expected,input){edit(o);return repo.updateAthleteIfUnchanged(o,id,expected,input);},
    async updateTrainer(o,id,input){edit(o);return repo.updateTrainer(o,id,input);},
    async createAthleteContact(o,id,input){edit(o);return repo.createAthleteContact(o,id,input);},
    async updateAthleteContact(o,id,c,input){edit(o);return repo.updateAthleteContact(o,id,c,input);},
    async deleteAthleteContact(o,id,c){edit(o);return repo.deleteAthleteContact(o,id,c);},
    async createAthleteGroupMembership(o,input){edit(o);return createUlcAthleteGroupAssignment(tx,o,input);},
    async endAthleteGroupMembership(o,id,g){edit(o);return endUlcAthleteGroupAssignment(tx,o,id,g);},
    async createTrainerGroupMembership(o,input){edit(o);return repo.createTrainerGroupMembership(o,input);},
    async deactivateAthlete(o,id){edit(o);return repo.deactivateAthlete(o,id);},
    async deactivateTrainer(o,id){edit(o);return repo.deactivateTrainer(o,id);},
    async reactivateAthlete(o,id){edit(o);return repo.reactivateAthlete(o,id);},
    async reactivateTrainer(o,id){edit(o);return repo.reactivateTrainer(o,id);},
  };
  return {whole,groupIds,athleteMasterdata,groupMasterdata,bound};
}
