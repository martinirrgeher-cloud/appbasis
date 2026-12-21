/** AP15 transaction primitives. No caller-supplied actor or tenant is accepted
 * from a request body: the HTTP layer must derive both from the authorized session.
 * The callback must use the supplied transaction for all canonical mutations.
 */
type SqlValue = string | number | boolean | null;
export interface Ap15Transaction {
  unsafe(query: string, values?: SqlValue[]): PromiseLike<readonly Record<string, unknown>[]>;
}
export interface Ap15Sql extends Ap15Transaction {
  begin<T>(fn: (tx: Ap15Transaction) => Promise<T>): PromiseLike<T>;
}
export type Ap15ValueKind = "category" | "subcategory" | "material" | "parameter" | "discipline" | "interval" | "distance";
export type Ap15DecisionStatus = "confirmed" | "renamed" | "merged" | "rejected";
export type Ap15PersonKind = "athlete" | "trainer";
export interface Ap15Actor {
  organizationId: string;
  identityId: string;
}
export interface Ap15ValueRef {
  kind: Ap15ValueKind;
  id: string;
  revision: number;
}
export interface Ap15Pending {
  kind: Ap15ValueKind;
  id: string;
  createdRevision: number;
  createdBy: string | null;
  createdAt: string;
}
export class Ap15ReviewConflict extends Error {
  constructor(public readonly code: string) { super(code); }
}

const kinds: readonly Ap15ValueKind[] = ["category","subcategory","material","parameter","discipline","interval","distance"];
const statuses: readonly Ap15DecisionStatus[] = ["confirmed","renamed","merged","rejected"];
function id(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > 200 ||
      value.trim() !== value || /[\u0000-\u001f\u007f]/.test(value))
    throw new Ap15ReviewConflict("AP15_INVALID_IDENTIFIER");
  return value;
}
function revision(value: unknown): number {
  const x = typeof value === "string" && /^[0-9]+$/.test(value) ? Number(value) : value;
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 1 || x > 2147483647)
    throw new Ap15ReviewConflict("AP15_INVALID_REVISION");
  return x;
}
function kind(value: unknown): Ap15ValueKind {
  if (!kinds.includes(value as Ap15ValueKind)) throw new Ap15ReviewConflict("AP15_INVALID_KIND");
  return value as Ap15ValueKind;
}
function pending(row: Record<string, unknown>): Ap15Pending {
  const date = row.created_at instanceof Date ? row.created_at : new Date(String(row.created_at));
  if (!Number.isFinite(date.getTime())) throw new Ap15ReviewConflict("AP15_INVALID_TIMESTAMP");
  return {
    kind: kind(row.value_kind), id: id(row.value_id), createdRevision: revision(row.created_revision),
    createdBy: row.created_by===null?null:id(row.created_by), createdAt: date.toISOString(),
  };
}

export class PostgresAp15Review {
  constructor(private readonly sql: Ap15Sql) {}

  /** Add the real value and its pending review in the same commit, or neither. */
  propose<T>(
    actor: Ap15Actor, create: (tx: Ap15Transaction) => Promise<{ref: Ap15ValueRef; value: T}>,
  ): PromiseLike<T> {
    const org = id(actor.organizationId), identity = id(actor.identityId);
    return this.sql.begin(async tx => {
      const result = await create(tx);
      const ref = result.ref;
      const rows = await tx.unsafe(
        "INSERT INTO public.ulc_linz_masterdata_review(organization_id,value_kind,value_id,created_by,created_revision) VALUES($1,$2,$3,$4,$5) RETURNING value_id",
        [org,kind(ref.kind),id(ref.id),identity,revision(ref.revision)],
      );
      if (rows.length !== 1) throw new Ap15ReviewConflict("AP15_PROPOSAL_EVENT_NOT_WRITTEN");
      return result.value;
    });
  }

