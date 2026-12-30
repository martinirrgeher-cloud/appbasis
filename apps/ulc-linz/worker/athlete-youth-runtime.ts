import {PostgresAthleteMasterdataRepository} from "@appbasis/athletes";
import type {PermissionPostgresClient} from "@appbasis/permissions";
import type {AthleteScopeAssignment} from "./athlete-module-scope";
import {UlcLinzAuthorizationDeniedError} from "./authorization";
import {type AssertScopedTarget} from "./athlete-subject-runtime";
import {PostgresUlcTrainingSessionRepository} from "./training-session-postgres";
import {PostgresUlcLinzTrainingModuleGroupReader} from "./training-module-group-postgres";
import {PostgresUlcYouthCategoryRepository} from "./youth-category-postgres";
import {PostgresUlcU12StatisticsRepository} from "./u12-statistics-postgres";
import {PostgresUlcRegistrationCalendarRepository} from "./registration-calendar-postgres";
import {createUlcKindertrainingService} from "./kindertraining-service";
import {createUlcU12Service,type UlcU12SessionStore} from "./u12-service";
import {createUlcYouthAreaService} from "./youth-area-service";

function deny():never{throw new UlcLinzAuthorizationDeniedError();}
export async function createScopedAthleteYouthRuntime(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,assertTarget:AssertScopedTarget,canEdit:boolean,calendarEnabled:boolean){
  const org=assignment.organizationId,actor=assignment.identityId;
  // Fixed group attendance is a group dataset, including its historical
  // memberships. Reuse the native roster only inside the locked transaction;
  // never disclose contacts, personal notes or trainers from another group.
  if(assignment.scope.kind!=="groups"||assignment.scope.groupIds.length!==1)return deny();
  const groupIds=[...assignment.scope.groupIds];
  for(const groupId of groupIds)await assertTarget({kind:"group",groupId});
  const source=await new PostgresAthleteMasterdataRepository(tx).readOrganizationSnapshot(org);
  const groups=source.trainingGroups.filter(g=>g.organizationId===org&&g.isActive&&groupIds.includes(g.id));
  if(groups.length!==1)return deny();
  const tenantAthletes=new Set(source.athletes.filter(a=>a.organizationId===org).map(a=>a.id));
  const tenantTrainers=new Set(source.trainers.filter(t=>t.organizationId===org).map(t=>t.id));
  const athleteGroupMemberships=source.athleteGroupMemberships.filter(m=>m.organizationId===org&&groupIds.includes(m.groupId)&&tenantAthletes.has(m.athleteId));
  const trainerGroupMemberships=source.trainerGroupMemberships.filter(m=>m.organizationId===org&&groupIds.includes(m.groupId)&&tenantTrainers.has(m.trainerId));
  const athleteIds=new Set(athleteGroupMemberships.map(m=>m.athleteId));
  const trainerIds=new Set(trainerGroupMemberships.map(m=>m.trainerId));
  const snapshot={trainingGroups:groups,athletes:source.athletes.filter(a=>a.organizationId===org&&athleteIds.has(a.id)).map(a=>({...a,notes:null})),
    trainers:source.trainers.filter(t=>t.organizationId===org&&trainerIds.has(t.id)).map(t=>({...t,notes:null,phone:null,email:null})),
    athleteContacts:[],athleteGroupMemberships,trainerGroupMemberships};
  const scope=(o:string)=>{if(o!==org)deny();};
  const scopedSnapshot=snapshot;
  const masterdata={async readOrganizationSnapshot(o:string){scope(o);return scopedSnapshot;}};
  const module=assignment.moduleKey==="irrgeher"?"kindertraining":assignment.moduleKey;
  const bound={unsafe:tx.unsafe.bind(tx),begin:async <T>(fn:(q:PermissionPostgresClient)=>Promise<T>)=>fn(tx)};
  const eligible=(groupId:string,date:string)=>scopedSnapshot.athleteGroupMemberships
    .filter(m=>m.groupId===groupId&&m.startedOn<=date&&(m.endedOn===null||m.endedOn>=date)).map(m=>m.athleteId);
  const group=(o:string,id:string)=>{scope(o);if(!groupIds.includes(id))deny();};
  const repo=new PostgresUlcTrainingSessionRepository(bound,undefined,"require-live-training-actor-transaction",undefined,calendarEnabled,
    async(writeTx,input)=>{
      if(writeTx!==tx||input.authenticatedIdentityId!==actor||input.moduleId!==module||!canEdit)deny();
      group(input.organizationId,input.groupId);await assertTarget({kind:"group",groupId:input.groupId});
    });
  const sessions:UlcU12SessionStore={
    async readSession(o,m,g,date){
      group(o,g);if(m!==module)deny();
      const ids=eligible(g,date);
      const stored=await repo.readSession(o,m,g,date,ids);
      if(!stored)return null;
      return stored;
    },
    async readTrainerPresence(o,m,g,id){
      group(o,g);if(m!==module)deny();
      const allowed=new Set(scopedSnapshot.trainerGroupMemberships.filter(x=>x.groupId===g).map(x=>x.trainerId));
      return (await repo.readTrainerPresence(o,m,g,id)).filter(t=>allowed.has(t));
    },
    async saveSession(o,input,attendance,revision,titles,items,selected,eligibleTrainers){
      group(o,input.groupId);
      if(input.moduleId!==module||!canEdit||input.trustedActorIdentityId!==actor)deny();
      await assertTarget({kind:"group",groupId:input.groupId});
      // Exact date-specific participant and trainer sets are revalidated by
      // the original live repository guard, including the calendar fence.
      await repo.saveSession(o,input,attendance,revision,titles,items,selected,eligibleTrainers);
      const saved=await sessions.readSession(o,module,input.groupId,input.sessionDate);
      if(!saved)return deny();
      return saved;
    },
  };
  const moduleGroups=new PostgresUlcLinzTrainingModuleGroupReader(tx);
  const categories=new PostgresUlcYouthCategoryRepository(bound);
  const statistics=(area:"u12"|"u14"|"kindertraining")=>({
    async read(o:string,g:string,from:string,to:string,roster:Parameters<PostgresUlcU12StatisticsRepository["read"]>[4]){
      group(o,g);
      if(area!==module)deny();
      return new PostgresUlcU12StatisticsRepository(tx,area).readScoped(o,g,from,to,roster.filter(a=>snapshot.athletes.some(s=>s.id===a.athleteId)));
    },
  });
  const calendar=calendarEnabled?new PostgresUlcRegistrationCalendarRepository(tx):null;
  return {masterdata,groupIds,calendar,categories,
    kindertraining:createUlcKindertrainingService({masterdata,sessions,...(calendar?{registrationCalendar:calendar}:{})}),
    u12:createUlcU12Service({masterdata,sessions,moduleGroups,categories}),
    u14:createUlcYouthAreaService({area:"u14",masterdata,sessions,moduleGroups,categories}),
    kids:createUlcYouthAreaService({area:"kindertraining",masterdata,sessions,moduleGroups,categories}),
    u12Statistics:statistics("u12"),u14Statistics:statistics("u14"),kidsStatistics:statistics("kindertraining"),
  };
}
