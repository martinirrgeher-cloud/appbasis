import { athleteSubjectScopeSql } from "./athlete-subject-scope-sql";
import type { AthleteScopeAssignment } from "./athlete-module-scope";
/* VL-01: isolated data persistence for VideoLab. No video bytes stored here. */
export interface VideoLabSqlClient {
  unsafe(query: string, values?: Array<string | number | boolean | null>):
    PromiseLike<readonly Record<string, unknown>[]>;
}

export interface VideoLabSplit {
  id: string;
  type: "start" | "split" | "finish";
  label: string;
  comment: string;
  videoMs: number;
  cumulativeMs: number;
  segmentMs: number;
}

export interface VideoLabDistanceResult {
  schemaId: string;
  schemaName: string;
  meters: number;
}

export const VIDEO_LAB_DISTANCE_POLICY = "single-distance-m-v1" as const;

export interface VideoLabMeasurement {
  /** Absent = legacy/no change; null = explicit removal. */
  distance?: VideoLabDistanceResult | null;
  distancePolicy?: typeof VIDEO_LAB_DISTANCE_POLICY;
  id: string;
  athleteId: string;
  disciplineId: string;
  catalogRevision: number;
  discipline: string;
  schemaId: string;
  schemaName: string;
  recordedAt: string;
  recordedSource: "metadata" | "manual" | "file" | "unknown";
  durationMs: number;
  marks: VideoLabSplit[];
  note: string;
  revisionMs: number;
}

export interface VideoLabDiscipline {
  id: string;
  name: string;
  active: boolean;
}
export interface VideoLabDistanceSchema extends VideoLabDiscipline {
  disciplineIds: string[];
}
export interface VideoLabSchema extends VideoLabDistanceSchema {
  labels: string[];
}
export interface VideoLabCatalogDraft {
  disciplines: VideoLabDiscipline[];
  schemas: VideoLabSchema[];
  distanceSchemas?: VideoLabDistanceSchema[];
}
export interface VideoLabCatalog extends VideoLabCatalogDraft {
  revision: number;
}
export interface VideoLabGrant {
  organizationId: string;
  identityId: string;
}

export class VideoLabMeasurementDeletedError extends Error {}

export class VideoLabValidationError extends Error {
  constructor(public readonly code: string) { super(code); }
}

const idPattern = /^[a-zA-Z0-9_-]{1,120}$/;
const acceptedSource = new Set(["metadata", "manual", "file", "unknown"]);
const validInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max;
const cleanText = (n: unknown, max: number): n is string =>
  typeof n === "string" && n.trim() === n && n.length <= max;

