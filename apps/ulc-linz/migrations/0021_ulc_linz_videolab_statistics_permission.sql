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
