"""Run against an empty, disposable PostgreSQL database only."""
import os
import unittest
from pathlib import Path
from unittest.mock import patch

import psycopg2
from fastapi import HTTPException, Request

from src import api_v1_endpoints as api, auth


@unittest.skipUnless(os.getenv("PURSUITDESK_TEST_DSN"), "requires disposable PostgreSQL")
class PostgresIsolationTests(unittest.TestCase):
    def setUp(self):
        self.db = psycopg2.connect(os.environ["PURSUITDESK_TEST_DSN"])
        self.addCleanup(self.db.close)
        self.addCleanup(self.db.rollback)
        with self.db.cursor() as cur:
            # Refuse an existing schema. Exercise the tenant tables from migration 003
            # without requiring the unrelated pgvector and award tables.
            cur.execute("""
                CREATE SCHEMA capture;
                CREATE TABLE capture.entities (entity_id uuid PRIMARY KEY, legal_name text,
                    canonical_uei text, cage_code text);
                CREATE TABLE capture.opportunities (opportunity_id uuid PRIMARY KEY);
                CREATE FUNCTION capture.touch_updated_at() RETURNS trigger LANGUAGE plpgsql
                    AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
            """)
            ddl = Path("migrations/003_paid_mvp_capture_workspace.sql").read_text()
            cur.execute(ddl.split("BEGIN;", 1)[1].split("CREATE TABLE IF NOT EXISTS capture.opportunity_notes")[0])
            cur.execute("""
                INSERT INTO capture.tenants (tenant_name, tenant_slug) VALUES ('Alpha','alpha'),('Beta','beta');
                INSERT INTO capture.tenant_users (tenant_id,email,display_name,role)
                    SELECT tenant_id,tenant_slug || '@example.com',tenant_name,'viewer' FROM capture.tenants;
                INSERT INTO capture.customer_profiles (tenant_id,company_name)
                    SELECT tenant_id,tenant_name FROM capture.tenants;
                INSERT INTO capture.opportunities VALUES (gen_random_uuid());
                INSERT INTO capture.capture_opportunity_workflow (tenant_id,opportunity_id,notes)
                    SELECT tenant_id,opportunity_id,tenant_name FROM capture.tenants CROSS JOIN capture.opportunities;
                SELECT opportunity_id::text FROM capture.opportunities;
            """)
            self.opp = cur.fetchone()[0]

    def context(self, email):
        claims = {auth.JWT_TENANT_CLAIM: "alpha", auth.JWT_EMAIL_CLAIM: email, auth.JWT_ROLE_CLAIM: "admin"}
        req = Request({"type": "http", "headers": [(b"x-captureos-tenant", b"beta")],
                       "aws.event": {"requestContext": {"authorizer": {"jwt": {"claims": claims}}}}})
        return api._load_request_context(self.db, req)

    def test_claims_override_header_and_database_controls_access(self):
        ctx = self.context("alpha@example.com")
        self.assertEqual(ctx["rbac_scopes"], ["read"])
        self.assertEqual([row["tenant_slug"] for row in api._fetch_customer_teams(self.db, ctx)], ["alpha"])
        self.assertEqual(api._fetch_workflow(self.db, ctx["tenant_id"], self.opp)["notes"], "Alpha")

    def test_owner_and_outcome_writes_stay_in_tenant(self):
        ctx = self.context("alpha@example.com")
        with self.db.cursor() as cur:
            cur.execute("SELECT user_id FROM capture.tenant_users WHERE email='beta@example.com'")
            other_id = cur.fetchone()[0]
        with self.assertRaises(HTTPException):
            api._upsert_workflow(self.db, ctx, self.opp, api.WorkflowUpdate(owner_user_id=other_id))
        api._upsert_workflow(self.db, ctx, self.opp, api.WorkflowUpdate(go_no_go="go", priority="high"))
        result = api._upsert_workflow(self.db, ctx, self.opp, api.WorkflowUpdate(status="won"))
        self.assertEqual((result["status"], result["go_no_go"], result["priority"]), ("won", "go", "high"))
        with self.db.cursor() as cur:
            cur.execute("SELECT status FROM capture.capture_opportunity_workflow WHERE notes='Beta'")
            self.assertEqual(cur.fetchone()[0], "tracking")

    @patch.object(auth, "AUTH_REQUIRED", True)
    def test_no_fallback_to_another_member(self):
        for email in ["beta@example.com", "unknown@example.com"]:
            with self.assertRaises(HTTPException) as exc:
                self.context(email)
            self.assertEqual(exc.exception.status_code, 403)
        with self.db.cursor() as cur:
            cur.execute("UPDATE capture.tenant_users SET status='disabled'")
        with self.assertRaises(HTTPException):
            self.context("alpha@example.com")