function record(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new VideoLabValidationError("INVALID_CATALOG");
  return raw as Record<string, unknown>;
}
function catalogName(raw: unknown, limit: number): raw is string {
  return cleanText(raw, limit) && raw.length > 0 && !/[\u0000-\u001f\u007f]/.test(raw);
}
function catalogItem(raw: unknown): VideoLabDiscipline {
  const x = record(raw);
  if (typeof x.id !== "string" || !idPattern.test(x.id) ||
      !catalogName(x.name,100) || typeof x.active !== "boolean")
    throw new VideoLabValidationError("INVALID_CATALOG_ITEM");
  return { id:x.id, name:x.name, active:x.active };
}
function uniqueCatalogItems(items: VideoLabDiscipline[]): void {
  if (new Set(items.map(x=>x.id)).size!==items.length ||
      new Set(items.map(x=>x.name.normalize("NFC").toLocaleLowerCase("de-AT"))).size!==items.length)
    throw new VideoLabValidationError("DUPLICATE_CATALOG_ITEM");
}
export function parseVideoLabCatalog(raw: unknown): VideoLabCatalogDraft {
  const x=record(raw);
  if (!Array.isArray(x.disciplines) || !Array.isArray(x.schemas) ||
      x.disciplines.length>250 || x.schemas.length>250)
    throw new VideoLabValidationError("INVALID_CATALOG");
  const disciplines=x.disciplines.map(catalogItem);
  uniqueCatalogItems(disciplines);
  const knownIds=new Set(disciplines.map(d=>d.id));
  const schemas=x.schemas.map(rawSchema=>{
    const s=record(rawSchema);
    const item=catalogItem(s);
    if (!Array.isArray(s.disciplineIds) || !Array.isArray(s.labels) ||
        s.disciplineIds.length>250 || s.labels.length>98 ||
        s.disciplineIds.some(id=>typeof id!=="string" || !knownIds.has(id)) ||
        new Set(s.disciplineIds).size!==s.disciplineIds.length ||
        s.labels.some(label=>!catalogName(label,70)))
      throw new VideoLabValidationError("INVALID_SCHEMA");
    return {...item,disciplineIds:s.disciplineIds as string[],labels:s.labels as string[]};
  });
  uniqueCatalogItems(schemas);
  if (x.distanceSchemas === undefined) return {disciplines,schemas};
  if (!Array.isArray(x.distanceSchemas) || x.distanceSchemas.length > 250)
    throw new VideoLabValidationError("INVALID_DISTANCE_SCHEMAS");
  const distanceSchemas=x.distanceSchemas.map(rawSchema=>{
    const s=record(rawSchema),item=catalogItem(s);
    if(!Array.isArray(s.disciplineIds)||s.disciplineIds.length>250||
       s.disciplineIds.some(id=>typeof id!=="string"||!knownIds.has(id))||
       new Set(s.disciplineIds).size!==s.disciplineIds.length)
      throw new VideoLabValidationError("INVALID_DISTANCE_SCHEMA");
    return {...item,disciplineIds:s.disciplineIds as string[]};
  });
  uniqueCatalogItems(distanceSchemas);
  return {disciplines,schemas,distanceSchemas};
}
export function parseVideoLabMeasurement(raw: unknown): VideoLabMeasurement {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new VideoLabValidationError("INVALID_RESULT");
  const x = raw as Record<string, unknown>;
  if (typeof x.id !== "string" || !idPattern.test(x.id) ||
      typeof x.athleteId !== "string" || x.athleteId.length < 1 || x.athleteId.length > 200 || x.athleteId.trim() !== x.athleteId || /[\u0000-\u001f]/.test(x.athleteId) ||
      typeof x.disciplineId !== "string" || !idPattern.test(x.disciplineId) ||
      !validInt(x.catalogRevision,1,2147483647) ||
      !cleanText(x.discipline, 100) || x.discipline.length < 1 ||
      typeof x.schemaId !== "string" || !idPattern.test(x.schemaId) ||
      !cleanText(x.schemaName, 100) || x.schemaName.length < 1 ||
      !cleanText(x.note, 1000) ||
      !acceptedSource.has(String(x.recordedSource)) ||
      typeof x.recordedAt !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x.recordedAt) ||
      !Number.isFinite(Date.parse(x.recordedAt)) ||
      !validInt(x.durationMs, 0, 86400000) ||
      !validInt(x.revisionMs, 1, 9999999999999) ||
      !Array.isArray(x.marks) || x.marks.length < 2 || x.marks.length > 100)
    throw new VideoLabValidationError("INVALID_RESULT");

  const distancePresent=Object.prototype.hasOwnProperty.call(x,"distance");
  if(distancePresent !== (x.distancePolicy===VIDEO_LAB_DISTANCE_POLICY) ||
     (!distancePresent && x.distancePolicy!==undefined))
    throw new VideoLabValidationError("INVALID_DISTANCE_POLICY");
  if(distancePresent&&x.distance!==null){
    const d=record(x.distance);
    if(Object.keys(d).sort().join(",")!=="meters,schemaId,schemaName"||
       typeof d.schemaId!=="string"||!idPattern.test(d.schemaId)||
       !catalogName(d.schemaName,100)||typeof d.meters!=="number"||
       !Number.isFinite(d.meters)||d.meters<=0||d.meters>100000)
      throw new VideoLabValidationError("INVALID_DISTANCE_RESULT");
  }

  const marks: VideoLabSplit[] = [];
  let previousVideo = -1;
  let previousCumulative = -1;
  const ids = new Set<string>();
  for (const [i, mark] of x.marks.entries()) {
    if (mark === null || typeof mark !== "object" || Array.isArray(mark))
      throw new VideoLabValidationError("INVALID_MARK");
    const m = mark as Record<string, unknown>;
    if (typeof m.id !== "string" || !idPattern.test(m.id) || ids.has(m.id) ||
        !cleanText(m.label, 70) || m.label.length < 1 ||
        !cleanText(m.comment, 180) ||
        !validInt(m.videoMs, 0, 86400000) ||
        !validInt(m.cumulativeMs, 0, 86400000) ||
        !validInt(m.segmentMs, 0, 86400000) ||
        (i === 0 && (m.type !== "start" || m.cumulativeMs !== 0 || m.segmentMs !== 0)) ||
        (i > 0 && m.type !== (i === x.marks.length - 1 ? "finish" : "split")) ||
        (i > 0 && (m.videoMs <= previousVideo || m.cumulativeMs < previousCumulative)) ||
        (i > 0 && m.segmentMs !== m.cumulativeMs - previousCumulative))
      throw new VideoLabValidationError("INVALID_MARK");
    ids.add(m.id);
    marks.push(m as unknown as VideoLabSplit);
    previousVideo = m.videoMs;
    previousCumulative = m.cumulativeMs;
  }
  if (previousCumulative !== x.durationMs)
    throw new VideoLabValidationError("INVALID_DURATION");
  return x as unknown as VideoLabMeasurement;
}

