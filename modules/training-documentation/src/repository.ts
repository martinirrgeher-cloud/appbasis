import type {
  TrainingDocumentationAttendanceDraft,
  TrainingDocumentationItemDraft,
  TrainingDocumentationStatus,
} from "./training-documentation";

export interface TrainingDocumentationRevision {
  readonly organizationId: string;
  readonly documentationId: string;
  readonly revision: number;
  readonly status: TrainingDocumentationStatus;
  readonly note: string | null;
  readonly items: readonly TrainingDocumentationItemDraft[];
  readonly attendance: readonly TrainingDocumentationAttendanceDraft[];
  readonly completedAt: string | null;
  readonly createdAt: string;
}

export interface TrainingDocumentationSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly subjectId: string;
  readonly sessionDate: string;
  /** Null provenance for a manual training day. */
  readonly sourcePlanId: string | null;
  readonly sourcePlanRevision: number | null;
  readonly currentRevision: number;
  readonly status: TrainingDocumentationStatus;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly revision: TrainingDocumentationRevision;
}

export type TrainingDocumentationCreateResult =
  | Readonly<{ status: "created"; documentation: TrainingDocumentationSnapshot }>
  | Readonly<{
      status: "target-occupied";
      documentationId: string;
      currentRevision: number;
    }>
  | Readonly<{ status: "id-conflict" }>;

export type TrainingDocumentationRevisionAppendResult =
  | Readonly<{
      status: "updated";
      documentation: TrainingDocumentationSnapshot;
    }>
  | Readonly<{ status: "not-found" }>
  | Readonly<{ status: "conflict"; currentRevision: number }>;

/**
 * Privileged, aggregate-only inventory of subject data owned by this module.
 * Historical attendance snapshots may contain participant IDs and names for
 * individuals who do NOT own the documentation root. Those are counted, not
 * inferred from source plan IDs or free-text notes.
 *
 * Empty counts do not prove an absence of unstructured personal information.
 */
export interface TrainingDocumentationSubjectPrivacyInspection {
  readonly organizationId: string;
  readonly subjectId: string;
  readonly ownedDocuments: number;
  readonly ownedRevisions: number;
  readonly otherSubjectDocumentsWithParticipant: number;
  readonly otherSubjectRevisionsWithParticipant: number;
}

export interface TrainingDocumentationSubjectPrivacyInspectionReader {
  inspectSubjectPrivacy(
    organizationId: string,
    subjectId: string,
  ): Promise<TrainingDocumentationSubjectPrivacyInspection>;
}

/**
 * PRIVILEGED lifecycle primitive: original athlete owner must have committed
 * a verified, still-current 35-day deletion marker before invoking it.
 * The module owns only documentation roots and structured attendance JSON.
 * Free text, backups and unrelated app attendance are NOT covered.
 */
export interface TrainingDocumentationSubjectDeletionResult {
  readonly markerInserted: boolean;
  readonly deletedDocuments: number;
  readonly deletedRevisions: number;
  readonly redactedOtherSubjectRevisions: number;
}

export interface TrainingDocumentationSubjectDeletionRepository {
  removeSubjectDataAfterVerifiedDeletion(
    organizationId: string,
    subjectId: string,
    completedAt: Date,
  ): Promise<TrainingDocumentationSubjectDeletionResult>;
}

/**
 * Minimal, module-owned decision retained after an authorized deletion.
 * Expiration is NOT permission to forget an offline restore decision.
 */
export interface TrainingDocumentationSubjectDeletionMarker {
  readonly organizationId: string;
  readonly subjectId: string;
  readonly completedAt: Date;
  readonly purgeAfter: Date;
}

/**
 * OFFLINE recovery only. Source authority must be independently proven newer,
 * complete and immutable for the whole read. Target must remain isolated until
 * every relevant app owner is reconciled and separately verified.
 */
export interface TrainingDocumentationSubjectRestoreRepository {
  /** Full repeatable-read marker snapshot, including expired markers. */
  listSubjectDeletionMarkers(
    now: Date,
  ): Promise<readonly TrainingDocumentationSubjectDeletionMarker[]>;
  /** Atomic per-subject marker replay and structured history erasure. */
  reconcileSubjectDeletionMarker(
    marker: TrainingDocumentationSubjectDeletionMarker,
  ): Promise<TrainingDocumentationSubjectDeletionResult>;
}

export interface TrainingDocumentationRepository {
  listCurrentBySubjectDateRange(
    organizationId: string,
    subjectId: string,
    fromDate: string,
    toDate: string,
  ): Promise<readonly TrainingDocumentationSnapshot[]>;
  findCurrent(
    organizationId: string,
    documentationId: string,
  ): Promise<TrainingDocumentationSnapshot | undefined>;
  findCurrentBySubjectDate(
    organizationId: string,
    subjectId: string,
    sessionDate: string,
  ): Promise<TrainingDocumentationSnapshot | undefined>;
  create(
    documentation: TrainingDocumentationSnapshot,
    authenticatedIdentityId?: string,
  ): Promise<TrainingDocumentationCreateResult>;
  appendRevision(
    organizationId: string,
    documentationId: string,
    expectedRevision: number,
    revision: TrainingDocumentationRevision,
    authenticatedIdentityId?: string,
  ): Promise<TrainingDocumentationRevisionAppendResult>;
  listRevisions(
    organizationId: string,
    documentationId: string,
  ): Promise<readonly TrainingDocumentationRevision[]>;
}
