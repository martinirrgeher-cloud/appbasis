import { PostgresAthleteSubjectModuleHttp, type SubjectModule } from "./athlete-subject-module-http";
import { PostgresAthleteSharedModuleHttp, type SharedDelegatedModule } from "./athlete-shared-module-http";
import { PostgresAthleteModuleDelegation } from "./athlete-module-delegation-postgres";
import { PostgresUlcUserRoleChange, assertAthleteRoleReservationAvailable } from "./user-role-change";
import { PostgresAthleteVideoLabAccess } from "./athlete-videolab-access";
import { AthleteVideoLabHttp } from "./athlete-videolab-http";
import { PostgresUlcScopedRegistrationCalendar } from "./scoped-registration-calendar";
import {
  PostgresAthleteMasterdataRepository,
  lockTrainingGroupsForRead,
} from "@appbasis/athletes";
import { PostgresExerciseCatalogRepository } from "@appbasis/exercise-catalog";
import { createUlcAthleteGroupAssignment, endUlcAthleteGroupAssignment } from "./athlete-group-assignment-postgres";
import { PostgresUlcGroupMasterdata } from "./group-masterdata-postgres";
import { ap15PersonEventsReady, recordAp15PersonCreation, type Ap15Sql } from "./ap15-review-postgres";
import { assertAp15Access } from "./ap15-access";
import { createUlcLinzYouthModuleAccessService } from "./youth-module-access";
import { createPostgresDatabase } from "@appbasis/database/postgres-runtime";
import {
  createPostgresIdentityApplicationRuntime,
  type IdentityPostgresRuntimeSqlClient,
} from "@appbasis/identity/postgres-runtime";
import type { IdentityHttpService } from "@appbasis/identity/http";
import {
  PostgresPermissionStore,
  PostgresPrincipalAccessAdministration,
  type PermissionStore,
} from "@appbasis/permissions";
import {
  PostgresTrainingBlockRepository,
  TrainingBlockService,
} from "@appbasis/training-blocks";
import {
  PostgresTrainingPlanRepository,
  TrainingPlanService,
} from "@appbasis/training-plans";
import {
  PostgresTrainingDocumentationRepository,
  TrainingDocumentationService,
} from "@appbasis/training-documentation";
import {
  assertUlcTrainingDocumentationProductionReadiness,
  assertUlcTrainingDocumentationT54StageReadiness,
  assertUlcTrainingDocumentationT54ProductionReadiness,
} from "./training-documentation-production-readiness";
import { assertUlcLiveTrainingDocumentationActor } from "./training-documentation-write-actor";
import {
  createUlcDocumentationGroupScope,
  type UlcDocumentationGroupScope,
} from "./training-documentation-group-scope";

import {
  createUlcLinzAthletesAccessService,
  type UlcLinzAthletesAccessService,
} from "./athletes-access";
import {
  createUlcLinzCountdownAccessService,
  type UlcLinzCountdownAccessService,
} from "./countdown-access";
import {
  createUlcLinzExerciseCatalogAccessService,
  type UlcLinzExerciseCatalogAccessService,
} from "./exercise-catalog-access";
import type { UlcExerciseCatalogObjectStore } from "./exercise-catalog-private-media";
import {
  createUlcExerciseCatalogRuntimeRepository,
  type UlcExerciseCatalogRuntimeMode,
} from "./exercise-catalog-runtime";
import {
  assertUlcProtectedCatalogPreviewReadiness,
  assertUlcProtectedCatalogProductionReadiness,
  assertUlcProtectedCatalogT54PreviewReadiness,
  assertUlcProtectedCatalogT54ProductionReadiness,
} from "./exercise-catalog-protected-runtime-readiness";
import { createUlcExerciseCatalogService } from "./exercise-catalog-service";
import { PostgresUlcExerciseOptionRepository } from "./exercise-catalog-options";
import {
  createUlcLinzKindertrainingAccessService,
  type UlcLinzKindertrainingAccessService,
} from "./kindertraining-access";
import { createUlcKindertrainingService } from "./kindertraining-service";
import {
  createUlcLinzSelfRegistrationAccessService,
  type UlcLinzSelfRegistrationAccessService,
} from "./self-registration-access";
import { createUlcSelfRegistrationService } from "./self-registration-service";
import { PostgresUlcRegistrationCalendarRepository } from "./registration-calendar-postgres";
import { verifyUlcG04PreviewCalendarReadiness, verifyUlcG04ProductionCalendarReadiness } from "./registration-calendar-activation";
import {
  createUlcLinzU12AccessService,
  type UlcLinzU12AccessService,
} from "./u12-access";
import { createUlcU12Service } from "./u12-service";
import { createUlcYouthAreaService } from "./youth-area-service";
import {
  createUlcLinzU14AccessService,
  type UlcLinzU14AccessService,
} from "./u14-access";
import { PostgresUlcU12StatisticsRepository } from "./u12-statistics-postgres";
import { PostgresUlcYouthCategoryRepository } from "./youth-category-postgres";
import {
  createUlcLinzTrainingBlocksAccessService,
  type UlcLinzTrainingBlocksAccessService,
} from "./training-blocks-access";
import {
  createUlcTrainingBlockService,
  type UlcTrainingBlockService,
} from "./training-blocks-service";
import {
  createUlcLinzTrainingPlansAccessService,
  type UlcLinzTrainingPlansAccessService,
} from "./training-plans-access";
import {
  createUlcLinzTrainingDocumentationAccessService,
  type UlcLinzTrainingDocumentationAccessService,
} from "./training-documentation-access";
import {
  createUlcTrainingPlanService,
  type UlcTrainingPlanOverviewReader,
  type UlcTrainingPlanService,
} from "./training-plans-service";
import { createUlcTrainingPlanVerifiedUsageBooking } from "./training-plan-verified-usage-booking";
import {
  assertUlcVerifiedBlockUsagePreviewReadiness,
  assertUlcVerifiedBlockUsageProductionReadiness,
  assertUlcVerifiedBlockUsageT54PreviewReadiness,
  assertUlcVerifiedBlockUsageT54ProductionReadiness,
} from "./training-block-verified-runtime-readiness";
import { PostgresUlcLinzScopePersistence } from "./scope-persistence";
import { withActiveTrainerMembership } from "./active-trainer-module-access";
import { PostgresUlcVideoLabRepository } from "./videolab-postgres";
import { PostgresUlcTrainingSessionRepository } from "./training-session-postgres";
import { PostgresUlcLinzTrainingModuleGroupReader } from "./training-module-group-postgres";
import {
  createUlcLinzTrainerIdentityAdminAccessService,
  type UlcLinzTrainerIdentityAdminAccessService,
} from "./trainer-identity-admin-access";
import { PostgresUlcLinzTrainerIdentityLinks } from "./trainer-identity-postgres";
import { createUlcLinzTrainerUserProvisioningService } from "./trainer-user-provisioning";
import { createUlcLinzAthleteUserProvisioningService } from "./athlete-user-provisioning";
import { createUlcFunctionaryUserProvisioningService } from "./functionary-user-provisioning";
import { PostgresUlcLinzUserAdminOverview } from "./user-admin-overview";
import { UlcLinzUserAccountService } from "./user-admin-accounts";
import { UlcLinzTrainerUserAccessService } from "./user-admin-access";
import { PostgresUlcRoleProfileCatalog } from "./role-profile-catalog";
import {
  createPostgresUlcLinzSecurityEventLogger,
  type BufferedUlcLinzSecurityEventLogger,
} from "./security-events-postgres";