async function hashToken(token: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, "0")).join("");
}

export class PostgresUlcVideoLabRepository {
  constructor(private readonly sql: VideoLabSqlClient) {}

  async issueGrant(organizationId: string, identityId: string): Promise<{ token: string; expiresAt: string } | null> {
    // Bound expired grant storage without introducing another cron workflow.
    await this.sql.unsafe("DELETE FROM ulc_linz_video_sync_grant WHERE expires_at <= now()");
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = [...bytes].map(n => n.toString(16).padStart(2, "0")).join("");
    const digest = await hashToken(token);
    const expiresAt = new Date(Date.now() + 24 * 3600000).toISOString();
    // The current account and active membership must still be eligible at
    // grant creation, not only at the preceding first-party HTTP authorization.
    const rows = await this.sql.unsafe(
      `INSERT INTO ulc_linz_video_sync_grant(token_hash,organization_id,identity_id,expires_at,created_at)
       SELECT $1,m.organization_id,m.identity_id,$4::timestamptz,clock_timestamp()
       FROM ulc_linz_membership m
       JOIN "user" u ON u.id=m.identity_id
       JOIN appbasis_identity_security_state s ON s.identity_id=u.id
       WHERE m.organization_id=$2 AND m.identity_id=$3 AND m.active=true AND m.ended_at IS NULL
         AND COALESCE(u.banned,false)=false AND s.disabled_at IS NULL AND s.must_change_password=false
       RETURNING token_hash`,
      [digest, organizationId, identityId, expiresAt],
    );
    return rows.length === 1 ? { token, expiresAt } : null;
  }

