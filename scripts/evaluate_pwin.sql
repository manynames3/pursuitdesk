-- Operator-only, aggregate assessment of user-reported forecasts and outcomes.
-- Exclude demo sessions, unlabeled decisions and forecasts recorded after the outcome.
WITH events AS (
  SELECT tenant_id, resource_id, created_at,
         metadata->'payload' AS decision
  FROM capture.audit_events
  WHERE action = 'workflow.upsert' AND metadata->>'auth_mode' = 'jwt'
    AND tenant_id IS NOT NULL AND resource_type = 'opportunity'
), outcomes AS (
  SELECT DISTINCT ON (tenant_id, resource_id)
         tenant_id, resource_id, created_at, (decision->>'status' = 'won')::int AS won
  FROM events
  WHERE decision->>'status' IN ('won','lost')
  ORDER BY tenant_id, resource_id, created_at
), matched AS (
  SELECT DISTINCT ON (o.tenant_id, o.resource_id)
         o.tenant_id, o.resource_id, o.won, (f.decision->>'displayed_pwin')::numeric AS p
  FROM outcomes o JOIN events f USING (tenant_id, resource_id)
  WHERE f.created_at < o.created_at AND f.decision->>'go_no_go' = 'go'
    AND jsonb_typeof(f.decision->'displayed_pwin') = 'number'
  ORDER BY o.tenant_id, o.resource_id, f.created_at
)
SELECT count(*) AS labeled_bids, avg(p) AS forecast, avg(won) AS win_rate,
       avg((p-won)^2) AS brier_score
FROM matched;