export interface GeneratedPostgresApplicationRuntime {
  identity: IdentityHttpService;
  permissions: PermissionStore;
  countdownAccess: UlcLinzCountdownAccessService;
  athletesAccess: UlcLinzAthletesAccessService;
  groupMasterdata?: PostgresUlcGroupMasterdata;
  /** AP15 routes additionally require the separately approved review schema. */
  ap15Sql?: Ap15Sql;
  videoLabStatisticsAccess?: UlcLinzAthletesAccessService;
  /** Optional for existing test runtimes; provisioned in the PostgreSQL app. */
  videoLab?: PostgresUlcVideoLabRepository;
  userRoleChange?: PostgresUlcUserRoleChange;
  athleteVideoLabAccess?: PostgresAthleteVideoLabAccess;
  athleteModuleDelegation?: PostgresAthleteModuleDelegation;
  athleteSharedModuleHttp?: PostgresAthleteSharedModuleHttp;
  athleteSubjectModuleHttp?: PostgresAthleteSubjectModuleHttp;
  athleteVerifiedPlanUsage?:boolean;
  athleteVideoLabHttp?: AthleteVideoLabHttp;
  exerciseCatalogAccess: UlcLinzExerciseCatalogAccessService;
  trainingBlocksAccess: UlcLinzTrainingBlocksAccessService;
  trainingPlansAccess: UlcLinzTrainingPlansAccessService;
  trainingDocumentationAccess: UlcLinzTrainingDocumentationAccessService;
  trainingDocumentationGroupScope: UlcDocumentationGroupScope;
  kindertrainingAccess: UlcLinzKindertrainingAccessService;
  selfRegistrationAccess: UlcLinzSelfRegistrationAccessService;
  u12Access: UlcLinzU12AccessService;
  /** Optional for legacy test runtimes, required by new U14 endpoints. */
  u14Access?: UlcLinzU14AccessService;
  trainerIdentityAccess: UlcLinzTrainerIdentityAdminAccessService;
  userAdminOverview: Pick<PostgresUlcLinzUserAdminOverview, "listUsers">;
  userAdminAccounts: Pick<UlcLinzUserAccountService, "resetTemporaryPassword" | "changeStatus">;
  userAdminAccess: Pick<UlcLinzTrainerUserAccessService, "read" | "update">;
  /** Optional for existing test runtimes; always wired in PostgreSQL. */
  roleProfiles?: Pick<PostgresUlcRoleProfileCatalog, "read" | "save">;
  trainerIdentityLinks: Pick<
    PostgresUlcLinzTrainerIdentityLinks,
    "listBindings" | "bindTrainer"
  >;
  trainerUserProvisioning: ReturnType<
    typeof createUlcLinzTrainerUserProvisioningService
  >;
  athleteUserProvisioning: ReturnType<
    typeof createUlcLinzAthleteUserProvisioningService
  >;
  functionaryUserProvisioning: ReturnType<
    typeof createUlcFunctionaryUserProvisioningService
  >;
  athleteMasterdata: Pick<
    PostgresAthleteMasterdataRepository,
    | "readOrganizationSnapshot"
    | "createTrainingGroup"
    | "createAthleteContact"
    | "updateAthleteContact"
    | "deleteAthleteContact"
    | "updateTrainingGroup"
    | "updateAthlete"
    | "updateAthleteIfUnchanged"
    | "updateTrainer"
    | "createAthleteGroupMembership"
    | "createTrainerGroupMembership"
    | "deactivateAthlete"
    | "deactivateTrainer"
    | "reactivateAthlete"
    | "reactivateTrainer"
  > & {
    createAthlete(organizationId:string,input:Parameters<PostgresAthleteMasterdataRepository["createAthlete"]>[1],actorIdentityId?:string):ReturnType<PostgresAthleteMasterdataRepository["createAthlete"]>;
    createTrainer(organizationId:string,input:Parameters<PostgresAthleteMasterdataRepository["createTrainer"]>[1],actorIdentityId?:string):ReturnType<PostgresAthleteMasterdataRepository["createTrainer"]>;
    endAthleteGroupMembership?(organizationId: string, athleteId: string, groupId: string): Promise<boolean>;
    createAthleteComplete(
      organizationId: string,
      input: {
        athlete: Parameters<PostgresAthleteMasterdataRepository["createAthlete"]>[1];
        groupId: string | null;
        startedOn: string | null;
        contacts: readonly Parameters<
          PostgresAthleteMasterdataRepository["createAthleteContact"]
        >[2][];
      },
      actorIdentityId?:string,
    ): Promise<{
      athlete: Awaited<ReturnType<PostgresAthleteMasterdataRepository["createAthlete"]>>;
      groupMembership: Awaited<ReturnType<PostgresAthleteMasterdataRepository["createAthleteGroupMembership"]>> | null;
      contacts: readonly NonNullable<Awaited<ReturnType<PostgresAthleteMasterdataRepository["createAthleteContact"]>>>[];
    }>;
  };
  kindertraining: ReturnType<typeof createUlcKindertrainingService>;
  selfRegistration: ReturnType<typeof createUlcSelfRegistrationService>;
  /**
   * G-04.2b feature gate: never expose calendar endpoints before a separately
   * approved schema-v17 Preview migration and runtime activation.
   */
  registrationCalendar?: Pick<PostgresUlcRegistrationCalendarRepository,
    "readRule" | "writeRule" | "readException" | "readWeekExceptions" |
    "readRangeExceptions" | "writeException"> | null;
  scopedRegistrationCalendar?: PostgresUlcScopedRegistrationCalendar;
  u12: ReturnType<typeof createUlcU12Service>;
  /** Separate detailed youth modules; optional only for historical test fixture runtimes. */
  u14?: ReturnType<typeof createUlcYouthAreaService>;
  kids?: ReturnType<typeof createUlcYouthAreaService>;
  u12Statistics?: Pick<PostgresUlcU12StatisticsRepository, "read">;
  u14Statistics?: Pick<PostgresUlcU12StatisticsRepository, "read">;
  kidsStatistics?: Pick<PostgresUlcU12StatisticsRepository, "read">;
  youthCategories: Pick<PostgresUlcYouthCategoryRepository, "list" | "create" | "update">;
  exerciseCatalog: ReturnType<typeof createUlcExerciseCatalogService>;
  /** Only protected runtime may open the atomic catalog import transaction. */
  exerciseCatalogImportTransaction?: <T>(organizationId:string,
    callback:(service:Pick<ReturnType<typeof createUlcExerciseCatalogService>,"list"|"create"|"update">)=>Promise<T>)=>Promise<T>;
  /** Separate T54 preview-only wiring; absent = fail-closed 503 endpoint. */
  exerciseCatalogOptions?: Pick<PostgresUlcExerciseOptionRepository,"list"|"save">;
  trainingBlocks: UlcTrainingBlockService;
  trainingPlans: UlcTrainingPlanService;
  trainingDocumentation: TrainingDocumentationService;
  exerciseCatalogRuntimeMode: UlcExerciseCatalogRuntimeMode;
  exerciseCatalogMediaStore: UlcExerciseCatalogObjectStore | null;
  securityEvents: BufferedUlcLinzSecurityEventLogger;
  close(): Promise<void>;
}