  async authorize(token: string): Promise<VideoLabGrant | null> {
    if (!/^[0-9a-f]{64}$/.test(token)) return null;
    const digest = await hashToken(token);
    const rows = await this.sql.unsafe(
      // Administrative block/unblock and password reset/change update the
      // account/security timestamps. A grant predating any such change is
      // permanently invalid, even after the account becomes usable again.
      // Better Auth stores its timestamp-without-time-zone columns in UTC.
      `SELECT g.organization_id,g.identity_id
       FROM ulc_linz_video_sync_grant g
       JOIN ulc_linz_membership m ON m.organization_id=g.organization_id AND m.identity_id=g.identity_id
       JOIN "user" u ON u.id=g.identity_id
       JOIN appbasis_identity_security_state s ON s.identity_id=u.id
       WHERE g.token_hash=$1 AND g.expires_at>now()
         AND m.active=true AND m.ended_at IS NULL
         AND COALESCE(u.banned,false)=false AND s.disabled_at IS NULL AND s.must_change_password=false
         AND g.created_at > m.updated_at
         AND g.created_at > (u.updated_at AT TIME ZONE 'UTC')
         AND g.created_at > (s.updated_at AT TIME ZONE 'UTC')
       LIMIT 1`,
      [digest],
    );
    const row = rows[0];
    if (!row) return null;
    return { organizationId: String(row.organization_id), identityId: String(row.identity_id) };
  }

  async revoke(token: string, organizationId: string): Promise<void> {
    if (!/^[0-9a-f]{64}$/.test(token)) return;
    await this.sql.unsafe(
      "DELETE FROM ulc_linz_video_sync_grant WHERE token_hash=$1 AND organization_id=$2",
      [await hashToken(token), organizationId],
    );
  }

  /** ULC-owned preference; absence is disabled. Never mutate the reusable athlete module. */
  async selectionAvailable():Promise<boolean>{
    const rows=await this.sql.unsafe("SELECT to_regclass('public.ulc_linz_video_athlete_selection') IS NOT NULL AS ready");
    return rows[0]?.ready===true;
  }

  async athleteSelection(organizationId:string,athleteId:string):Promise<boolean|null>{
    const rows=await this.sql.unsafe(
      "SELECT COALESCE(v.enabled,false) AS enabled FROM appbasis_athlete a LEFT JOIN ulc_linz_video_athlete_selection v ON v.organization_id=a.organization_id AND v.athlete_id=a.id WHERE a.organization_id=$1 AND a.id=$2 AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id)",
      [organizationId,athleteId],
    );
    return rows.length===1 ? rows[0]?.enabled===true : null;
  }

  async setAthleteSelection(organizationId:string,athleteId:string,enabled:boolean,expectedEnabled:boolean):Promise<boolean>{
    try{
    const rows=await this.sql.unsafe(
      "INSERT INTO ulc_linz_video_athlete_selection(organization_id,athlete_id,enabled) SELECT a.organization_id,a.id,$3 FROM appbasis_athlete a LEFT JOIN ulc_linz_video_athlete_selection v ON v.organization_id=a.organization_id AND v.athlete_id=a.id WHERE a.organization_id=$1 AND a.id=$2 AND a.is_active=true AND COALESCE(v.enabled,false)=$4 AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) ON CONFLICT(organization_id,athlete_id) DO UPDATE SET enabled=EXCLUDED.enabled WHERE ulc_linz_video_athlete_selection.enabled=$4 RETURNING athlete_id",
      [organizationId,athleteId,enabled,expectedEnabled],
    );
    return rows.length===1;
    }catch(error){
      const e=error as {code?:string;message?:string};
      if(e.code==="23514" && (e.message==="VideoLab selection blocked by deletion marker." || e.message==="VideoLab selection athlete not active in organization."))return false;
      throw error;
    }
  }

  async listAthletes(organizationId: string): Promise<readonly Record<string, unknown>[]> {
    return await this.sql.unsafe(
      "SELECT a.id, a.first_name AS \"firstName\", a.last_name AS \"lastName\" FROM appbasis_athlete a WHERE a.organization_id=$1 AND a.is_active=true AND EXISTS (SELECT 1 FROM ulc_linz_video_athlete_selection v WHERE v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled) AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) ORDER BY a.last_name,a.first_name,a.id",
      [organizationId],
    );
  }

