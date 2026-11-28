-- TMC-110 / #123. Run only against the explicitly selected target.
-- Read-only, consistent snapshot. No names, employee codes, HRS IDs or QR payloads.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';

-- Two populations: current non-voided revisions (operational impact) and every revision
-- (including old/voided history). Counts deliberately do not claim that old data was repaired.
WITH checked AS (
  SELECT e.id AS event_id,e.employee_id,e.current_revision_no,r.revision_no,
         r.occurred_at,r.is_voided,r.organization_assignment_id,
         r.activity_factory_id,a.id AS assignment_id,a.factory_id AS assignment_factory_id,
         a.employee_id AS assignment_employee_id,a.valid_from,a.valid_to,
         a.id IS NOT NULL AND a.factory_id IS DISTINCT FROM r.activity_factory_id AS wrong_factory,
         a.id IS NOT NULL AND a.employee_id IS DISTINCT FROM e.employee_id AS wrong_employee,
         a.id IS NOT NULL AND NOT (a.valid_from<=r.occurred_at AND (a.valid_to IS NULL OR a.valid_to>r.occurred_at)) AS outside_validity
  FROM attendance_events e
  JOIN attendance_event_revisions r ON r.event_id=e.id
  LEFT JOIN employee_assignments a ON a.id=r.organization_assignment_id
), populations AS (
  SELECT 'ALL_REVISIONS'::text AS population,* FROM checked
  UNION ALL
  SELECT 'CURRENT_NON_VOIDED',* FROM checked WHERE revision_no=current_revision_no AND NOT is_voided
)
SELECT population,count(*) AS revisions_checked,
       count(*) FILTER (WHERE wrong_factory) AS wrong_factory_count,
       count(*) FILTER (WHERE wrong_employee) AS wrong_employee_count,
       count(*) FILTER (WHERE outside_validity) AS outside_validity_count,
       count(*) FILTER (WHERE organization_assignment_id IS NULL) AS null_assignment_count,
       count(*) FILTER (WHERE organization_assignment_id IS NOT NULL AND assignment_id IS NULL) AS missing_assignment_count,
       min(occurred_at) FILTER (WHERE wrong_factory) AS first_wrong_factory_at,
       max(occurred_at) FILTER (WHERE wrong_factory) AS last_wrong_factory_at
FROM populations GROUP BY population ORDER BY population;

-- Pseudonymous references allow protected local correlation without publishing source IDs.
-- This is pseudonymization, not a guarantee of anonymity. Keep the output access-controlled.
SELECT md5('tmc-110:event:'||e.id::text) AS event_ref,r.revision_no,
       r.revision_no=e.current_revision_no AS is_current,r.is_voided,r.occurred_at,
       md5('tmc-110:employee:'||e.employee_id::text) AS employee_ref,
       md5('tmc-110:assignment:'||r.organization_assignment_id::text) AS assignment_ref,
       md5('tmc-110:factory:'||r.activity_factory_id::text) AS activity_factory_ref,
       md5('tmc-110:factory:'||a.factory_id::text) AS assignment_factory_ref
FROM attendance_events e
JOIN attendance_event_revisions r ON r.event_id=e.id
JOIN employee_assignments a ON a.id=r.organization_assignment_id
WHERE a.factory_id IS DISTINCT FROM r.activity_factory_id
ORDER BY r.occurred_at,e.id,r.revision_no;

ROLLBACK;
