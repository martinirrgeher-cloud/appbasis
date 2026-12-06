-- T29 ULC exercise options: PREPARE ONLY, NOT EXECUTED.
-- DATABASE MUTATION / GRANT: separate Stage and Production operator GO required.
-- Expand-only except replacing TWO fixed-enumeration CHECKs with format CHECKs.
-- Existing exercise IDs, data, category keys and parameter keys are preserved.
BEGIN;

DO $$
BEGIN
  IF current_database() NOT IN ('appbasis_ulc_linz_preview','neondb') THEN
    RAISE EXCEPTION 'T29 STOP: wrong database %', current_database();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relname='ulc_linz_exercise_catalog_item') OR
     NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relname='ulc_linz_exercise_parameter') OR
     NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relname='appbasis_exercise_catalog_item') OR
     NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relname='appbasis_exercise_catalog_parameter') THEN
    RAISE EXCEPTION 'T29 STOP: legacy catalog schema not present';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option (
  organization_id text NOT NULL CHECK (char_length(organization_id) BETWEEN 1 AND 200 AND organization_id=btrim(organization_id)),
  kind text NOT NULL CHECK (kind IN ('category','subcategory','material','parameter')),
  key text NOT NULL CHECK (key ~ '^[a-z][a-z0-9_]{0,79}$'),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 100 AND label=btrim(label) AND label !~ '[[:cntrl:]]'),
  parent_key text NULL CHECK (parent_key IS NULL OR parent_key ~ '^[a-z][a-z0-9_]{0,79}$'),
  input_type text NULL CHECK (input_type IS NULL OR input_type IN ('number','text')),
  unit text NOT NULL DEFAULT '' CHECK (char_length(unit)<=20 AND unit=btrim(unit)),
  sort_order integer NOT NULL DEFAULT 10 CHECK (sort_order BETWEEN 0 AND 100000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision>=1),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,kind,key),
  CHECK ((kind='subcategory') = (parent_key IS NOT NULL)),
  CHECK ((kind='parameter') = (input_type IS NOT NULL)),
  CHECK (kind='parameter' OR unit='')
);
CREATE UNIQUE INDEX IF NOT EXISTS ulc_linz_exercise_option_active_label_uq
  ON public.ulc_linz_exercise_option (organization_id,kind,coalesce(parent_key,''),lower(label))
  WHERE is_active;

-- No accidental broadened DDL in a migration for a second source schema.
ALTER TABLE public.ulc_linz_exercise_catalog_item
  DROP CONSTRAINT IF EXISTS ulc_linz_exercise_catalog_item_category_check;
ALTER TABLE public.ulc_linz_exercise_catalog_item
  ADD CONSTRAINT ulc_linz_exercise_catalog_item_category_check
  CHECK (category_key ~ '^[a-z][a-z0-9_]{0,79}$');
ALTER TABLE public.ulc_linz_exercise_parameter
  DROP CONSTRAINT IF EXISTS ulc_linz_exercise_parameter_key_check;
ALTER TABLE public.ulc_linz_exercise_parameter
  ADD CONSTRAINT ulc_linz_exercise_parameter_key_check
  CHECK (parameter_key ~ '^[a-z][a-z0-9_]{0,79}$');

WITH orgs AS (
  SELECT organization_id FROM public.ulc_linz_membership
  UNION SELECT organization_id FROM public.ulc_linz_exercise_catalog_item
  UNION SELECT organization_id FROM public.appbasis_exercise_catalog_item
), defaults(key,label,n) AS (VALUES
 ('warmup','Aufwärmen & Lauf-ABC',10),('acceleration','Beschleunigung',20),
 ('max_velocity','Maximalgeschwindigkeit',30),('speed_endurance','Schnelligkeitsausdauer',40),
 ('start_reaction','Start & Reaktion',50),('technique','Technik',60),
 ('plyometrics','Plyometrie',70),('strength','Kraft',80),('stability','Stabilisation',90),
 ('regeneration','Regeneration',100),('other','Sonstiges',110)
)
INSERT INTO public.ulc_linz_exercise_option
(organization_id,kind,key,label,sort_order)
SELECT orgs.organization_id,'category',defaults.key,defaults.label,defaults.n
FROM orgs CROSS JOIN defaults
ON CONFLICT DO NOTHING;