  /** Athlete-only path. Requires a transaction-bound, authorized scope assignment.
   * Never call the legacy organization-wide method for athlete requests. */
  async listAthletesScoped(organizationId: string, assignment: AthleteScopeAssignment): Promise<readonly Record<string, unknown>[]> {
    const scope = athleteSubjectScopeSql(assignment, "videolab", organizationId, 2);
    return await this.sql.unsafe(
      `SELECT a.id, a.first_name AS "firstName", a.last_name AS "lastName" FROM appbasis_athlete a WHERE a.organization_id=$1 AND a.is_active=true AND EXISTS (SELECT 1 FROM ulc_linz_video_athlete_selection v WHERE v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled) AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) AND ${scope.predicate} ORDER BY a.last_name,a.first_name,a.id`,
      [organizationId, ...scope.parameters],
    );
  }

  async distanceAvailable():Promise<boolean>{
    const rows=await this.sql.unsafe(`SELECT
      EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('public.ulc_linz_video_measurement') AND a.attname='distance_result' AND a.atttypid='jsonb'::regtype AND a.attnum>0 AND NOT a.attisdropped AND NOT a.attnotnull)
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_measurement') AND c.conname='ulc_video_distance_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(distance_resultISNULLOR(jsonb_typeof(distance_result)=''object''::textANDdistance_result?&ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text]AND(distance_result-ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text])=''{}''::jsonbANDjsonb_typeof(distance_result->''schemaId''::text)=''string''::textAND(distance_result->>''schemaId''::text)~''^[a-zA-Z0-9_-]{1,120}$''::textANDjsonb_typeof(distance_result->''schemaName''::text)=''string''::textANDlength(btrim(distance_result->>''schemaName''::text))>=1ANDlength(btrim(distance_result->>''schemaName''::text))<=100ANDCASEWHENjsonb_typeof(distance_result->''meters''::text)=''number''::textTHEN((distance_result->>''meters''::text)::numeric)>0::numericAND((distance_result->>''meters''::text)::numeric)<=100000::numericELSEfalseEND)ISTRUE)')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_catalog') AND c.conname='ulc_video_distance_catalog_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(NOTcatalog?''distanceSchemas''::textOR(jsonb_typeof(catalog->''distanceSchemas''::text)=''array''::textANDjsonb_array_length(catalog->''distanceSchemas''::text)<=250)ISTRUE)')
      AND (SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND NOT f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'] AND NOT has_function_privilege('public',f.oid,'EXECUTE') AND ((t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND t.tgname='ulc_video_distance_fence' AND t.tgtype=23 AND f.oid=to_regprocedure('public.ulc_video_distance_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='1c16cd1c8c354f75c0cdf12038b9f47e7e8f8bcf1e5f995ffe82cdb6393b26b7') OR (t.tgrelid=to_regclass('public.ulc_linz_video_catalog') AND t.tgname='ulc_video_distance_catalog_fence' AND t.tgtype=7 AND f.oid=to_regprocedure('public.ulc_video_distance_catalog_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='7e3b5913d0c4112b3761393b2018ddd789aa1b5a2474325d05d58a033fd62dd2')))=2 AS ready`);
    return rows[0]?.ready===true;
  }

  async listCatalog(organizationId: string): Promise<VideoLabCatalog> {
    const rows=await this.sql.unsafe(
      "SELECT revision,catalog FROM ulc_linz_video_catalog WHERE organization_id=$1 ORDER BY revision DESC LIMIT 1",
      [organizationId],
    );
    const row=rows[0];
    if(!row)return {revision:0,disciplines:[],schemas:[]};
    const revision=Number(row.revision);
    if(!validInt(revision,1,2147483647))throw new VideoLabValidationError("INVALID_CATALOG_REVISION");
    return {...parseVideoLabCatalog(row.catalog),revision};
  }

