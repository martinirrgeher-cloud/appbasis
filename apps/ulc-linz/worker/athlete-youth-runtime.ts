import type {PermissionPostgresClient} from "@appbasis/permissions";
import type {AthleteScopeAssignment} from "./athlete-module-scope";
import {UlcLinzAuthorizationDeniedError} from "./authorization";
import {readScopedAthleteRoster,type AssertScopedTarget} from "./athlete-subject-runtime";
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
  // No contact, personal notes or trainer directory in delegated attendance.
  const snapshot=await readScopedAthleteRoster(tx,assignment);
  const scope=(o:string)=>{if(o!==org)deny();};
  const groups=snapshot.trainingGroups.filter(g=>assignment.moduleKey!=="irrgeher"||g.id==="ulc-linz-irg");
  const groupIds=groups.map(g=>g.id);
  const scopedSnapshot={...snapshot,trainingGroups:groups,athleteGroupMemberships:snapshot.athleteGroupMemberships.filter(m=>groupIds.includes(m.groupId))};
  const masterdata={async readOrganizationSnapshot(o:string){scope(o);return scopedSnapshot;}};
  const module=assignment.moduleKey==="irrgeher"?"kindertraining":assignment.moduleKey;
  const bound={unsafe:tx.unsafe.bind(tx),begin:async <T>(fn:(q:PermissionPostgresClient)=>Promise<T>)=>fn(tx)};
  const eligible=(groupId:string,date:string)=>scopedSnapshot.athleteGroupMemberships
    .filter(m=>m.groupId===groupId&&m.startedOn<=date&&(m.endedOn===null||m.endedOn>=date)).map(m=>m.athleteId);
  const group=(o:string,id:string)=>{scope(o);if(!groupIds.includes(id))deny();};
  const repo=new PostgresUlcTrainingSessionRepository(bound,undefined,"require-live-training-actor-transaction",undefined,calendarEnabled,
    async(writeTx,input)=>{
      if(writeTx!==tx||input.authenticatedIdentityId!==actor||input.moduleId!==module||!canEdit||assignment.scope.kind==="own")deny();
      group(input.organizationId,input.groupId);await assertTarget({kind:"group",groupId:input.groupId});
    });
  const sessions:UlcU12SessionStore={
    async readSession(o,m,g,date){
      group(o,g);if(m!==module)deny();
      const ids=eligible(g,date);
      const stored=await repo.readSession(o,m,g,date,ids);
      if(!stored)return null;
      // The participant subset is authoritative; a personal scope never reads the free-text group note.
      const justOwn=assignment.scope.kind==="own";
      return {...stored,session:justOwn?{...stored.session,note:null}:stored.session};
    },
    async saveSession(o,input,attendance,revision,titles,items,trainerIds){
      group(o,input.groupId);
      if(input.moduleId!==module||!canEdit||assignment.scope.kind==="own"||input.trustedActorIdentityId!==actor||trainerIds?.length)deny();
      await assertTarget({kind:"group",groupId:input.groupId});
      for(const row of attendance)await assertTarget({kind:"subject",subjectId:row.athleteId});
      // Whole-session replacement must not remove historical rows that are
      // now outside the current subject scope. Check identifiers, not contents.
      const prior=await tx.unsafe(`SELECT a.athlete_id FROM ulc_linz_training_attendance a
        JOIN ulc_linz_training_session s ON s.organization_id=a.organization_id AND s.id=a.session_id
        WHERE s.organization_id=$1 AND s.group_id=$2 AND s.module_id=$3 AND s.session_date=$4::date FOR SHARE OF a,s`,
        [org,input.groupId,module,input.sessionDate]);
      for(const row of prior){if(typeof row.athlete_id!=="string")deny();await assertTarget({kind:"subject",subjectId:row.athlete_id as string});}
      // Existing live group guard checks exact COMPLETE participant set. Never replace
      // trainer roll-call with an empty list: no trainer mutation in athlete scope.
      await repo.saveSession(o,input,attendance,revision,titles,items);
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
  return {masterdata,groupIds,calendar,
    kindertraining:createUlcKindertrainingService({masterdata,sessions}),
    u12:createUlcU12Service({masterdata,sessions,moduleGroups,categories}),
    u14:createUlcYouthAreaService({area:"u14",masterdata,sessions,moduleGroups,categories}),
    kids:createUlcYouthAreaService({area:"kindertraining",masterdata,sessions,moduleGroups,categories}),
    u12Statistics:statistics("u12"),u14Statistics:statistics("u14"),kidsStatistics:statistics("kindertraining"),
  };
}