WITH orgs AS (
  SELECT organization_id FROM public.ulc_linz_membership
  UNION SELECT organization_id FROM public.ulc_linz_exercise_catalog_item
  UNION SELECT organization_id FROM public.appbasis_exercise_catalog_item
), defaults(key,label,unit,input_type,n) AS (VALUES
 ('sets','Sätze','','number',10),('repetitions','Wiederholungen','','number',20),
 ('distance_m','Distanz','m','number',30),('weight_kg','Gewicht','kg','number',40),
 ('duration_s','Dauer','s','number',50),('target_time_s','Zielzeit','s','number',60),
 ('intensity_percent','Intensität','%','number',70),('rest_s','Pause','s','number',80),
 ('series_rest_s','Serienpause','s','number',90),('approach_distance_m','Anlauf','m','number',100),
 ('flying_distance_m','Fliegende Distanz','m','number',110),
 ('contacts','Kontakte','','number',120),('resistance_kg','Widerstand','kg','number',130),
 ('height_cm','Höhe','cm','number',140),('tempo_text','Tempo','','text',150),
 ('surface_text','Untergrund','','text',160),
 ('start_position_text','Startposition','','text',170),('note_text','Zusatzhinweis','','text',180)
)
INSERT INTO public.ulc_linz_exercise_option
(organization_id,kind,key,label,input_type,unit,sort_order)
SELECT orgs.organization_id,'parameter',defaults.key,defaults.label,
       defaults.input_type,defaults.unit,defaults.n
FROM orgs CROSS JOIN defaults
ON CONFLICT DO NOTHING;

-- Existing text-valued subcategories are preserved, scoped to their category.
WITH unioned AS (
 SELECT organization_id,category_key,subcategory
 FROM public.ulc_linz_exercise_catalog_item
 UNION ALL
 SELECT organization_id,category_key,subcategory
 FROM public.appbasis_exercise_catalog_item
), existing AS (
 SELECT DISTINCT ON (organization_id,category_key,lower(subcategory))
        organization_id,category_key,subcategory
 FROM unioned
 WHERE subcategory IS NOT NULL AND subcategory<>'' AND
       subcategory = btrim(subcategory)
 ORDER BY organization_id,category_key,lower(subcategory),subcategory
)
INSERT INTO public.ulc_linz_exercise_option
(organization_id,kind,key,label,parent_key,sort_order)
SELECT organization_id,'subcategory',
       's_' || md5(category_key || '/' || lower(subcategory)),
       subcategory,category_key,10
FROM existing
ON CONFLICT DO NOTHING;

-- Existing material string arrays stay intact (no silent key conversions).
WITH unioned AS (
 SELECT e.organization_id,m.value AS material
 FROM public.ulc_linz_exercise_catalog_item e
 CROSS JOIN LATERAL unnest(e.equipment) AS m(value)
 UNION ALL
 SELECT e.organization_id,m.value AS material
 FROM public.appbasis_exercise_catalog_item e
 CROSS JOIN LATERAL unnest(e.equipment) AS m(value)
), existing AS (
 SELECT DISTINCT ON (organization_id,lower(material))
        organization_id,material
 FROM unioned
 WHERE material<>'' AND material=btrim(material)
 ORDER BY organization_id,lower(material),material
)
INSERT INTO public.ulc_linz_exercise_option
(organization_id,kind,key,label,sort_order)
SELECT organization_id,'material','m_' || md5(lower(material)),material,10
FROM existing
ON CONFLICT DO NOTHING;