  async saveCatalog(organizationId: string, expectedRevision: number, draft: VideoLabCatalogDraft): Promise<VideoLabCatalog|null> {
    if(!validInt(expectedRevision,0,2147483646))
      throw new VideoLabValidationError("INVALID_CATALOG_REVISION");
    const catalog=parseVideoLabCatalog(draft);
    if(catalog.distanceSchemas!==undefined&&!(await this.distanceAvailable()))
      throw new VideoLabValidationError("DISTANCE_MIGRATION_REQUIRED");
    try{
      const rows=await this.sql.unsafe(
        "INSERT INTO ulc_linz_video_catalog(organization_id,revision,catalog) SELECT $1,$2::integer+1,$3::jsonb WHERE $2::integer=COALESCE((SELECT max(revision) FROM ulc_linz_video_catalog WHERE organization_id=$1),0) ON CONFLICT(organization_id,revision) DO NOTHING RETURNING revision,catalog",
        [organizationId,expectedRevision,JSON.stringify(catalog)],
      );
      return rows.length?{...parseVideoLabCatalog(rows[0]?.catalog??catalog),revision:expectedRevision+1}:null;
    }catch(error){
      const e=error as {code?:string;message?:string};
      if(e.code==="23514"&&e.message==="VideoLab distance catalog associations invalid.")
        throw new VideoLabValidationError("INVALID_DISTANCE_SCHEMA");
      throw error;
    }
  }

