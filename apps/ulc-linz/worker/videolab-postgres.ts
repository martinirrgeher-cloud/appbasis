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

export interface VideoLabMeasurement {
  id: string;
  athleteId: string;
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

export interface VideoLabGrant {
  organizationId: string;
  identityId: string;
}

export class VideoLabValidationError extends Error {
  constructor(public readonly code: string) { super(code); }
}

const idPattern = /^[a-zA-Z0-9_-]{1,120}$/;
const acceptedSource = new Set(["metadata", "manual", "file", "unknown"]);
const validInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max;
const cleanText = (n: unknown, max: number): n is string =>
  typeof n === "string" && n.trim() === n && n.length <= max;

export function parseVideoLabMeasurement(raw: unknown): VideoLabMeasurement {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new VideoLabValidationError("INVALID_RESULT");
  const x = raw as Record<string, unknown>;
  if (typeof x.id !== "string" || !idPattern.test(x.id) ||
      typeof x.athleteId !== "string" || x.athleteId.length < 1 || x.athleteId.length > 200 || x.athleteId.trim() !== x.athleteId || /[\u0000-\u001f]/.test(x.athleteId) ||
      !cleanText(x.discipline, 100) || x.discipline.length < 1 ||
      !cleanText(x.schemaId, 100) || x.schemaId.length < 1 ||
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

  async issueGrant(organizationId: string, identityId: string): Promise<{ token: string; expiresAt: string }> {
    // Bound expired grant storage without introducing another cron workflow.
    await this.sql.unsafe("DELETE FROM ulc_linz_video_sync_grant WHERE expires_at <= now()");
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = [...bytes].map(n => n.toString(16).padStart(2, "0")).join("");
    const digest = await hashToken(token);
    const expiresAt = new Date(Date.now() + 24 * 3600000).toISOString();
    await this.sql.unsafe(
      "INSERT INTO ulc_linz_video_sync_grant(token_hash,organization_id,identity_id,expires_at) VALUES ($1,$2,$3,$4::timestamptz)",
      [digest, organizationId, identityId, expiresAt],
    );
    return { token, expiresAt };
  }

  async authorize(token: string): Promise<VideoLabGrant | null> {
    if (!/^[0-9a-f]{64}$/.test(token)) return null;
    const digest = await hashToken(token);
    const rows = await this.sql.unsafe(
      "SELECT g.organization_id, g.identity_id FROM ulc_linz_video_sync_grant g INNER JOIN ulc_linz_membership m ON m.organization_id = g.organization_id AND m.identity_id = g.identity_id AND m.active = true AND m.ended_at IS NULL WHERE g.token_hash=$1 AND g.expires_at > now() LIMIT 1",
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

  async listAthletes(organizationId: string): Promise<readonly Record<string, unknown>[]> {
    return await this.sql.unsafe(
      "SELECT a.id, a.first_name AS \"firstName\", a.last_name AS \"lastName\" FROM appbasis_athlete a WHERE a.organization_id=$1 AND a.is_active=true AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) ORDER BY a.last_name,a.first_name,a.id",
      [organizationId],
    );
  }

  async save(organizationId: string, identityId: string, input: VideoLabMeasurement): Promise<boolean> {
    // Athlete ownership is checked inside the INSERT, not trusted from the caller.
    const rows = await this.sql.unsafe(
      "INSERT INTO ulc_linz_video_measurement (id,organization_id,athlete_id,discipline,schema_id,schema_name,recorded_at,recorded_source,duration_ms,split_marks,note,created_by_identity_id,client_revision_ms) SELECT $1,$2,a.id,$4,$5,$6,$7::timestamptz,$8,$9,$10::jsonb,$11,$12,$13 FROM appbasis_athlete a WHERE a.id=$3 AND a.organization_id=$2 AND a.is_active=true AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=a.organization_id AND d.entity_type='athlete' AND d.entity_id=a.id) ON CONFLICT(id) DO UPDATE SET athlete_id=EXCLUDED.athlete_id,discipline=EXCLUDED.discipline,schema_id=EXCLUDED.schema_id,schema_name=EXCLUDED.schema_name,recorded_at=EXCLUDED.recorded_at,recorded_source=EXCLUDED.recorded_source,duration_ms=EXCLUDED.duration_ms,split_marks=EXCLUDED.split_marks,note=EXCLUDED.note,client_revision_ms=EXCLUDED.client_revision_ms,updated_at=now() WHERE ulc_linz_video_measurement.organization_id=EXCLUDED.organization_id AND ulc_linz_video_measurement.client_revision_ms <= EXCLUDED.client_revision_ms RETURNING id",
      [input.id,organizationId,input.athleteId,input.discipline,input.schemaId,input.schemaName,input.recordedAt,input.recordedSource,input.durationMs,JSON.stringify(input.marks),input.note,identityId,input.revisionMs],
    );
    return rows.length > 0;
  }

  async remove(organizationId: string, id: string): Promise<void> {
    await this.sql.unsafe(
      "DELETE FROM ulc_linz_video_measurement WHERE organization_id=$1 AND id=$2",
      [organizationId,id],
    );
  }

  async list(organizationId: string, from: string, to: string): Promise<readonly Record<string, unknown>[]> {
    return await this.sql.unsafe(
      "SELECT m.id,m.athlete_id AS \"athleteId\",a.first_name AS \"firstName\",a.last_name AS \"lastName\",m.discipline,m.schema_id AS \"schemaId\",m.schema_name AS \"schemaName\",m.recorded_at AS \"recordedAt\",m.recorded_source AS \"recordedSource\",m.duration_ms AS \"durationMs\",m.split_marks AS marks,m.note,m.updated_at AS \"updatedAt\" FROM ulc_linz_video_measurement m JOIN appbasis_athlete a ON a.id=m.athlete_id AND a.organization_id=m.organization_id WHERE m.organization_id=$1 AND m.recorded_at >= $2::timestamptz AND m.recorded_at < ($3::date + interval '1 day') AND NOT EXISTS (SELECT 1 FROM appbasis_athletes_deletion d WHERE d.organization_id=m.organization_id AND d.entity_type='athlete' AND d.entity_id=m.athlete_id) ORDER BY m.recorded_at DESC,m.id LIMIT 2000",
      [organizationId,from,to],
    );
  }
}
