-- AP14: independent Irrgeher staff access. No athlete self-registration,
-- group membership, account role, or existing capability is changed.
-- Before this migration a staff GET needed Kindertraining view AND edit,
-- whereas POST required edit. Transfer those effective rights exactly.
-- One atomic statement, including locks. Do not retry on lock conflict.
-- EXCLUSIVE conflicts with row locks and writes used by canonical administration
-- and training writers, but permits ordinary read-only SELECTs.
DO $ap14$
BEGIN
  LOCK TABLE public.appbasis_permission_principal,
    public.appbasis_permission_role,
    public.appbasis_permission_capability,
    public.appbasis_permission_principal_role,
    public.appbasis_permission_role_capability,
    public.appbasis_permission_principal_grant,
    public.appbasis_permission_principal_revoke
    IN EXCLUSIVE MODE NOWAIT;
  IF (SELECT count(*) FROM public.appbasis_permission_capability
      WHERE capability_id IN ('ulc-linz:module:kindertraining:view','ulc-linz:module:kindertraining:edit')) <> 2
     OR (SELECT count(*) FROM public.appbasis_permission_role
      WHERE role_id IN ('ulc-linz:admin','ulc-linz:trainer')) <> 2 THEN
    RAISE EXCEPTION 'AP14 V25 STOP: legacy capability or role missing';
  END IF;
INSERT INTO public.appbasis_permission_capability(capability_id)
VALUES ('ulc-linz:module:irrgeher:view'), ('ulc-linz:module:irrgeher:edit');

INSERT INTO public.appbasis_permission_role_capability(role_id,capability_id)
SELECT r.role_id,'ulc-linz:module:irrgeher:' || a.action
FROM public.appbasis_permission_role r
CROSS JOIN (VALUES ('view'),('edit')) AS a(action)
WHERE r.role_id IN ('ulc-linz:admin','ulc-linz:trainer')
  AND EXISTS (SELECT 1 FROM public.appbasis_permission_role_capability c WHERE c.role_id=r.role_id AND c.capability_id='ulc-linz:module:kindertraining:edit')
  AND (a.action='edit' OR EXISTS (SELECT 1 FROM public.appbasis_permission_role_capability c WHERE c.role_id=r.role_id AND c.capability_id='ulc-linz:module:kindertraining:view'))
ON CONFLICT DO NOTHING;

WITH staff AS (
  SELECT p.principal_id,pr.role_id,r.state='active' AS role_active
  FROM public.appbasis_permission_principal p JOIN public.appbasis_permission_principal_role pr USING(principal_id)
  JOIN public.appbasis_permission_role r ON r.role_id=pr.role_id
  WHERE pr.role_id IN ('ulc-linz:admin','ulc-linz:trainer')
    AND (SELECT count(*) FROM public.appbasis_permission_principal_role x WHERE x.principal_id=p.principal_id)=1
), inputs AS (
  SELECT s.principal_id,s.role_id,s.role_active,a.action,
    EXISTS (SELECT 1 FROM public.appbasis_permission_principal_revoke x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS revoked,
    EXISTS (SELECT 1 FROM public.appbasis_permission_principal_grant x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS granted,
    EXISTS (SELECT 1 FROM public.appbasis_permission_role_capability x WHERE x.role_id=s.role_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS inherited
  FROM staff s CROSS JOIN (VALUES ('view'),('edit')) a(action)
), legacy AS (
  SELECT i.*,
    NOT i.revoked AND (i.granted OR (i.role_active AND i.inherited)) AS allowed,
    NOT i.revoked AND (i.granted OR i.inherited) AS potential,
    NOT i.revoked AND i.granted AS direct
  FROM inputs i
), desired AS (
  SELECT l.principal_id,l.role_id,l.role_active,l.action,
    l.allowed AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.allowed)) AS allowed,
    l.potential AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.potential)) AS potential,
    l.direct AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.direct)) AS direct
  FROM legacy l
), grants AS (
  INSERT INTO public.appbasis_permission_principal_grant(principal_id,capability_id)
  SELECT d.principal_id,'ulc-linz:module:irrgeher:'||d.action FROM desired d
  WHERE d.allowed AND (d.direct OR NOT d.role_active OR NOT EXISTS (
    SELECT 1 FROM public.appbasis_permission_role_capability c WHERE c.role_id=d.role_id
      AND c.capability_id='ulc-linz:module:irrgeher:'||d.action
  ))
  ON CONFLICT DO NOTHING
  RETURNING principal_id
)
INSERT INTO public.appbasis_permission_principal_revoke(principal_id,capability_id)
SELECT d.principal_id,'ulc-linz:module:irrgeher:'||d.action
FROM desired d
WHERE NOT d.potential AND EXISTS (
  SELECT 1 FROM public.appbasis_permission_role_capability c
  WHERE c.role_id=d.role_id AND c.capability_id='ulc-linz:module:irrgeher:'||d.action
)
ON CONFLICT DO NOTHING;
-- Verify the intended effective rights before the statement commits, using
-- the same override precedence and active-role predicate as the runtime.
-- Dormant bundles remain dormant; explicit grants survive role inactivity.
IF EXISTS (
WITH staff AS (
  SELECT p.principal_id,pr.role_id,r.state='active' AS role_active
  FROM public.appbasis_permission_principal p JOIN public.appbasis_permission_principal_role pr USING(principal_id)
  JOIN public.appbasis_permission_role r ON r.role_id=pr.role_id
  WHERE pr.role_id IN ('ulc-linz:admin','ulc-linz:trainer')
    AND (SELECT count(*) FROM public.appbasis_permission_principal_role x WHERE x.principal_id=p.principal_id)=1
), inputs AS (
  SELECT s.principal_id,s.role_id,s.role_active,a.action,
    EXISTS (SELECT 1 FROM public.appbasis_permission_principal_revoke x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS revoked,
    EXISTS (SELECT 1 FROM public.appbasis_permission_principal_grant x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS granted,
    EXISTS (SELECT 1 FROM public.appbasis_permission_role_capability x WHERE x.role_id=s.role_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action) AS inherited
  FROM staff s CROSS JOIN (VALUES ('view'),('edit')) a(action)
), legacy AS (
  SELECT i.*,
    NOT i.revoked AND (i.granted OR (i.role_active AND i.inherited)) AS allowed,
    NOT i.revoked AND (i.granted OR i.inherited) AS potential,
    NOT i.revoked AND i.granted AS direct
  FROM inputs i
), desired AS (
  SELECT l.principal_id,l.role_id,l.role_active,l.action,
    l.allowed AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.allowed)) AS allowed,
    l.potential AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.potential)) AS potential,
    l.direct AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.direct)) AS direct
  FROM legacy l
)
SELECT 1 FROM desired d
WHERE d.allowed IS DISTINCT FROM (
  NOT EXISTS (SELECT 1 FROM public.appbasis_permission_principal_revoke x WHERE x.principal_id=d.principal_id AND x.capability_id='ulc-linz:module:irrgeher:'||d.action)
  AND (EXISTS (SELECT 1 FROM public.appbasis_permission_principal_grant x WHERE x.principal_id=d.principal_id AND x.capability_id='ulc-linz:module:irrgeher:'||d.action)
    OR (d.role_active AND EXISTS (SELECT 1 FROM public.appbasis_permission_role_capability x WHERE x.role_id=d.role_id AND x.capability_id='ulc-linz:module:irrgeher:'||d.action)))
)
) THEN
  RAISE EXCEPTION 'AP14 V25 STOP: permission transfer mismatch';
END IF;
END;
$ap14$;
