import { PostgresScopedAthleteReader } from "@appbasis/athletes";
import { PostgresExerciseCatalogRepository } from "@appbasis/exercise-catalog";
import { PostgresTrainingPlanRepository, TrainingPlanService, type TrainingPlanRepository } from "@appbasis/training-plans";
import { PostgresTrainingDocumentationRepository, TrainingDocumentationService, type TrainingDocumentationRepository, type TrainingDocumentationSnapshot, type TrainingDocumentationRevision } from "@appbasis/training-documentation";
import { PostgresTrainingBlockRepository } from "@appbasis/training-blocks";
import type { PermissionPostgresClient } from "@appbasis/permissions";
import { athleteSubjectScopeSql } from "./athlete-subject-scope-sql";
import type { AthleteScopeAssignment, AthleteDataTarget } from "./athlete-module-scope";
import { IRRGEHER_TRAINING_GROUP,isTrainingModule } from "./unified-module-rights";
import { UlcLinzAuthorizationDeniedError } from "./authorization";
import { createAthleteSharedModuleRuntime } from "./athlete-shared-module-runtime";
import { createUlcTrainingPlanService, type UlcTrainingPlanOverviewReader } from "./training-plans-service";
import { createUlcTrainingPlanVerifiedUsageBooking } from "./training-plan-verified-usage-booking";
import { PostgresUlcTrainingSessionRepository } from "./training-session-postgres";
import type { UlcExerciseCatalogRuntimeMode } from "./exercise-catalog-runtime";

export type AssertScopedTarget=(target:AthleteDataTarget)=>Promise<void>;
function deny():never{throw new UlcLinzAuthorizationDeniedError();}
function checkedId(value:unknown):string{
  if(typeof value!=="string"||!value||value.length>200||value.trim()!==value||/[\x00-\x1f\x7f]/.test(value))return deny();
  return value;
}

/** All IDs are derived from the central predicate in the authorized outer
 * repeatable-read transaction. Subset queries are bound to these exact IDs,
 * never an organization-wide pooled snapshot or client-provided selector. */
export async function readScopedAthleteRoster(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,includePersonalFields=false){
  const org=assignment.organizationId;
  const filter=athleteSubjectScopeSql(assignment,assignment.moduleKey,org,2);
  const rows=await tx.unsafe(`SELECT a.id FROM public.appbasis_athlete a WHERE a.organization_id=$1 AND ${filter.predicate} ORDER BY a.id`,
    [org,...filter.parameters]);
  const ids=rows.map(row=>checkedId(row.id));
  if(new Set(ids).size!==ids.length)return deny();
  const groupRows=await tx.unsafe(`SELECT g.id FROM public.appbasis_training_group g
    WHERE g.organization_id=$1 AND g.is_active AND
    ($2='organization' OR ($2='groups' AND g.id IN (SELECT jsonb_array_elements_text($3::jsonb))) OR
      ($2='own' AND EXISTS (SELECT 1 FROM public.appbasis_athlete_group_membership m
       WHERE m.organization_id=g.organization_id AND m.group_id=g.id
       AND m.athlete_id IN (SELECT jsonb_array_elements_text($4::jsonb))
       AND m.started_on<=(now() AT TIME ZONE 'Europe/Vienna')::date
       AND (m.ended_on IS NULL OR m.ended_on>=(now() AT TIME ZONE 'Europe/Vienna')::date))))
    ORDER BY g.id`,[org,assignment.scope.kind,JSON.stringify(assignment.scope.kind==="groups"?assignment.scope.groupIds:[]),JSON.stringify(ids)]);
  const groupIds=groupRows.map(row=>checkedId(row.id)).filter(id=>!isTrainingModule(assignment.moduleKey)||id===IRRGEHER_TRAINING_GROUP);
  const snapshot=await new PostgresScopedAthleteReader(tx).readAthleteSubset(org,ids,groupIds,includePersonalFields);
  if(snapshot.athletes.some(a=>!ids.includes(a.id))||snapshot.trainingGroups.some(g=>!groupIds.includes(g.id)))return deny();
  return snapshot;
}

