-- VL-01: independent VideoLab results; no historical import or video upload.
-- This forward-only migration is staged in source. Never execute without a database release.
CREATE TABLE ulc_linz_video_measurement (
  id text PRIMARY KEY NOT NULL,
  organization_id text NOT NULL,
  athlete_id text NOT NULL REFERENCES appbasis_athlete(id) ON DELETE CASCADE,
  discipline text NOT NULL,
  schema_id text NOT NULL,
  schema_name text NOT NULL,
  recorded_at timestamptz NOT NULL,
  recorded_source text NOT NULL DEFAULT 'file',
  duration_ms integer NOT NULL,
  split_marks jsonb NOT NULL,
  note text NOT NULL DEFAULT '',
  created_by_identity_id text NOT NULL,
  client_revision_ms bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ulc_video_measurement_discipline_check CHECK (length(btrim(discipline)) BETWEEN 1 AND 100),
  CONSTRAINT ulc_video_measurement_schema_check CHECK (length(schema_id) BETWEEN 1 AND 100 AND length(schema_name) BETWEEN 1 AND 100),
  CONSTRAINT ulc_video_measurement_duration_check CHECK (duration_ms BETWEEN 0 AND 86400000),
  CONSTRAINT ulc_video_measurement_marks_check CHECK (jsonb_typeof(split_marks) = 'array' AND jsonb_array_length(split_marks) BETWEEN 2 AND 100),
  CONSTRAINT ulc_video_measurement_note_check CHECK (length(note) <= 1000),
  CONSTRAINT ulc_video_measurement_source_check CHECK (recorded_source IN ('metadata','manual','file','unknown')),
  CONSTRAINT ulc_video_measurement_client_revision_check CHECK (client_revision_ms > 0)
);
--> statement-breakpoint
CREATE INDEX ulc_video_measurement_org_date_idx ON ulc_linz_video_measurement(organization_id, recorded_at DESC);
--> statement-breakpoint
CREATE INDEX ulc_video_measurement_org_athlete_idx ON ulc_linz_video_measurement(organization_id, athlete_id, recorded_at DESC);
--> statement-breakpoint
-- Bearer secrets are stored ONLY as SHA-256 digests, with short lifetimes.
CREATE TABLE ulc_linz_video_sync_grant (
  token_hash text PRIMARY KEY NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  organization_id text NOT NULL,
  identity_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX ulc_video_sync_grant_expiry_idx ON ulc_linz_video_sync_grant(expires_at);

--> statement-breakpoint
-- Deletion is immediate when the canonical athlete deletion marker is written;
-- physical athlete erasure is also covered by the FK ON DELETE CASCADE above.
CREATE OR REPLACE FUNCTION ulc_linz_video_erase_marked_athlete()
RETURNS trigger LANGUAGE plpgsql AS $erase$
BEGIN
  IF NEW.entity_type = 'athlete' THEN
    DELETE FROM ulc_linz_video_measurement
    WHERE organization_id = NEW.organization_id AND athlete_id = NEW.entity_id;
  END IF;
  RETURN NEW;
END;
$erase$;
--> statement-breakpoint
CREATE TRIGGER ulc_linz_video_delete_on_athlete_marker
AFTER INSERT ON appbasis_athletes_deletion
FOR EACH ROW EXECUTE FUNCTION ulc_linz_video_erase_marked_athlete();