export interface GeneratedPostgresApplicationRuntimeOptions {
  connectionString: string;
  securityLogConnectionString: string;
  /** Signed T15 Preview and protected Production mode; each has its own exact DB/role/trigger attestation. */
  registrationCalendarActivation?: "isolated-preview-v17" | "protected-production-v17";
  /** Experimental P03-G protection. OFF unless explicitly requested in an
   * isolated integration preview with canonical athlete-owner row locking. */
  trainingSessionWriteGuardMode?:
    | "require-live-athlete-transaction"
    | "require-live-athlete-group-transaction"
    | "require-live-training-actor-transaction";
  baseURL: string;
  secret: string;
  exerciseCatalogRuntimeMode?: UlcExerciseCatalogRuntimeMode;
  /** Not wired to any Worker env/default; requires a separate T54 Stage GO
   * and the exact database role/schema/DELETE (not TRUNCATE) attestation. */
  exerciseOptionsPreviewActivation?: "t54-verified-isolated-preview";
  /** Canonical K04 only, exact signed T54 70-table Production contract.
   * Not derived from Cloudflare variables or inherited by M6 worker. */
  exerciseOptionsProductionActivation?: "t54-verified-protected-production";
  /**
   * Explicit protected-writing admission. Preview and production paths are
   * separate, not mapped from a Worker environment variable, and OFF by default.
   */
  trainingBlockUsageMode?:
    | "isolated-preview-verified-subject"
    | "protected-production-verified-subject";
  exerciseCatalogMediaStore?: UlcExerciseCatalogObjectStore | null;
  /** Explicit opt-in; never implicitly turns on production writing. */
  trainingDocumentationRuntimeMode?: "protected-production" | "protected-stage";
}

