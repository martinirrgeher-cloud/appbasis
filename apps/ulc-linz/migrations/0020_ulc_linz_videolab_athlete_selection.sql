-- VL-06: explicit, opt-in VideoLab access for each existing/new athlete.
-- An additive ULC-specific preference; no import, no data copy, no new tables.
ALTER TABLE public.appbasis_athlete
  ADD COLUMN videolab_enabled boolean NOT NULL DEFAULT false;