-- The old free-text editor permitted case variants of one material or
-- subcategory. Seed keys use case-insensitive uniqueness, so canonicalize
-- those EXISTING references in BOTH schemas before the first dropdown save.
-- Preserve relative input order and deduplicate only equivalent spellings.
-- Semicolons/newlines cannot roundtrip via the existing semicolon-delimited
-- Excel material column; stop before schema promotion on incompatible data.
DO $$
DECLARE table_name text;
DECLARE bad_material boolean;
BEGIN
  FOR table_name IN
    SELECT unnest(ARRAY['ulc_linz_exercise_catalog_item',
                        'appbasis_exercise_catalog_item'])
  LOOP
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM public.%I e CROSS JOIN LATERAL
           unnest(e.equipment) AS v(material)
          WHERE v.material LIKE ''%%;%%'' OR
                v.material ~ ''[[:cntrl:]]'')',table_name
    ) INTO bad_material;
    IF bad_material THEN
      RAISE EXCEPTION 'T29 STOP: material contains Excel delimiter/control character in %',table_name;
    END IF;
  END LOOP;
END $$;

DO $$
DECLARE table_name text;
BEGIN
  FOR table_name IN
    SELECT unnest(ARRAY['ulc_linz_exercise_catalog_item',
                        'appbasis_exercise_catalog_item'])
  LOOP
    EXECUTE format($query$
      UPDATE public.%I AS e
         SET subcategory=o.label,updated_at=now()
        FROM public.ulc_linz_exercise_option AS o
       WHERE o.organization_id=e.organization_id
         AND o.kind='subcategory' AND o.is_active=true
         AND o.parent_key=e.category_key
         AND lower(o.label)=lower(e.subcategory)
         AND e.subcategory IS DISTINCT FROM o.label
    $query$,table_name);
    EXECUTE format($query$
      WITH canonical AS (
        SELECT e.organization_id,e.id,
          ARRAY(
            SELECT normalized.material
              FROM (
                SELECT DISTINCT ON (lower(coalesce(o.label,v.material)))
                  coalesce(o.label,v.material) AS material,v.ordinal
                FROM unnest(e.equipment) WITH ORDINALITY AS v(material,ordinal)
                LEFT JOIN public.ulc_linz_exercise_option AS o
                  ON o.organization_id=e.organization_id
                 AND o.kind='material' AND o.is_active=true
                 AND lower(o.label)=lower(v.material)
                ORDER BY lower(coalesce(o.label,v.material)),v.ordinal
              ) AS normalized
            ORDER BY normalized.ordinal
          ) AS equipment
        FROM public.%I e
      )
      UPDATE public.%I AS e
         SET equipment=canonical.equipment,updated_at=now()
        FROM canonical
       WHERE e.organization_id=canonical.organization_id
         AND e.id=canonical.id
         AND e.equipment IS DISTINCT FROM canonical.equipment
    $query$,table_name,table_name);
  END LOOP;
END $$;

-- Only the existing application role of the TARGET DATABASE gets write rights.
DO $$
DECLARE role_name text;
BEGIN
  role_name := CASE current_database()
    WHEN 'appbasis_ulc_linz_preview' THEN 'appbasis_ulc_linz_preview_application'
    WHEN 'neondb' THEN 'ulc_linz_application' ELSE NULL END;
  IF role_name IS NULL OR NOT EXISTS
    (SELECT 1 FROM pg_roles WHERE rolname=role_name AND NOT rolsuper) THEN
    RAISE EXCEPTION 'T29 STOP: wrong or missing application role';
  END IF;
  -- The rename CTE touches both catalog schemas, even for an unrelated kind.
  -- Existing application roles must ALREADY have the narrow update rights.
  -- Never implicitly broaden legacy parameter privileges as part of T29.
  IF NOT (
    has_table_privilege(role_name,'public.ulc_linz_exercise_catalog_item','UPDATE')
    AND has_table_privilege(role_name,'public.appbasis_exercise_catalog_item','UPDATE')
    AND has_table_privilege(role_name,'public.ulc_linz_exercise_parameter','UPDATE')
    AND has_table_privilege(role_name,'public.appbasis_exercise_catalog_parameter','UPDATE')
  ) THEN
    RAISE EXCEPTION 'T29 STOP: application role lacks existing catalog/parameter rename rights';
  END IF;
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.ulc_linz_exercise_option TO %I',role_name);
END $$;

COMMIT;
