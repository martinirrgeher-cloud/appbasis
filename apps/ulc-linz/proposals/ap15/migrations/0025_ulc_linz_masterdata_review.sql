-- AP15 source-only candidate; not an automatic migration.
-- Canonical option values and VideoLab catalog revisions remain authoritative.
-- No data backfill: historical actor identities cannot be inferred.
CREATE TABLE public.ulc_linz_masterdata_review (
  organization_id text NOT NULL CHECK (length(organization_id) BETWEEN 1 AND 200),
  value_kind text NOT NULL CHECK (value_kind IN (
    'category','subcategory','material','parameter','discipline','interval','distance'
  )),
  value_id text NOT NULL CHECK (length(value_id) BETWEEN 1 AND 200),
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL CHECK (created_by IS NULL OR length(created_by) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_revision integer NOT NULL CHECK (created_revision > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','renamed','merged','rejected')),
  reviewed_by text REFERENCES public."user"(id) ON DELETE SET NULL CHECK (reviewed_by IS NULL OR length(reviewed_by) BETWEEN 1 AND 200),
  reviewed_at timestamptz,
  reviewed_revision integer CHECK (reviewed_revision IS NULL OR reviewed_revision >= created_revision),
  target_value_id text CHECK (target_value_id IS NULL OR (length(target_value_id) BETWEEN 1 AND 200 AND target_value_id <> value_id)),
  PRIMARY KEY (organization_id,value_kind,value_id),
  CHECK (
    (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewed_revision IS NULL)
    OR
    (status <> 'pending' AND reviewed_at IS NOT NULL AND reviewed_revision IS NOT NULL)
  ),
  CHECK ((status = 'merged') = (target_value_id IS NOT NULL))
);
CREATE INDEX ulc_linz_masterdata_review_pending_idx
  ON public.ulc_linz_masterdata_review (organization_id,created_at,value_kind,value_id)
  WHERE status='pending';

CREATE TABLE public.ulc_linz_person_created_event (
  organization_id text NOT NULL CHECK (length(organization_id) BETWEEN 1 AND 200),
  person_kind text NOT NULL CHECK (person_kind IN ('athlete','trainer')),
  person_id text NOT NULL CHECK (length(person_id) BETWEEN 1 AND 200),
  athlete_id text REFERENCES public.appbasis_athlete(id) ON DELETE CASCADE,
  trainer_id text REFERENCES public.appbasis_trainer(id) ON DELETE CASCADE,
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL CHECK (created_by IS NULL OR length(created_by) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- No name, contact or group-name snapshot. Join current authorized records.
  PRIMARY KEY (organization_id,person_kind,person_id),
  CHECK ((person_kind='athlete' AND athlete_id IS NOT NULL AND athlete_id=person_id AND trainer_id IS NULL)
    OR (person_kind='trainer' AND trainer_id IS NOT NULL AND trainer_id=person_id AND athlete_id IS NULL))
);
CREATE INDEX ulc_linz_person_created_event_recent_idx
  ON public.ulc_linz_person_created_event (organization_id,created_at DESC,person_kind,person_id);
