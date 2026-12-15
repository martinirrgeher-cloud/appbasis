-- F3: register independent VideoLab statistics rights and preserve existing effective organization access.
-- Apply only as the authorized migration operator, not via a Worker runtime.
INSERT INTO appbasis_permission_capability(capability_id)
VALUES ('ulc-linz:module:videolab_statistics:view'), ('ulc-linz:module:videolab_statistics:edit')
ON CONFLICT DO NOTHING;

INSERT INTO appbasis_permission_role_capability(role_id, capability_id)
SELECT r.role_id, c.capability_id
FROM appbasis_permission_role r
CROSS JOIN appbasis_permission_capability c
WHERE r.role_id = 'ulc-linz:admin'
  AND c.capability_id IN ('ulc-linz:module:videolab_statistics:view', 'ulc-linz:module:videolab_statistics:edit')
ON CONFLICT DO NOTHING;

-- Copy the old effective athletes view/edit rights only for organization-level users.
-- No grants to athlete or parent accounts; they remain denied at the organization boundary.
WITH actions(action) AS (VALUES ('view'), ('edit')),
eligible AS (
  SELECT DISTINCT m.identity_id, a.action
  FROM ulc_linz_membership m
  JOIN appbasis_permission_principal p ON p.principal_id=m.identity_id
  JOIN appbasis_permission_principal_role pr ON pr.principal_id=m.identity_id
    AND pr.role_id='ulc-linz:' || m.source_role
  JOIN appbasis_permission_role r ON r.role_id=pr.role_id AND r.state='active'
  CROSS JOIN actions a
  WHERE m.active AND m.ended_at IS NULL AND m.source_role IN ('trainer','functionary')
  AND (SELECT count(*) FROM appbasis_permission_principal_role assigned WHERE assigned.principal_id=m.identity_id)=1
  AND NOT EXISTS (
    SELECT 1 FROM appbasis_permission_principal_revoke x WHERE x.principal_id=m.identity_id
      AND x.capability_id='ulc-linz:module:athletes:' || a.action
  )
  AND (EXISTS (
    SELECT 1 FROM appbasis_permission_principal_grant g WHERE g.principal_id=m.identity_id
      AND g.capability_id='ulc-linz:module:athletes:' || a.action
  ) OR EXISTS (
    SELECT 1 FROM appbasis_permission_role_capability rc WHERE rc.role_id=pr.role_id
      AND rc.capability_id='ulc-linz:module:athletes:' || a.action
  ))
)
INSERT INTO appbasis_permission_principal_grant(principal_id, capability_id)
SELECT identity_id, 'ulc-linz:module:videolab_statistics:' || action FROM eligible
ON CONFLICT DO NOTHING;

-- Preserve explicit administrator restrictions if present.
INSERT INTO appbasis_permission_principal_revoke(principal_id, capability_id)
SELECT DISTINCT m.identity_id, replace(x.capability_id, ':athletes:', ':videolab_statistics:')
FROM ulc_linz_membership m
JOIN appbasis_permission_principal_revoke x ON x.principal_id=m.identity_id
WHERE m.source_role='admin'
AND x.capability_id IN ('ulc-linz:module:athletes:view','ulc-linz:module:athletes:edit')
ON CONFLICT DO NOTHING;

--> statement-breakpoint
-- Permanent central deletion stores only a 32-byte scoped digest, never the
-- athlete, video, original ID, timestamps, splits, note or catalog payload.
-- No direct runtime grants to this table.
CREATE TABLE public.ulc_linz_video_statistic_deleted (
  measurement_key bytea PRIMARY KEY CHECK (octet_length(measurement_key)=32)
);
--> statement-breakpoint
CREATE FUNCTION public.ulc_linz_video_statistic_delete(p_organization text, p_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp
AS $delete$
BEGIN
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'VideoLab statistics deletion requires READ COMMITTED.' USING ERRCODE='25001';
  END IF;
  IF p_organization IS NULL OR length(p_organization) NOT BETWEEN 1 AND 200
     OR p_id IS NULL OR p_id !~ '^[a-zA-Z0-9_-]{1,120}$' THEN
    RAISE EXCEPTION 'Invalid VideoLab statistics identifier.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'videolab-statistics:' || p_organization || pg_catalog.chr(31) || p_id,0));
  -- Idempotent, including a concurrent external unpublish. A marker is
  -- exclusively scoped to the authenticated caller's organization.
  INSERT INTO public.ulc_linz_video_statistic_deleted(measurement_key)
  VALUES (pg_catalog.sha256(pg_catalog.convert_to(p_organization || pg_catalog.chr(31) || p_id,'UTF8')))
  ON CONFLICT DO NOTHING;
  DELETE FROM public.ulc_linz_video_measurement WHERE organization_id=p_organization AND id=p_id;
  RETURN true;
END;
$delete$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ulc_linz_video_statistic_delete(text,text) FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION public.ulc_linz_video_statistic_write_fence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp
AS $fence$
BEGIN
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'VideoLab statistics writes require READ COMMITTED.' USING ERRCODE='25001';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'videolab-statistics:' || NEW.organization_id || pg_catalog.chr(31) || NEW.id,0));
  IF EXISTS (SELECT 1 FROM public.ulc_linz_video_statistic_deleted
    WHERE measurement_key=pg_catalog.sha256(pg_catalog.convert_to(NEW.organization_id || pg_catalog.chr(31) || NEW.id,'UTF8'))) THEN
    RAISE EXCEPTION 'VideoLab measurement permanently deleted.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fence$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ulc_linz_video_statistic_write_fence() FROM PUBLIC;
--> statement-breakpoint
-- Alphabetically after the existing subject fence; both remain in force.
CREATE TRIGGER ulc_linz_video_measurement_z_statistics_fence
BEFORE INSERT OR UPDATE ON public.ulc_linz_video_measurement
FOR EACH ROW EXECUTE FUNCTION public.ulc_linz_video_statistic_write_fence();
--> statement-breakpoint
DO $statistics_acl$
BEGIN
  IF current_database()='neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_application'
  ) THEN
    GRANT EXECUTE ON FUNCTION public.ulc_linz_video_statistic_delete(text,text) TO ulc_linz_application;
  END IF;
  -- The dedicated backup role must include the digest inventory in encrypted
  -- backups; no runtime table access or backup write authority is granted.
  IF current_database()='neondb' AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_backup'
  ) THEN
    GRANT SELECT ON TABLE public.ulc_linz_video_statistic_deleted TO ulc_linz_backup;
  END IF;
END;
$statistics_acl$;