export async function createGeneratedPostgresApplicationRuntime(
  options: GeneratedPostgresApplicationRuntimeOptions,
): Promise<GeneratedPostgresApplicationRuntime> {
  const identityRuntime = await createPostgresIdentityApplicationRuntime(options);
  let securityLogConnection:
    | ReturnType<typeof createPostgresDatabase>
    | undefined;

  try {
    securityLogConnection = createPostgresDatabase(
      requiredSecurityLogConnectionString(options.securityLogConnectionString),
    );
    const securityConnection = securityLogConnection;
    const permissions = createPermissionStore(identityRuntime.sql);
    const applicationSql = {
      unsafe(query: string, parameters?: Array<string | number | boolean | null>) {
        return identityRuntime.sql.unsafe(query, parameters);
      },
      begin<T>(
        callback: (transaction: {
          unsafe(
            query: string,
            parameters?: Array<string | number | boolean | null>,
          ): PromiseLike<readonly Record<string, unknown>[]>;
        }) => Promise<T>,
      ): Promise<T> {
        return identityRuntime.sql.begin(async (transaction) =>
          callback({
            unsafe(query, parameters) {
              return transaction.unsafe(query, parameters);
            },
          }),
        );
      },
    };
    const scopes = new PostgresUlcLinzScopePersistence(applicationSql);
    const moduleMemberships = withActiveTrainerMembership(applicationSql, scopes);
    const securityEvents = createPostgresUlcLinzSecurityEventLogger(
      securityConnection.client,
    );
    const countdownAccess = createUlcLinzCountdownAccessService({
      sql: applicationSql,
      permissions,
      securityEvents,
    });
    const athletesAccess = createUlcLinzAthletesAccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const videoLabStatisticsAccess = createUlcLinzAthletesAccessService({
      sql: applicationSql, permissions, memberships: moduleMemberships, subjectScopes: scopes,
      securityEvents, moduleKey: "videolab_statistics",
    });
    const exerciseCatalogAccess = createUlcLinzExerciseCatalogAccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const trainingBlocksAccess = createUlcLinzTrainingBlocksAccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const trainingPlansAccess = createUlcLinzTrainingPlansAccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const trainingDocumentationAccess =
      createUlcLinzTrainingDocumentationAccessService({
        sql: applicationSql,
        permissions,
        memberships: moduleMemberships,
        subjectScopes: scopes,
        securityEvents,
      });
    const trainingDocumentationGroupScope = createUlcDocumentationGroupScope(applicationSql);
    const kindertrainingAccess = createUlcLinzKindertrainingAccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const selfRegistrationAccess =
      createUlcLinzSelfRegistrationAccessService({
        staff: kindertrainingAccess,
        irrgeherStaff: createUlcLinzYouthModuleAccessService("irrgeher", {
          sql: applicationSql, permissions, memberships: moduleMemberships, subjectScopes: scopes, securityEvents,
        }),
        sql: applicationSql,
        permissions,
        memberships: moduleMemberships,
        subjectScopes: scopes,
        securityEvents,
      });
    const u12Access = createUlcLinzU12AccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const u14Access = createUlcLinzU14AccessService({
      sql: applicationSql,
      permissions,
      memberships: moduleMemberships,
      subjectScopes: scopes,
      securityEvents,
    });
    const trainerIdentityAccess =
      createUlcLinzTrainerIdentityAdminAccessService({
        sql: applicationSql,
        permissions,
        memberships: moduleMemberships,
        subjectScopes: scopes,
        securityEvents,
      });
    const trainerIdentityLinks =
      new PostgresUlcLinzTrainerIdentityLinks(applicationSql);
    const accessAdministration = new PostgresPrincipalAccessAdministration(
      identityRuntime.sql,
    );
    const trainerUserProvisioning =
      createUlcLinzTrainerUserProvisioningService({
        identityProvisioning: identityRuntime.provisioningIdentity,
        sql: applicationSql,
        permissions,
        accessAdministration,
        trainerIdentityLinks,
      });
    const athleteUserProvisioning =
      createUlcLinzAthleteUserProvisioningService({
        assertAthleteAvailable: (org,id)=>assertAthleteRoleReservationAvailable(applicationSql,org,id),
        identityProvisioning: identityRuntime.provisioningIdentity,
        sql: applicationSql,
        permissions,
        accessAdministration,
      });
    const functionaryUserProvisioning =
      createUlcFunctionaryUserProvisioningService({
        identityProvisioning: identityRuntime.provisioningIdentity,
        sql: applicationSql,
        permissions,
        accessAdministration,
      });
    const athleteMasterdataRepository =
      new PostgresAthleteMasterdataRepository(applicationSql);
    const athleteMasterdata = Object.freeze({
      readOrganizationSnapshot(organizationId: string) {
        return athleteMasterdataRepository.readOrganizationSnapshot(
          organizationId,
        );
      },
      createTrainingGroup(
        organizationId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["createTrainingGroup"]
        >[1],
      ) {
        return athleteMasterdataRepository.createTrainingGroup(
          organizationId,
          input,
        );
      },
      createAthlete(
        organizationId: string,
        input: Parameters<PostgresAthleteMasterdataRepository["createAthlete"]>[1],
        actorIdentityId?:string,
      ) {
        if(!actorIdentityId)return athleteMasterdataRepository.createAthlete(organizationId,input);
        return applicationSql.begin(async transaction=>{
          if(await ap15PersonEventsReady(transaction))await assertAp15Access(transaction,actorIdentityId,"existing-edit","masterdata",organizationId);
          const athlete=await new PostgresAthleteMasterdataRepository(transaction).createAthlete(organizationId,input);
          await recordAp15PersonCreation(transaction,{organizationId,identityId:actorIdentityId},"athlete",athlete.id);
          return athlete;
        });
      },
      createAthleteComplete(
        organizationId: string,
        input: {
          athlete: Parameters<PostgresAthleteMasterdataRepository["createAthlete"]>[1];
          groupId: string | null;
          startedOn: string | null;
          contacts: readonly Parameters<
            PostgresAthleteMasterdataRepository["createAthleteContact"]
          >[2][];
        },
        actorIdentityId?:string,
      ) {
        // All steps use the established athletes repository's validation and
        // its organization-bound SQL. Any error rolls back the entire create.
        return applicationSql.begin(async (transaction) => {
          if(actorIdentityId&&await ap15PersonEventsReady(transaction))await assertAp15Access(transaction,actorIdentityId,"existing-edit","masterdata",organizationId);
          const repository = new PostgresAthleteMasterdataRepository(transaction);
          const athlete = await repository.createAthlete(organizationId, input.athlete);
          const groupMembership = input.groupId === null ? null :
            await repository.createAthleteGroupMembership(organizationId, {
              athleteId: athlete.id,
              groupId: input.groupId,
              startedOn: input.startedOn ?? "",
            });
          const contacts = [];
          for (const contactInput of input.contacts) {
            const contact = await repository.createAthleteContact(
              organizationId, athlete.id, contactInput,
            );
            if (contact === null) {
              throw new Error("Athlete contact creation failed: rolling back");
            }
            contacts.push(contact);
          }
          if(actorIdentityId)await recordAp15PersonCreation(transaction,{organizationId,identityId:actorIdentityId},"athlete",athlete.id);
          return { athlete, groupMembership, contacts };
        });
      },
      createAthleteContact(
        organizationId: string,
        athleteId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["createAthleteContact"]
        >[2],
      ) {
        return athleteMasterdataRepository.createAthleteContact(
          organizationId,
          athleteId,
          input,
        );
      },
      updateAthleteContact(
        organizationId: string,
        athleteId: string,
        contactId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["updateAthleteContact"]
        >[3],
      ) {
        return athleteMasterdataRepository.updateAthleteContact(
          organizationId,
          athleteId,
          contactId,
          input,
        );
      },
      deleteAthleteContact(
        organizationId: string,
        athleteId: string,
        contactId: string,
      ) {
        return athleteMasterdataRepository.deleteAthleteContact(
          organizationId,
          athleteId,
          contactId,
        );
      },
      createTrainer(
        organizationId: string,
        input: Parameters<PostgresAthleteMasterdataRepository["createTrainer"]>[1],
        actorIdentityId?:string,
      ) {
        if(!actorIdentityId)return athleteMasterdataRepository.createTrainer(organizationId,input);
        return applicationSql.begin(async transaction=>{
          if(await ap15PersonEventsReady(transaction))await assertAp15Access(transaction,actorIdentityId,"existing-edit","masterdata",organizationId);
          const trainer=await new PostgresAthleteMasterdataRepository(transaction).createTrainer(organizationId,input);
          await recordAp15PersonCreation(transaction,{organizationId,identityId:actorIdentityId},"trainer",trainer.id);
          return trainer;
        });
      },
      updateTrainingGroup(
        organizationId: string,
        groupId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["updateTrainingGroup"]
        >[2],
      ) {
        return athleteMasterdataRepository.updateTrainingGroup(
          organizationId,
          groupId,
          input,
        );
      },
      updateAthlete(
        organizationId: string,
        athleteId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["updateAthlete"]
        >[2],
      ) {
        return athleteMasterdataRepository.updateAthlete(
          organizationId,
          athleteId,
          input,
        );
      },
      updateAthleteIfUnchanged(
        organizationId: string,
        athleteId: string,
        expected: Parameters<
          PostgresAthleteMasterdataRepository["updateAthleteIfUnchanged"]
        >[2],
        input: Parameters<
          PostgresAthleteMasterdataRepository["updateAthleteIfUnchanged"]
        >[3],
      ) {
        return athleteMasterdataRepository.updateAthleteIfUnchanged(
          organizationId,
          athleteId,
          expected,
          input,
        );
      },
      updateTrainer(
        organizationId: string,
        trainerId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["updateTrainer"]
        >[2],
      ) {
        return athleteMasterdataRepository.updateTrainer(
          organizationId,
          trainerId,
          input,
        );
      },
      createAthleteGroupMembership(
        organizationId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["createAthleteGroupMembership"]
        >[1],
      ) {
        // Serialize add/end requests for one athlete. The following INSERT
        // sees the committed membership state after taking this row lock.
        return applicationSql.begin((transaction) =>
          createUlcAthleteGroupAssignment(transaction, organizationId, input),
        );
      },
      endAthleteGroupMembership(organizationId: string, athleteId: string, groupId: string) {
        return applicationSql.begin((transaction) =>
          endUlcAthleteGroupAssignment(transaction, organizationId, athleteId, groupId),
        );
      },
      createTrainerGroupMembership(
        organizationId: string,
        input: Parameters<
          PostgresAthleteMasterdataRepository["createTrainerGroupMembership"]
        >[1],
      ) {
        return athleteMasterdataRepository.createTrainerGroupMembership(
          organizationId,
          input,
        );
      },
      deactivateAthlete(organizationId: string, athleteId: string) {
        return athleteMasterdataRepository.deactivateAthlete(
          organizationId,
          athleteId,
        );
      },
      deactivateTrainer(organizationId: string, trainerId: string) {
        return athleteMasterdataRepository.deactivateTrainer(
          organizationId,
          trainerId,
        );
      },
      reactivateAthlete(organizationId: string, athleteId: string) {
        return athleteMasterdataRepository.reactivateAthlete(organizationId, athleteId);
      },
      reactivateTrainer(organizationId: string, trainerId: string) {
        return athleteMasterdataRepository.reactivateTrainer(organizationId, trainerId);
      },
    });
    const calendarMode = options.registrationCalendarActivation;
    const trainingSessions = new PostgresUlcTrainingSessionRepository(
      applicationSql,
      undefined,
      options.trainingSessionWriteGuardMode ?? "legacy",
      undefined, calendarMode === "isolated-preview-v17" || calendarMode === "protected-production-v17",
    );
    // B13: validate every protected mode first, then execute EVERY existing
    // DB/role/trigger/ACL readiness proof for this request. Independent
    // READ-ONLY checks overlap in pairs to reduce init latency without a
    // cross-request cache, loosening privileges, or skipping any proof.
    const t54Preview = options.exerciseOptionsPreviewActivation ===
      "t54-verified-isolated-preview";
    if (options.exerciseOptionsPreviewActivation !== undefined && !t54Preview)
      throw new Error("Unreviewed T54 options activation.");
    if (t54Preview && (
      options.exerciseCatalogRuntimeMode !== "standard-module-protected-preview" ||
      options.trainingBlockUsageMode !== "isolated-preview-verified-subject"))
      throw new Error("T54 options require isolated protected Preview catalog and blocks.");
    const t54Production = options.exerciseOptionsProductionActivation ===
      "t54-verified-protected-production";
    if (options.exerciseOptionsProductionActivation !== undefined && !t54Production)
      throw new Error("Unreviewed production T54 options activation.");
    if (t54Production && (t54Preview ||
      options.exerciseCatalogRuntimeMode !== "standard-module-protected-production" ||
      options.trainingBlockUsageMode !== "protected-production-verified-subject" ||
      options.trainingDocumentationRuntimeMode !== "protected-production"))
      throw new Error("T54 Production requires all three protected production modes.");
    const verifiedBlockUsageMode =
      options.trainingBlockUsageMode === "isolated-preview-verified-subject" ||
      options.trainingBlockUsageMode === "protected-production-verified-subject";
    if (options.trainingBlockUsageMode !== undefined && !verifiedBlockUsageMode)
      throw new Error("Unsupported training block usage mode.");
    if (options.trainingDocumentationRuntimeMode !== undefined &&
        options.trainingDocumentationRuntimeMode !== "protected-production" &&
        options.trainingDocumentationRuntimeMode !== "protected-stage")
      throw new Error("Unsupported protected training documentation mode.");

    const readinessChecks: Array<() => Promise<void>> = [];
    // G04 always attests the exact calendar role, guard trigger and ACLs.
    if (calendarMode === "isolated-preview-v17")
      readinessChecks.push(() => verifyUlcG04PreviewCalendarReadiness(applicationSql));
    else if (calendarMode === "protected-production-v17")
      readinessChecks.push(() => verifyUlcG04ProductionCalendarReadiness(applicationSql));
    // The catalog, block-usage, and documentation admission queries remain
    // independently authoritative; no successful result is memoized.
    if (options.exerciseCatalogRuntimeMode === "standard-module-protected-preview")
      readinessChecks.push(() => t54Preview
        ? assertUlcProtectedCatalogT54PreviewReadiness(applicationSql)
        : assertUlcProtectedCatalogPreviewReadiness(applicationSql));
    else if (options.exerciseCatalogRuntimeMode === "standard-module-protected-production")
      readinessChecks.push(() => t54Production
        ? assertUlcProtectedCatalogT54ProductionReadiness(applicationSql)
        : assertUlcProtectedCatalogProductionReadiness(applicationSql));
    if (options.trainingBlockUsageMode === "isolated-preview-verified-subject")
      readinessChecks.push(() => t54Preview
        ? assertUlcVerifiedBlockUsageT54PreviewReadiness(applicationSql)
        : assertUlcVerifiedBlockUsagePreviewReadiness(applicationSql));
    else if (options.trainingBlockUsageMode === "protected-production-verified-subject")
      readinessChecks.push(() => t54Production
        ? assertUlcVerifiedBlockUsageT54ProductionReadiness(applicationSql)
        : assertUlcVerifiedBlockUsageProductionReadiness(applicationSql));
    if (options.trainingDocumentationRuntimeMode === "protected-production")
      readinessChecks.push(() => t54Production
        ? assertUlcTrainingDocumentationT54ProductionReadiness(applicationSql)
        : assertUlcTrainingDocumentationProductionReadiness(applicationSql));
    else if (options.trainingDocumentationRuntimeMode === "protected-stage")
      readinessChecks.push(() => assertUlcTrainingDocumentationT54StageReadiness(applicationSql));
    await assertUlcProtectedReadinessInPairs(readinessChecks);

    const registrationCalendar =
      calendarMode === "isolated-preview-v17" ||
      calendarMode === "protected-production-v17"
        ? new PostgresUlcRegistrationCalendarRepository(applicationSql)
        : null;
    const trainingModuleGroups =
      new PostgresUlcLinzTrainingModuleGroupReader(applicationSql);
    const kindertraining = createUlcKindertrainingService({
      masterdata: athleteMasterdata,
      sessions: trainingSessions,
    });
    const selfRegistration = createUlcSelfRegistrationService({
      async actorNames(org, group, ids) {
        // Only actors of already authorized options, never the account directory.
        const rows = await applicationSql.unsafe(
          `SELECT m.identity_id, u.username
             FROM ulc_linz_membership m JOIN "user" u ON u.id = m.identity_id
            WHERE m.organization_id = $1 AND m.active AND m.ended_at IS NULL
              AND NOT coalesce(u.banned,false)
              AND m.identity_id IN (SELECT jsonb_array_elements_text($3::jsonb))
              AND (m.source_role = 'admin' OR
                (m.source_role = 'trainer' AND EXISTS (
                  SELECT 1 FROM appbasis_trainer_group_membership tg
                  JOIN appbasis_trainer t ON t.organization_id = tg.organization_id AND t.id = tg.trainer_id
                  WHERE tg.organization_id = $1 AND tg.group_id = $2 AND t.id = m.subject_id AND t.is_active
                )) OR
                (m.source_role = 'athlete' AND EXISTS (
                  SELECT 1 FROM appbasis_athlete_group_membership ag
                  JOIN appbasis_athlete a ON a.organization_id = ag.organization_id AND a.id = ag.athlete_id
                  WHERE ag.organization_id = $1 AND ag.group_id = $2 AND a.id = m.subject_id AND a.is_active
                    AND ag.started_on <= (now() AT TIME ZONE 'Europe/Vienna')::date
                    AND (ag.ended_on IS NULL OR ag.ended_on >= (now() AT TIME ZONE 'Europe/Vienna')::date)
                )))`, [org,group,JSON.stringify(ids)]);
        const result = new Map<string,string>();
        for (const row of rows) {
          if (typeof row.identity_id === "string" && typeof row.username === "string")
            result.set(row.identity_id,row.username);
        }
        return result;
      },
      masterdata: athleteMasterdata,
      sessions: trainingSessions,
      ...(registrationCalendar === null ? {} : { registrationCalendar }),
    });
    const youthCategories = new PostgresUlcYouthCategoryRepository(applicationSql);
    const u12 = createUlcU12Service({
      masterdata: athleteMasterdata,
      sessions: trainingSessions,
      moduleGroups: trainingModuleGroups,
      categories: youthCategories,
    });
    const u12Statistics = new PostgresUlcU12StatisticsRepository(applicationSql);
    const u14 = createUlcYouthAreaService({
      area: "u14", masterdata: athleteMasterdata,
      sessions: trainingSessions, moduleGroups: trainingModuleGroups,
      categories: youthCategories,
    });
    const kids = createUlcYouthAreaService({
      area: "kindertraining", masterdata: athleteMasterdata,
      sessions: trainingSessions, moduleGroups: trainingModuleGroups,
      categories: youthCategories,
    });
    const u14Statistics = new PostgresUlcU12StatisticsRepository(applicationSql, "u14");
    const kidsStatistics = new PostgresUlcU12StatisticsRepository(applicationSql, "kindertraining");
    // Protected catalog mode was validated and its exact T54 or legacy
    // readiness proof completed above, before any catalog service is exposed.
    const exerciseCatalogOptions=t54Preview||t54Production
      ? new PostgresUlcExerciseOptionRepository(applicationSql)
      : undefined;
    const exerciseCatalog = createUlcExerciseCatalogService({
      repository: createUlcExerciseCatalogRuntimeRepository({
        mode: options.exerciseCatalogRuntimeMode ?? "legacy",
        sql: applicationSql,
        ...(exerciseCatalogOptions===undefined?{}:{vocabulary:exerciseCatalogOptions}),
      }),
      // Catalog only consumes groups; do not read athletes, trainers, contacts
      // or memberships just to build group choices and validate group IDs.
      masterdata: {
        async readOrganizationSnapshot(organizationId: string) {
          return {trainingGroups: await athleteMasterdataRepository.readTrainingGroups(organizationId)};
        },
      },
      ...(exerciseCatalogOptions===undefined?{}:{options:exerciseCatalogOptions}),
    });
    // One scoped transaction holds the existing exclusive vocabulary/catalog
    // lock, rechecks the preview token, then creates all source rows and edges.
    // Bind ALL import reads/writes to this transaction; no nested pool calls.
    const exerciseCatalogImportTransaction=exerciseCatalogOptions===undefined?undefined:
      async <T>(organizationId:string,callback:(service:Pick<ReturnType<typeof createUlcExerciseCatalogService>,"list"|"create"|"update">)=>Promise<T>):Promise<T>=>{
        return await exerciseCatalogOptions.withWriteLock(organizationId,async tx=>{
          const masterdata=new PostgresAthleteMasterdataRepository(tx);
          await lockTrainingGroupsForRead(tx,organizationId);
          const assertScope=(org:string)=>{
            if(org!==organizationId)throw new Error("Catalog import organization boundary crossed.");
          };
          // Group rows and vocabulary are locked for the whole import.
          const vocabulary=await exerciseCatalogOptions.list(organizationId,tx);
          const groupSnapshot={trainingGroups:await masterdata.readTrainingGroups(organizationId)};
          const boundOptions={
            async list(org:string){assertScope(org);return vocabulary;},
            async withReadLock<R>(org:string,fn:()=>Promise<R>):Promise<R>{assertScope(org);return fn();},
            async withWriteLock<R>(org:string,fn:()=>Promise<R>):Promise<R>{assertScope(org);return fn();},
          };
          const boundService=createUlcExerciseCatalogService({
            repository:createUlcExerciseCatalogRuntimeRepository({
              mode:options.exerciseCatalogRuntimeMode??"legacy",
              sql:applicationSql,vocabulary:boundOptions,catalogImportTransaction:tx,
            }),
            masterdata:{async readOrganizationSnapshot(org:string){assertScope(org);return groupSnapshot;}},
            options:boundOptions,
          });
          return callback({
            list:(org,actor)=>{assertScope(org);return boundService.list(org,actor);},
            create:(org,actor,input)=>{assertScope(org);return boundService.create(org,actor,input);},
            update:(org,actor,id,input)=>{assertScope(org);return boundService.update(org,actor,id,input);},
          });
        });
      };
    // Verified block usage remains OFF by default and is admitted only after
    // its original role/privilege/guard proof completed above.
    const blockRepository = new PostgresTrainingBlockRepository(applicationSql);
    const planRepository = new PostgresTrainingPlanRepository(applicationSql);
    const trainingBlocks = createUlcTrainingBlockService({
      blocks: new TrainingBlockService({
        repository: blockRepository,
      }),
      masterdata: athleteMasterdata,
      exerciseCatalog: new PostgresExerciseCatalogRepository(applicationSql),
      ...(exerciseCatalogOptions===undefined?{}:{vocabulary:exerciseCatalogOptions}),
      ...(verifiedBlockUsageMode
        ? { usageWriteMode: "verified-subject-only" as const }
        : {}),
    });
    const trainingPlans = createUlcTrainingPlanService({
      plans: new TrainingPlanService({
        repository: planRepository,
      }),
      masterdata: athleteMasterdata,
      exerciseCatalog: new PostgresExerciseCatalogRepository(applicationSql),
      attendance: trainingSessions,
      blocks: trainingBlocks,
      ...(exerciseCatalogOptions && {
        focusCategories: async (org: string) => (await exerciseCatalogOptions.list(org))
          .filter(option => option.kind === "category" && option.isActive).map(option => option.label),
      }),
      overview: createTrainingPlanOverviewReader(applicationSql),
      ...(verifiedBlockUsageMode
        ? {
            verifiedUsageBooking: createUlcTrainingPlanVerifiedUsageBooking({
              plans: planRepository,
              usage: blockRepository,
            }),
          }
        : {}),
    });
    // Documentation remains guarded by its original strict production or
    // Stage check, completed before the service is returned to the request.
    const trainingDocumentation = new TrainingDocumentationService({
      repository: new PostgresTrainingDocumentationRepository(
        applicationSql,
        options.trainingDocumentationRuntimeMode !== undefined
          ? { writeGuard: assertUlcLiveTrainingDocumentationActor }
          : {},
      ),
    });
    const subjectModules:SubjectModule[]=["athletes"];
    if(exerciseCatalogOptions!==undefined&&verifiedBlockUsageMode){
      subjectModules.push("training_planning");
      if(options.trainingDocumentationRuntimeMode!==undefined)subjectModules.push("training_documentation");
    }
    if(options.trainingSessionWriteGuardMode==="require-live-training-actor-transaction")
      subjectModules.push("u12","u14","kindertraining","irrgeher");
    const sharedModules:SharedDelegatedModule[]=exerciseCatalogOptions===undefined?[]:[
      "exercise_catalog",...(verifiedBlockUsageMode?["training_blocks" as SharedDelegatedModule]:[]),
    ];
    const admittedModules=[...subjectModules,...sharedModules,"countdown" as const];
    return Object.freeze({
      identity: identityRuntime.identity,
      permissions,
      countdownAccess,
      athletesAccess,
      groupMasterdata: new PostgresUlcGroupMasterdata(applicationSql,true),
      ap15Sql: applicationSql,
      videoLabStatisticsAccess,
      videoLab: new PostgresUlcVideoLabRepository(applicationSql),
      userRoleChange: new PostgresUlcUserRoleChange(applicationSql),
      athleteVideoLabAccess: new PostgresAthleteVideoLabAccess(applicationSql),
      athleteModuleDelegation: new PostgresAthleteModuleDelegation(applicationSql,admittedModules),
      athleteSubjectModuleHttp:new PostgresAthleteSubjectModuleHttp(applicationSql,subjectModules),
      athleteVerifiedPlanUsage:verifiedBlockUsageMode,
      athleteSharedModuleHttp: new PostgresAthleteSharedModuleHttp(applicationSql,sharedModules),
      athleteVideoLabHttp: new AthleteVideoLabHttp(applicationSql),
      exerciseCatalogAccess,
      trainingBlocksAccess,
      trainingPlansAccess,
      trainingDocumentationAccess,
      trainingDocumentationGroupScope,
      kindertrainingAccess,
      selfRegistrationAccess,
      u12Access,
      u14Access,
      trainerIdentityAccess,
      userAdminOverview: new PostgresUlcLinzUserAdminOverview(applicationSql),
      userAdminAccounts: new UlcLinzUserAccountService(applicationSql, identityRuntime.hashTemporaryPassword),
      userAdminAccess: new UlcLinzTrainerUserAccessService(applicationSql, permissions, accessAdministration,admittedModules),
      roleProfiles: new PostgresUlcRoleProfileCatalog(applicationSql, async()=>{
        const rows=await applicationSql.unsafe("SELECT capability_id FROM appbasis_permission_capability WHERE capability_id IN ('ulc-linz:module:irrgeher:view','ulc-linz:module:irrgeher:edit') ORDER BY capability_id");
        if(rows.length===0)return false;
        if(rows.length===2 && rows[0]?.capability_id==='ulc-linz:module:irrgeher:edit' && rows[1]?.capability_id==='ulc-linz:module:irrgeher:view')return true;
        throw new Error('Incomplete Irrgeher permission migration');
      }),
      trainerIdentityLinks,
      trainerUserProvisioning,
      athleteUserProvisioning,
      functionaryUserProvisioning,
      athleteMasterdata,
      kindertraining,
      selfRegistration,
      registrationCalendar,
      ...(registrationCalendar === null ? {} : { scopedRegistrationCalendar: new PostgresUlcScopedRegistrationCalendar(applicationSql) }),
      u12,
      u12Statistics,
      u14, kids,
      u14Statistics, kidsStatistics,
      youthCategories,
      exerciseCatalog,
      ...(exerciseCatalogImportTransaction===undefined?{}:{exerciseCatalogImportTransaction}),
      ...(exerciseCatalogOptions===undefined?{}:{exerciseCatalogOptions}),
      trainingBlocks,
      trainingPlans,
      trainingDocumentation,
      exerciseCatalogRuntimeMode:
        options.exerciseCatalogRuntimeMode ?? "legacy",
      exerciseCatalogMediaStore: options.exerciseCatalogMediaStore ?? null,
      securityEvents,
      async close() {
        let closeError: unknown = null;
        try {
          await securityConnection.client.end();
        } catch (error) {
          closeError = error;
        }
        try {
          await identityRuntime.close();
        } catch (error) {
          closeError ??= error;
        }
        if (closeError !== null) throw closeError;
      },
    });
  } catch (error) {
    if (securityLogConnection !== undefined) {
      try {
        await securityLogConnection.client.end();
      } catch {
        // Preserve the construction failure; cleanup errors must not replace it.
      }
    }
    try {
      await identityRuntime.close();
    } catch {
      // Preserve the construction failure; cleanup errors must not replace it.
    }
    throw error;
  }
}