  async save(organizationId: string, input: VideoLabMeasurement): Promise<boolean> {
    const withDistance=input.distancePolicy===VIDEO_LAB_DISTANCE_POLICY;
    if(withDistance){
      parseVideoLabMeasurement(input);
      if(!(await this.distanceAvailable()))throw new VideoLabValidationError("DISTANCE_MIGRATION_REQUIRED");
    }
    // Athlete ownership is checked inside the INSERT, not trusted from the caller.
    // Missing migration cannot silently enable an unprotected new write.
    try {
    const rows = await this.sql.unsafe(
      withDistance ? "INSERT INTO ulc_linz_video_measurement (id,organization_id,athlete_id,discipline_id,catalog_revision,discipline,schema_id,schema_name,recorded_at,recorded_source,duration_ms,split_marks,note,client_revision_ms,distance_result) SELECT $1,$2,a.id,$13,$14,$4,$5,$6,$7::timestamptz,$8,$9,$10::jsonb,$11,$12,$15::jsonb FROM appbasis_athlete a WHERE a.id=$3 AND a.organization_id=$2 AND a.is_active=true AND EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND NOT t.tgisinternal AND t.tgname='ulc_linz_video_measurement_z_statistics_fence' AND t.tgenabled IN ('O','A') AND t.tgfoid=to_regprocedure('public.ulc_linz_video_statistic_write_fence()')) AND EXISTS (SELECT 1 FROM ulc_linz_video_athlete_selection v WHERE v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled) AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) AND EXISTS (SELECT 1 FROM ulc_linz_video_catalog c CROSS JOIN LATERAL jsonb_array_elements(c.catalog->'disciplines') AS d(item) CROSS JOIN LATERAL jsonb_array_elements(c.catalog->'schemas') AS s(item) WHERE c.organization_id=$2 AND c.revision=$14 AND d.item->>'id'=$13 AND d.item->>'name'=$4 AND d.item->'active'='true'::jsonb AND s.item->>'id'=$5 AND s.item->>'name'=$6 AND s.item->'active'='true'::jsonb AND (jsonb_array_length(s.item->'disciplineIds')=0 OR s.item->'disciplineIds' ? $13)) AND ($15::jsonb IS NULL OR EXISTS (SELECT 1 FROM ulc_linz_video_catalog dc CROSS JOIN LATERAL jsonb_array_elements(COALESCE(dc.catalog->'distanceSchemas','[]'::jsonb)) ds(item) WHERE dc.organization_id=$2 AND dc.revision=$14 AND ds.item->>'id'=($15::jsonb->>'schemaId') AND ds.item->>'name'=($15::jsonb->>'schemaName') AND ds.item->'active'='true'::jsonb AND (jsonb_array_length(ds.item->'disciplineIds')=0 OR ds.item->'disciplineIds' ? $13))) ON CONFLICT(id) DO UPDATE SET athlete_id=EXCLUDED.athlete_id,discipline_id=EXCLUDED.discipline_id,catalog_revision=EXCLUDED.catalog_revision,discipline=EXCLUDED.discipline,schema_id=EXCLUDED.schema_id,schema_name=EXCLUDED.schema_name,recorded_at=EXCLUDED.recorded_at,recorded_source=EXCLUDED.recorded_source,duration_ms=EXCLUDED.duration_ms,split_marks=EXCLUDED.split_marks,note=EXCLUDED.note,client_revision_ms=EXCLUDED.client_revision_ms,distance_result=EXCLUDED.distance_result,updated_at=now() WHERE ulc_linz_video_measurement.organization_id=EXCLUDED.organization_id AND ulc_linz_video_measurement.client_revision_ms <= EXCLUDED.client_revision_ms RETURNING id" :
      "INSERT INTO ulc_linz_video_measurement (id,organization_id,athlete_id,discipline_id,catalog_revision,discipline,schema_id,schema_name,recorded_at,recorded_source,duration_ms,split_marks,note,client_revision_ms) SELECT $1,$2,a.id,$13,$14,$4,$5,$6,$7::timestamptz,$8,$9,$10::jsonb,$11,$12 FROM appbasis_athlete a WHERE a.id=$3 AND a.organization_id=$2 AND a.is_active=true AND EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND NOT t.tgisinternal AND t.tgname='ulc_linz_video_measurement_z_statistics_fence' AND t.tgenabled IN ('O','A') AND t.tgfoid=to_regprocedure('public.ulc_linz_video_statistic_write_fence()')) AND EXISTS (SELECT 1 FROM ulc_linz_video_athlete_selection v WHERE v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled) AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) AND EXISTS (SELECT 1 FROM ulc_linz_video_catalog c CROSS JOIN LATERAL jsonb_array_elements(c.catalog->'disciplines') AS d(item) CROSS JOIN LATERAL jsonb_array_elements(c.catalog->'schemas') AS s(item) WHERE c.organization_id=$2 AND c.revision=$14 AND d.item->>'id'=$13 AND d.item->>'name'=$4 AND d.item->'active'='true'::jsonb AND s.item->>'id'=$5 AND s.item->>'name'=$6 AND s.item->'active'='true'::jsonb AND (jsonb_array_length(s.item->'disciplineIds')=0 OR s.item->'disciplineIds' ? $13)) ON CONFLICT(id) DO UPDATE SET athlete_id=EXCLUDED.athlete_id,discipline_id=EXCLUDED.discipline_id,catalog_revision=EXCLUDED.catalog_revision,discipline=EXCLUDED.discipline,schema_id=EXCLUDED.schema_id,schema_name=EXCLUDED.schema_name,recorded_at=EXCLUDED.recorded_at,recorded_source=EXCLUDED.recorded_source,duration_ms=EXCLUDED.duration_ms,split_marks=EXCLUDED.split_marks,note=EXCLUDED.note,client_revision_ms=EXCLUDED.client_revision_ms,updated_at=now() WHERE ulc_linz_video_measurement.organization_id=EXCLUDED.organization_id AND ulc_linz_video_measurement.client_revision_ms <= EXCLUDED.client_revision_ms RETURNING id",
      [input.id,organizationId,input.athleteId,input.discipline,input.schemaId,input.schemaName,input.recordedAt,input.recordedSource,input.durationMs,JSON.stringify(input.marks),input.note,input.revisionMs,input.disciplineId,input.catalogRevision,...(withDistance?[input.distance===null?null:JSON.stringify(input.distance)]:[])],
    );
    return rows.length > 0;
    } catch (error) {
      const e = error as { code?: string; message?: string };
      if (e.code === "23514" && e.message === "VideoLab distance catalog mismatch.") return false;
      if (e.code === "23514" && e.message === "VideoLab measurement permanently deleted.")
        throw new VideoLabMeasurementDeletedError(e.message);
      throw error;
    }
  }

