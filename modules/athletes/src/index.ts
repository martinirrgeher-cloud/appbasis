import moduleDefinition from "../appbasis.module.json";

const manifestCapabilities: readonly string[] = moduleDefinition.capabilities;

export const MODULE_CAPABILITIES: readonly string[] = Object.freeze([
  ...manifestCapabilities,
]);

export const ATHLETE_CAPABILITIES = Object.freeze({
  edit: requiredAthleteCapability("athletes:edit"),
  view: requiredAthleteCapability("athletes:view"),
});

export {
  MasterdataValidationError,
  createAthlete,
  createAthleteContact,
  createAthleteGroupMembership,
  createTrainer,
  createTrainerGroupMembership,
  createTrainingGroup,
  updateAthlete,
  updateTrainer,
  updateTrainingGroup,
} from "./domain/masterdata";
export {
  ATHLETES_EXCHANGE_ACTIVE_HEADER,
  ATHLETES_EXCHANGE_CONTRACT_HEADER,
  ATHLETES_EXCHANGE_GROUP_HEADER_PREFIX,
  ATHLETES_EXCHANGE_GROUP_LIST_HEADER,
  ATHLETES_EXCHANGE_ID_HEADER,
  ATHLETES_EXCHANGE_MIN_GROUP_SLOTS,
  ATHLETES_EXCHANGE_VERSION,
  ATHLETES_EXCHANGE_VISIBLE_BASE_HEADERS,
  ATHLETES_XLSX_CONTENT_TYPE,
  buildAthletesExchangeSheets,
  createAthletesWorkbook,
} from "./exchange";
export type {
  AthletesExchangeMode,
  AthletesWorkbookSheet,
} from "./exchange";
export {
  ATHLETES_IMPORT_MAX_ATHLETES,
  ATHLETES_IMPORT_MAX_FILE_BYTES,
  ATHLETES_IMPORT_RESULT_VERSION,
  AthletesImportApplyError,
  AthletesImportFileError,
  applyAthletesImportPreview,
  createAthletesImportPreviewToken,
  previewAthletesImport,
} from "./import";
export type {
  AthletesImportAction,
  AthletesImportDraft,
  AthletesImportExpectedAthleteState,
  AthletesImportIssue,
  AthletesImportMembershipDraft,
  AthletesImportMutationService,
  AthletesImportPreview,
  AthletesImportPreviewRow,
  AthletesImportResult,
  AthletesImportResultRow,
} from "./import";
export { PostgresScopedAthleteReader } from "./postgres-scoped-athlete-reader";
export { PostgresAthleteMasterdataRepository } from "./postgres-masterdata-repository";
export { lockTrainingGroupsForRead } from "./postgres-training-group-lock";
export { reconcileAthleteMasterdataRestoredDatabase } from "./restore-reconciliation";
export type {
  Athlete,
  AthleteContact,
  AthleteContactContext,
  AthleteContactInput,
  AthleteGroupMembership,
  CreateAthleteGroupMembershipInput,
  CreateAthleteInput,
  CreateTrainerGroupMembershipInput,
  CreateTrainerInput,
  CreateTrainingGroupInput,
  EntityContext,
  UpdateAthleteInput,
  UpdateTrainerInput,
  UpdateTrainingGroupInput,
  Trainer,
  TrainerGroupMembership,
  TrainingGroup,
} from "./domain/masterdata";
export type {
  AthleteMasterdataDeletionEntityType,
  AthleteMasterdataDeletionMarker,
  AthleteMasterdataDeletionReplayResult,
  AthleteMasterdataPostgresClient,
  AthleteMasterdataRetentionResult,
  AthleteMasterdataSnapshot,
  AthleteMasterdataSqlParameter,
} from "./postgres-masterdata-repository";
export type {
  AthleteMasterdataDeletionReconciliationSource,
  AthleteMasterdataDeletionReconciliationTarget,
  AthleteMasterdataRestoreReconciliationResult,
} from "./restore-reconciliation";

function requiredAthleteCapability<const T extends string>(capability: T): T {
  if (!MODULE_CAPABILITIES.includes(capability)) {
    throw new Error(
      `Athletes capability ${capability} is missing from appbasis.module.json.`,
    );
  }
  return capability;
}