/**
 * Run independent per-request protected DB readiness proofs with a bounded
 * concurrency of two. Wait for BOTH checks to settle before throwing, so
 * runtime cleanup never closes an active proof's SQL connection.
 *
 * Every proof is executed on every runtime creation; no cache, no bypass.
 */
export async function assertUlcProtectedReadinessInPairs(
  checks: readonly (() => Promise<void>)[],
): Promise<void> {
  for (let i = 0; i < checks.length; i += 2) {
    const results = await Promise.allSettled(
      checks.slice(i, i + 2).map((check) => check()),
    );
    for (const result of results) {
      if (result.status === "rejected") throw result.reason;
    }
  }
}

export function createTrainingPlanOverviewReader(client: {
  unsafe(
    query: string,
    parameters?: Array<string | number | boolean | null>,
  ): PromiseLike<readonly Record<string, unknown>[]>;
}): UlcTrainingPlanOverviewReader {
  return Object.freeze({
    async listSummaries(
      organizationId: string,
      subjectIds: readonly string[],
      fromDate: string,
      toDate: string,
    ) {
      if (subjectIds.length === 0) return Object.freeze([]);
      const subjectPlaceholders = subjectIds
        .map((_, index) => "$" + String(index + 2))
        .join(", ");
      const fromPlaceholder = "$" + String(subjectIds.length + 2);
      const toPlaceholder = "$" + String(subjectIds.length + 3);
      const rows = await client.unsafe(
        `SELECT
           plan.id AS plan_id,
           (SELECT to_jsonb(rev) -> 'focuses' FROM appbasis_training_plan_revision rev
            WHERE rev.organization_id = plan.organization_id AND rev.plan_id = plan.id
              AND rev.revision = plan.current_revision) AS focuses,
           plan.subject_id,
           to_char(plan.plan_date, 'YYYY-MM-DD') AS plan_date,
           COALESCE(
             SUM(
               CASE
                 WHEN item.item_kind = 'block'
                   THEN COALESCE(item.duration_minutes, 0)
                 ELSE 0
               END
             ),
             0
           ) AS duration_minutes,
           COUNT(*) FILTER (WHERE item.item_kind = 'exercise')::int AS exercise_count
         FROM appbasis_training_plan AS plan
         LEFT JOIN appbasis_training_plan_revision_item AS item
           ON item.organization_id = plan.organization_id
          AND item.plan_id = plan.id
          AND item.revision = plan.current_revision
         WHERE plan.organization_id = $1
           AND plan.subject_id IN (${subjectPlaceholders})
           AND plan.plan_date >= ${fromPlaceholder}::date
           AND plan.plan_date <= ${toPlaceholder}::date
         GROUP BY plan.id, plan.subject_id, plan.plan_date, plan.organization_id, plan.current_revision
         ORDER BY plan.subject_id ASC, plan.plan_date ASC, plan.id ASC`,
        [organizationId, ...subjectIds, fromDate, toDate],
      );
      return Object.freeze(
        rows.map((row) =>
          Object.freeze({
            subjectId: trainingPlanOverviewString(row.subject_id, "subject id"),
            ...(Array.isArray(row.focuses) && { focusNames: row.focuses.map(f => trainingPlanOverviewString(f.name,"focus")) }),
            planDate: trainingPlanOverviewDate(row.plan_date),
            planId: trainingPlanOverviewString(row.plan_id, "plan id"),
            durationMinutes: trainingPlanOverviewInteger(
              row.duration_minutes,
              "duration",
            ),
            exerciseCount: trainingPlanOverviewInteger(
              row.exercise_count,
              "exercise count",
            ),
          }),
        ),
      );
    },
    async listIntentions(organizationId: string, groupIds: readonly string[], from: string, to: string,
      subjectId?: string) {
      if (!groupIds.length) return [];
      const rows = await client.unsafe(
        `SELECT m.athlete_id, g.id AS group_id, g.name AS group_name, d.day::date::text AS day,
                COALESCE(r.intention,'unknown') AS intention
         FROM appbasis_training_group g
         JOIN appbasis_athlete_group_membership m ON m.organization_id = g.organization_id AND m.group_id = g.id
         JOIN appbasis_athlete a ON a.organization_id = m.organization_id AND a.id = m.athlete_id AND a.is_active
         JOIN generate_series($2::date::timestamp, $3::date::timestamp, interval '1 day') AS d(day)
           ON m.started_on <= d.day AND (m.ended_on IS NULL OR m.ended_on >= d.day)
         LEFT JOIN ulc_linz_registration_calendar_rule rule ON rule.organization_id = g.organization_id AND rule.group_id = g.id
         LEFT JOIN ulc_linz_registration_calendar_exception ex ON ex.organization_id = g.organization_id
           AND ex.group_id = g.id AND ex.session_date = d.day::date
         LEFT JOIN ulc_linz_training_session s ON s.organization_id = g.organization_id AND s.group_id = g.id
           AND s.session_date = d.day::date AND s.module_id = 'kindertraining'
         LEFT JOIN ulc_linz_training_registration r ON r.organization_id = s.organization_id
           AND r.session_id = s.id AND r.athlete_id = m.athlete_id
         WHERE g.organization_id = $1 AND g.attendance_mode = 'self_registration' AND g.is_active
           AND g.id IN (SELECT jsonb_array_elements_text($4::jsonb))
           AND ($5::text IS NULL OR m.athlete_id = $5)
           AND (s.state IS NULL OR s.state = 'scheduled')
           AND ex.kind IS DISTINCT FROM 'cancelled'
           AND (rule.group_id IS NULL OR ex.kind = 'extra' OR s.id IS NOT NULL OR
                (rule.weekdays_mask & (1 << (extract(isodow FROM d.day)::int - 1))) <> 0)
         ORDER BY g.name, d.day`,
        [organizationId, from, to, JSON.stringify(groupIds), subjectId ?? null]);
      return rows.map(row => ({
        subjectId: trainingPlanOverviewString(row.athlete_id, "subject"),
        groupId: trainingPlanOverviewString(row.group_id, "group"),
        groupName: trainingPlanOverviewString(row.group_name, "group name"),
        date: trainingPlanOverviewDate(row.day),
        intention: trainingPlanOverviewString(row.intention, "intention"),
      }));
    },
    async listAttendanceSummaries(
      organizationId: string,
      groupId: string,
      subjectIds: readonly string[],
      fromDate: string,
      toDate: string,
    ) {
      if (subjectIds.length === 0) return Object.freeze([]);
      const subjectPlaceholders = subjectIds
        .map((_, index) => "$" + String(index + 3))
        .join(", ");
      const fromPlaceholder = "$" + String(subjectIds.length + 3);
      const toPlaceholder = "$" + String(subjectIds.length + 4);
      const rows = await client.unsafe(
        `SELECT
           attendance.athlete_id AS subject_id,
           to_char(session.session_date, 'YYYY-MM-DD') AS session_date,
           attendance.status
         FROM ulc_linz_training_attendance AS attendance
         INNER JOIN ulc_linz_training_session AS session
           ON session.id = attendance.session_id
          AND session.organization_id = attendance.organization_id
         WHERE attendance.organization_id = $1
           AND session.group_id = $2
           AND session.state = 'scheduled'
           AND attendance.athlete_id IN (${subjectPlaceholders})
           AND session.session_date >= ${fromPlaceholder}::date
           AND session.session_date <= ${toPlaceholder}::date
         ORDER BY
           attendance.athlete_id ASC,
           session.session_date ASC,
           attendance.status ASC,
           session.id ASC`,
        [organizationId, groupId, ...subjectIds, fromDate, toDate],
      );
      return Object.freeze(
        rows.map((row) =>
          Object.freeze({
            subjectId: trainingPlanOverviewString(row.subject_id, "subject id"),
            sessionDate: trainingPlanOverviewDate(row.session_date),
            status: trainingPlanOverviewAttendanceStatus(row.status),
          }),
        ),
      );
    },
  });
}