export async function createScopedAthletePlanRuntime(
  tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,assertTarget:AssertScopedTarget,canEdit:boolean,
  mode:UlcExerciseCatalogRuntimeMode,verifiedUsage:boolean,overview:UlcTrainingPlanOverviewReader,
){
  const org=assignment.organizationId,actor=assignment.identityId;
  const bound={unsafe:tx.unsafe.bind(tx),begin:async <T>(callback:(client:PermissionPostgresClient)=>Promise<T>)=>callback(tx)};
  const scope=(organizationId:string)=>{if(organizationId!==org)deny();};
  const subject=async(organizationId:string,id:string)=>{scope(organizationId);await assertTarget({kind:"subject",subjectId:checkedId(id)});};
  const write=()=>{if(!canEdit)deny();};
  const masterdataSnapshot=await readScopedAthleteRoster(tx,assignment);
  const masterdata={async readOrganizationSnapshot(organizationId:string){scope(organizationId);return masterdataSnapshot;}};
  const roots=async(table:"appbasis_training_plan"|"appbasis_training_documentation",organizationId:string,id:string)=>{
    scope(organizationId);
    const rows=await tx.unsafe(`SELECT subject_id FROM public.${table} WHERE organization_id=$1 AND id=$2 FOR SHARE`,[org,checkedId(id)]);
    if(!rows.length)return null;
    if(rows.length!==1)return deny();
    const idOfSubject=checkedId(rows[0]?.subject_id);await subject(org,idOfSubject);return idOfSubject;
  };
  const shared=await createAthleteSharedModuleRuntime(tx,org,mode);
  const planRepo=new PostgresTrainingPlanRepository(bound,tx);
  // Expose an explicit repository contract; every direct ID, history reference,
  // copy source and destination passes the same central subject assertion.
  const scopedPlanRepo:TrainingPlanRepository={
    async listCurrentBySubjectsDateRange(o,ids,from,to){scope(o);for(const id of ids)await subject(o,id);return planRepo.listCurrentBySubjectsDateRange(o,ids,from,to);},
    async listCurrentBySubjectDateRange(o,id,from,to){await subject(o,id);return planRepo.listCurrentBySubjectDateRange(o,id,from,to);},
    async findCurrent(o,id){return (await roots("appbasis_training_plan",o,id))===null?undefined:planRepo.findCurrent(o,id);},
    async findCurrentBySubjectDate(o,id,date){await subject(o,id);return planRepo.findCurrentBySubjectDate(o,id,date);},
    async create(plan){write();await subject(plan.organizationId,plan.subjectId);return planRepo.create(plan);},
    async appendRevision(o,id,revision,draft){write();if(await roots("appbasis_training_plan",o,id)===null)return deny();return planRepo.appendRevision(o,id,revision,draft);},
    async listRevisions(o,id){return (await roots("appbasis_training_plan",o,id))===null?[]:planRepo.listRevisions(o,id);},
    async findRevision(o,id,revision){return (await roots("appbasis_training_plan",o,id))===null?undefined:planRepo.findRevision(o,id,revision);},
  };
  const sessions=new PostgresUlcTrainingSessionRepository(tx);
  const blocks=new PostgresTrainingBlockRepository(bound,tx);
  const trainingPlans=createUlcTrainingPlanService({
    plans:new TrainingPlanService({repository:scopedPlanRepo}),masterdata,
    exerciseCatalog:new PostgresExerciseCatalogRepository(bound,{catalogImportTransaction:tx}),
    attendance:{async listAttendanceForAthleteDateRange(o,id,from,to){await subject(o,id);return sessions.listAttendanceForAthleteDateRange(o,id,from,to);}},
    blocks:shared.trainingBlocks,
    overview:{async listSummaries(o,ids,from,to){scope(o);for(const id of ids)await subject(o,id);return overview.listSummaries(o,ids,from,to);},async listAttendanceSummaries(o,g,ids,from,to){scope(o);if(!masterdataSnapshot.trainingGroups.some(x=>x.id===g))deny();for(const id of ids)await subject(o,id);return overview.listAttendanceSummaries(o,g,ids,from,to);},
      async listIntentions(o,groups,from,to,id){
        scope(o);if(groups.length!==1||groups[0]!==IRRGEHER_TRAINING_GROUP)deny();
        if(id)await subject(o,id);
        const rows=await overview.listIntentions?.(o,groups,from,to,id)??[];
        const ids=new Set(masterdataSnapshot.athletes.map(a=>a.id));
        return rows.filter(r=>ids.has(r.subjectId)&&(!id||r.subjectId===id));
      }},
    focusCategories:async o=>{scope(o);return (await shared.exerciseCatalogOptions.list(o)).filter(x=>x.kind==="category"&&x.isActive).map(x=>x.label);},
    ...(verifiedUsage?{verifiedUsageBooking:createUlcTrainingPlanVerifiedUsageBooking({plans:planRepo,usage:blocks})}:{}),
  });
  const docRepo=new PostgresTrainingDocumentationRepository(bound,{outerSnapshot:tx,writeGuard:async(writeTx,input)=>{
    if(writeTx!==tx||input.authenticatedIdentityId!==actor)deny();
    write();await subject(input.organizationId,input.subjectId);
  }});
  const assertRevision=async(o:string,revision:TrainingDocumentationRevision)=>{
    for(const entry of revision.attendance)await subject(o,entry.participantId);
  };
  const verifyDoc=async(o:string,doc:TrainingDocumentationSnapshot|undefined)=>{
    if(doc){await subject(o,doc.subjectId);await assertRevision(o,doc.revision);}
    return doc;
  };
  const scopedDocRepo:TrainingDocumentationRepository={
    async listCurrentBySubjectDateRange(o,id,from,to){await subject(o,id);const docs=await docRepo.listCurrentBySubjectDateRange(o,id,from,to);for(const doc of docs)await verifyDoc(o,doc);return docs;},
    async findCurrent(o,id){return (await roots("appbasis_training_documentation",o,id))===null?undefined:verifyDoc(o,await docRepo.findCurrent(o,id));},
    async findCurrentBySubjectDate(o,id,date){await subject(o,id);return verifyDoc(o,await docRepo.findCurrentBySubjectDate(o,id,date));},
    async create(doc,identity){write();await subject(doc.organizationId,doc.subjectId);await assertRevision(doc.organizationId,doc.revision);return docRepo.create(doc,identity);},
    async appendRevision(o,id,revision,draft,identity){write();if(await roots("appbasis_training_documentation",o,id)===null)return deny();await assertRevision(o,draft);return docRepo.appendRevision(o,id,revision,draft,identity);},
    async listRevisions(o,id){if((await roots("appbasis_training_documentation",o,id))===null)return [];const revisions=await docRepo.listRevisions(o,id);for(const revision of revisions)await assertRevision(o,revision);return revisions;},
  };
  const trainingDocumentation=new TrainingDocumentationService({repository:scopedDocRepo});
  const trainingDocumentationGroupScope={
    async listVisible(o:string,id:string){scope(o);if(id!==actor)return deny();return {
      groups:masterdataSnapshot.trainingGroups.map(g=>({id:g.id,name:g.name,shortName:g.shortName})),
      memberships:masterdataSnapshot.athleteGroupMemberships.map(m=>({subjectId:m.athleteId,groupId:m.groupId})),
      groupRequired:false,
    };},
    async canAccessSubject(o:string,id:string,subjectId:string,_date:string){if(id!==actor)return false;await subject(o,subjectId);return true;},
  };
  return {trainingPlans,trainingDocumentation,trainingDocumentationGroupScope,exerciseCatalog:shared.exerciseCatalog};
}
