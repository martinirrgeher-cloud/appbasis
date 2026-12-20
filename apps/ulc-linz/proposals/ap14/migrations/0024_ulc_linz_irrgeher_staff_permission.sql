-- AP14: independent Irrgeher staff access. No athlete self-registration,
-- group membership, account role, or existing capability is changed.
-- Before this migration a staff GET needed Kindertraining view AND edit,
-- whereas POST required edit. Transfer those effective rights exactly.
INSERT INTO appbasis_permission_capability(capability_id)
VALUES ('ulc-linz:module:irrgeher:view'), ('ulc-linz:module:irrgeher:edit');

INSERT INTO appbasis_permission_role_capability(role_id,capability_id)
SELECT r.role_id,'ulc-linz:module:irrgeher:' || a.action
FROM appbasis_permission_role r
CROSS JOIN (VALUES ('view'),('edit')) AS a(action)
WHERE r.role_id IN ('ulc-linz:admin','ulc-linz:trainer')
  AND EXISTS (SELECT 1 FROM appbasis_permission_role_capability c WHERE c.role_id=r.role_id AND c.capability_id='ulc-linz:module:kindertraining:edit')
  AND (a.action='edit' OR EXISTS (SELECT 1 FROM appbasis_permission_role_capability c WHERE c.role_id=r.role_id AND c.capability_id='ulc-linz:module:kindertraining:view'))
ON CONFLICT DO NOTHING;

WITH staff AS (
  SELECT p.principal_id,pr.role_id
  FROM appbasis_permission_principal p JOIN appbasis_permission_principal_role pr USING(principal_id)
  WHERE pr.role_id IN ('ulc-linz:admin','ulc-linz:trainer')
    AND (SELECT count(*) FROM appbasis_permission_principal_role x WHERE x.principal_id=p.principal_id)=1
), legacy AS (
  SELECT s.principal_id,s.role_id,a.action,
    NOT EXISTS (SELECT 1 FROM appbasis_permission_principal_revoke x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action)
    AND (EXISTS (SELECT 1 FROM appbasis_permission_principal_grant x WHERE x.principal_id=s.principal_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action)
      OR EXISTS (SELECT 1 FROM appbasis_permission_role_capability x WHERE x.role_id=s.role_id AND x.capability_id='ulc-linz:module:kindertraining:'||a.action)) AS allowed
  FROM staff s CROSS JOIN (VALUES ('view'),('edit')) a(action)
), desired AS (
  SELECT l.principal_id,l.role_id,l.action,
    l.allowed AND (l.action='edit' OR EXISTS (SELECT 1 FROM legacy e WHERE e.principal_id=l.principal_id AND e.action='edit' AND e.allowed)) AS allowed
  FROM legacy l
), grants AS (
  INSERT INTO appbasis_permission_principal_grant(principal_id,capability_id)
  SELECT principal_id,'ulc-linz:module:irrgeher:'||action FROM desired WHERE allowed
  ON CONFLICT DO NOTHING
  RETURNING principal_id
)
INSERT INTO appbasis_permission_principal_revoke(principal_id,capability_id)
SELECT d.principal_id,'ulc-linz:module:irrgeher:'||d.action
FROM desired d
WHERE NOT d.allowed AND EXISTS (
  SELECT 1 FROM appbasis_permission_role_capability c
  WHERE c.role_id=d.role_id AND c.capability_id='ulc-linz:module:irrgeher:'||d.action
)
ON CONFLICT DO NOTHING;