function trainingPlanOverviewString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) {
    throw new Error(`Training plan overview returned invalid ${label}.`);
  }
  return value;
}

function trainingPlanOverviewDate(value: unknown): string {
  const result = trainingPlanOverviewString(value, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) {
    throw new Error("Training plan overview returned invalid date.");
  }
  return result;
}

function trainingPlanOverviewAttendanceStatus(
  value: unknown,
): "open" | "present" | "excused" | "absent" {
  if (
    value === "open" ||
    value === "present" ||
    value === "excused" ||
    value === "absent"
  ) {
    return value;
  }
  throw new Error("Training plan overview returned invalid attendance status.");
}

function trainingPlanOverviewInteger(value: unknown, label: string): number {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`Training plan overview returned invalid ${label}.`);
  }
  return number;
}

function createPermissionStore(client: IdentityPostgresRuntimeSqlClient) {
  return new PostgresPermissionStore({
    unsafe(query, parameters) {
      return client.unsafe(query, parameters);
    },
  });
}

function requiredSecurityLogConnectionString(value: string): string {
  if (typeof value !== "string" || value.trim() !== value) {
    throw new Error("A dedicated security-log PostgreSQL connection string is required.");
  }
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
      url.hostname.length === 0
    ) {
      throw new Error("invalid");
    }
    return value;
  } catch {
    throw new Error("A dedicated security-log PostgreSQL connection string is required.");
  }
}