  async removePermanently(organizationId: string, id: string): Promise<void> {
    const rows = await this.sql.unsafe(
      "SELECT public.ulc_linz_video_statistic_delete($1,$2) AS deleted",
      [organizationId,id],
    );
    if (rows[0]?.deleted !== true) throw new Error("VideoLab central deletion not confirmed.");
  }

  // External unpublish remains reversible; central statistics deletion is permanent.
  async remove(organizationId: string, id: string): Promise<void> {
    await this.sql.unsafe(
      "DELETE FROM ulc_linz_video_measurement WHERE organization_id=$1 AND id=$2",
      [organizationId,id],
    );
  }

  async list(organizationId: string, from: string, to: string): Promise<readonly Record<string, unknown>[]> {
    return await this.sql.unsafe(
      "SELECT m.id,m.athlete_id AS \"athleteId\",a.first_name AS \"firstName\",a.last_name AS \"lastName\",m.discipline_id AS \"disciplineId\",m.catalog_revision AS \"catalogRevision\",m.discipline,m.schema_id AS \"schemaId\",m.schema_name AS \"schemaName\",m.recorded_at AS \"recordedAt\",m.recorded_source AS \"recordedSource\",m.duration_ms AS \"durationMs\",m.split_marks AS marks,to_jsonb(m)->\'distance_result\' AS distance,m.note,m.updated_at AS \"updatedAt\" FROM ulc_linz_video_measurement m JOIN appbasis_athlete a ON a.id=m.athlete_id AND a.organization_id=m.organization_id WHERE m.organization_id=$1 AND m.recorded_at >= $2::timestamptz AND m.recorded_at < ($3::date + interval '1 day') AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=m.organization_id AND d.entity_type='athlete' AND d.entity_id=m.athlete_id) ORDER BY m.recorded_at DESC,m.id LIMIT 2000",
      [organizationId,from,to],
    );
  }
  /** Athlete-only statistics read, applied before ordering and LIMIT. */
  async listStatisticsScoped(organizationId: string, from: string, to: string, assignment: AthleteScopeAssignment): Promise<readonly Record<string, unknown>[]> {
    const scope = athleteSubjectScopeSql(assignment, "videolab_statistics", organizationId, 4);
    return await this.sql.unsafe(
      `SELECT m.id,m.athlete_id AS "athleteId",a.first_name AS "firstName",a.last_name AS "lastName",m.discipline_id AS "disciplineId",m.catalog_revision AS "catalogRevision",m.discipline,m.schema_id AS "schemaId",m.schema_name AS "schemaName",m.recorded_at AS "recordedAt",m.recorded_source AS "recordedSource",m.duration_ms AS "durationMs",m.split_marks AS marks,to_jsonb(m)->'distance_result' AS distance,m.note,m.updated_at AS "updatedAt" FROM ulc_linz_video_measurement m JOIN appbasis_athlete a ON a.id=m.athlete_id AND a.organization_id=m.organization_id WHERE m.organization_id=$1 AND m.recorded_at >= $2::timestamptz AND m.recorded_at < ($3::date + interval '1 day') AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=m.organization_id AND d.entity_type='athlete' AND d.entity_id=m.athlete_id) AND EXISTS (SELECT 1 FROM ulc_linz_video_athlete_selection v WHERE v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled) AND ${scope.predicate} ORDER BY m.recorded_at DESC,m.id LIMIT 2000`,
      [organizationId, from, to, ...scope.parameters],
    );
  }

}