  /** For the admin HTTP route only. No status mutation without a canonical
   * revision check and appropriate mutation in the supplied callback.
   */
  resolve<T>(
    actor: Ap15Actor,
    ref: {kind: Ap15ValueKind; id: string; createdRevision: number},
    status: Ap15DecisionStatus,
    authorize: (tx: Ap15Transaction) => Promise<void>,
    apply: (tx: Ap15Transaction, review: Ap15Pending) => Promise<{revision: number; targetId?: string; value: T}>,
  ): PromiseLike<T> {
    const org = id(actor.organizationId), identity = id(actor.identityId);
    const valueKind = kind(ref.kind), valueId = id(ref.id), expected = revision(ref.createdRevision);
    if (!statuses.includes(status)) throw new Ap15ReviewConflict("AP15_INVALID_STATUS");
    return this.sql.begin(async tx => {
      await authorize(tx);
      const rows = await tx.unsafe(
        "SELECT value_kind,value_id,created_revision,created_by,created_at FROM public.ulc_linz_masterdata_review WHERE organization_id=$1 AND value_kind=$2 AND value_id=$3 AND created_revision=$4 AND status='pending' FOR UPDATE",
        [org,valueKind,valueId,expected],
      );
      const row = rows[0];
      if (rows.length !== 1 || !row) throw new Ap15ReviewConflict("AP15_REVIEW_CONFLICT");
      const result = await apply(tx,pending(row));
      const latest = revision(result.revision);
      const target = result.targetId === undefined ? null : id(result.targetId);
      if (latest < expected || (status === "merged") !== (target !== null) || target === valueId)
        throw new Ap15ReviewConflict("AP15_INVALID_REVIEW_RESULT");
      const updated = await tx.unsafe(
        "UPDATE public.ulc_linz_masterdata_review SET status=$5,reviewed_by=$6,reviewed_at=now(),reviewed_revision=$7,target_value_id=$8 WHERE organization_id=$1 AND value_kind=$2 AND value_id=$3 AND created_revision=$4 AND status='pending' RETURNING value_id",
        [org,valueKind,valueId,expected,status,identity,latest,target],
      );
      if (updated.length !== 1) throw new Ap15ReviewConflict("AP15_REVIEW_CONFLICT");
      return result.value;
    });
  }

  /** Record an actual person creation in the same transaction, not a second
   * unaudited HTTP call. Existing person records are never backfilled.
   */
  personCreated<T>(
    actor: Ap15Actor, personKind: Ap15PersonKind,
    create: (tx: Ap15Transaction) => Promise<{id: string; value: T}>,
  ): PromiseLike<T> {
    const org = id(actor.organizationId), identity = id(actor.identityId);
    if (personKind !== "athlete" && personKind !== "trainer")
      throw new Ap15ReviewConflict("AP15_INVALID_PERSON_KIND");
    return this.sql.begin(async tx => {
      const result = await create(tx);
      const rows = await tx.unsafe(
        "INSERT INTO public.ulc_linz_person_created_event(organization_id,person_kind,person_id,created_by,athlete_id,trainer_id) VALUES($1,$2,$3,$4,CASE WHEN $2='athlete' THEN $3 ELSE NULL END,CASE WHEN $2='trainer' THEN $3 ELSE NULL END) RETURNING person_id",
        [org,personKind,id(result.id),identity],
      );
      if (rows.length !== 1) throw new Ap15ReviewConflict("AP15_PERSON_EVENT_NOT_WRITTEN");
      return result.value;
    });
  }

  async listPending(organizationId: string, limit = 100): Promise<Ap15Pending[]> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 250)
      throw new Ap15ReviewConflict("AP15_INVALID_LIMIT");
    const rows = await this.sql.unsafe(
      "SELECT value_kind,value_id,created_revision,created_by,created_at FROM public.ulc_linz_masterdata_review WHERE organization_id=$1 AND status='pending' ORDER BY created_at,value_kind,value_id LIMIT $2",
      [id(organizationId),limit],
    );
    return rows.map(pending);
  }
}


/** Compatibility path for existing person-create transactions; neither
 * event table is assumed present on V25. Partial V26 is rejected. */
export async function ap15PersonEventsReady(tx:Ap15Transaction):Promise<boolean>{
  const tables=await tx.unsafe("SELECT to_regclass('public.ulc_linz_masterdata_review') IS NOT NULL AS review, to_regclass('public.ulc_linz_person_created_event') IS NOT NULL AS person");
  if(tables.length!==1)throw new Ap15ReviewConflict("AP15_SCHEMA_UNKNOWN");
  if(tables[0]?.review===false&&tables[0]?.person===false)return false;
  if(tables[0]?.review!==true||tables[0]?.person!==true)throw new Ap15ReviewConflict("AP15_SCHEMA_INCOMPLETE");
  return true;
}
export async function recordAp15PersonCreation(tx:Ap15Transaction,actor:Ap15Actor,personKind:Ap15PersonKind,personId:string):Promise<void>{
  if(!(await ap15PersonEventsReady(tx)))return;
  if(personKind!=="athlete"&&personKind!=="trainer")throw new Ap15ReviewConflict("AP15_INVALID_PERSON_KIND");
  const rows=await tx.unsafe(
    "INSERT INTO public.ulc_linz_person_created_event(organization_id,person_kind,person_id,created_by,athlete_id,trainer_id) VALUES($1,$2,$3,$4,CASE WHEN $2='athlete' THEN $3 ELSE NULL END,CASE WHEN $2='trainer' THEN $3 ELSE NULL END) RETURNING person_id",
    [id(actor.organizationId),personKind,id(personId),id(actor.identityId)]);
  if(rows.length!==1)throw new Ap15ReviewConflict("AP15_PERSON_EVENT_NOT_WRITTEN");
}
