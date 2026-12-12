# Runbook

## Routine Checks

- Open the frontend at `https://pursuitdesk.pages.dev/`.
- Confirm the API status changes to `Connected`.
- Select a client profile and confirm active opportunities load.
- Select an opportunity and confirm P-win range, evidence, decision guidance, and proposal history render.
- Submit a Proposal Writer job and confirm the background notification appears when the draft is ready.

## API Smoke Checks

```bash
curl -sS https://n2qx0wcyg8.execute-api.us-east-1.amazonaws.com/api/v1/customer-teams \
  | python3 -m json.tool

curl -sS 'https://n2qx0wcyg8.execute-api.us-east-1.amazonaws.com/api/v1/opportunities/active?limit=2' \
  -H 'x-captureos-tenant: demo-growth' \
  -H 'x-captureos-user: capture.lead@example.com' \
  | python3 -m json.tool

curl -sS 'https://n2qx0wcyg8.execute-api.us-east-1.amazonaws.com/api/v1/proposal-writer/jobs?limit=5' \
  -H 'x-captureos-tenant: demo-growth' \
  -H 'x-captureos-user: capture.lead@example.com' \
  | python3 -m json.tool
```

## Common Failure Modes

- **Unavailable** means a read failed. Retry and check `frontend/config.js`, API Gateway responses and CORS settings.
- **Limited analysis** can follow a historical query timeout. Check API Lambda logs for `Capture query timed out`, review database load and retry the opportunity before relying on historical signals.
- **No active opportunities:** check SAM.gov ingestion status, filters, and source freshness rows.
- **Proposal job is slow:** review Proposal Writer Lambda logs and Bedrock model access. Jobs are async, so users can continue working while polling continues.
- **Proposal job fails:** inspect DynamoDB job error fields, Proposal Writer Lambda logs, and Bedrock permission/model availability.
- **Database errors:** inspect API Lambda logs and RDS reachability from the Lambda security group.

## Rollback / Recovery

- Frontend: redeploy a known-good Cloudflare Pages deployment or run the Wrangler deploy command from a previous commit.
- Backend: revert code/Terraform changes, rebuild Lambda packages, and run `terraform apply`.
- Database: migrations are forward-only in this repo. Restore from RDS backups/snapshots for destructive mistakes.

For code-only demo releases use `python3 scripts/release_lambdas.py ZIP BASE64_SHA256 api=REVISION proposal_writer=REVISION` with boto3 and operator credentials. Review the build digest and current Lambda revision IDs first. For ingestion, update `upsert` before `ingest`. The script publishes previous versions, verifies code hashes and attempts reverse-order code rollback on failure. It cannot undo database changes. Afterward check the API, worker history and feed. Keep Terraform artifacts aligned before the next apply.

## Opportunity feed

Run `python3 scripts/check_feed.py`. The six-hour GitHub Actions check warns on fallback and fails for a missing or stale feed or empty pipeline. Delivery depends on Actions notification preferences. No external pager is configured.

1. Check the ingest and upsert Lambda logs and the SAM.gov **Opportunities** row, not document enrichment. A 401/403 on the scheduled search triggers the public daily file. The importer samples up to 2,000 recent active notices, excludes expired responses and uses the file publication time, not the import time. It does not reconcile deleted records or backfill historical gaps.
2. If access is rejected, renew the authorized SAM.gov key and rotate its Secrets Manager value out of band. Never paste credentials into a job input, issue or log. The next scheduled run tries the API again.
3. Confirm `live_api` and a new watermark. If a write fails, the last confirmed watermark stays in place. Rerunning is safe by notice ID. An extract older than 36 hours is rejected.

## Decision and proposal evaluation

Run `python3 -m scripts.evaluate_notices` with project dependencies for a read-only five-notice check of proposal source mapping. This does not test Bedrock writing quality, attachment compliance or factual correctness.

Run `scripts/evaluate_pwin.sql` with a read-only database role to compare the first recorded Go estimate against later won/lost outcomes. It uses client-reported estimates from authenticated sessions only. Empty results mean insufficient evidence. These self-selected submissions are not an independent calibration study.
