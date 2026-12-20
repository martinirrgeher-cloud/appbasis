-- Candidate only. ULC-owned, additive, no runtime privileges or schema activation.
CREATE TABLE ulc_linz_timing_grant (
  digest text PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
  session_hash text NOT NULL UNIQUE CHECK (session_hash ~ '^[0-9a-f]{64}$'),
  identity_id text NOT NULL,
  expires_ms bigint NOT NULL CHECK (expires_ms > 0),
  context jsonb NOT NULL CHECK ((jsonb_typeof(context) = 'object'
    AND context ?& ARRAY['organizationId','partitionId','groupIds','audience','origin','issuer']
    AND context->>'audience' = 'ulc-linz:timinglab:v1'
    AND jsonb_typeof(context->'groupIds') = 'array') IS TRUE)
);

CREATE TABLE ulc_linz_timing_attempt (
  organization_id text NOT NULL,
  attempt_id text NOT NULL CHECK (attempt_id ~ '^[A-Za-z0-9_-]{1,120}$'),
  -- Null is a permanent replay barrier without notes or athlete association.
  measurement jsonb,
  PRIMARY KEY (organization_id, attempt_id),
  CHECK (measurement IS NULL OR (
    jsonb_typeof(measurement) = 'object'
    AND measurement ?& ARRAY['organizationId','id','method','source','assignment',
      'athleteId','groupId','date','disciplineId','schemaId','catalogRevision','courseMm','splits']
    AND measurement->>'organizationId' = organization_id
    AND measurement->>'id' = attempt_id
    AND measurement->>'method' = 'Lichtschranke'
    AND measurement->>'source' = 'light-gate'
    AND measurement->>'assignment' = 'athlete'
    AND jsonb_array_length(measurement->'splits') BETWEEN 1 AND 99
  ) IS TRUE)
);
CREATE INDEX ulc_linz_timing_lookup ON ulc_linz_timing_attempt
  (organization_id, (measurement->>'athleteId'), (measurement->>'date'))
  WHERE measurement IS NOT NULL;
