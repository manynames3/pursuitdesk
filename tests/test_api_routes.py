import unittest
from contextlib import nullcontext
from unittest.mock import Mock, patch
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from src import api_v1_endpoints as api
from src import auth, proposal_writer_lambda as writer


class FakeCursor:
    def __init__(self):
        self.query = ""

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def execute(self, query, params=None):
        self.query = query

    def fetchone(self):
        if "current_database" in self.query:
            return {
                "checked_at": datetime(2026, 7, 4, tzinfo=timezone.utc),
                "database_name": "pursuitdesk_test",
            }
        return None


class FakeConnection:
    def cursor(self, *args, **kwargs):
        return FakeCursor()


class ApiRouteTests(unittest.TestCase):
    def setUp(self):
        api.app.dependency_overrides[api.get_db_connection] = lambda: FakeConnection()
        self.client = TestClient(api.app)

    def tearDown(self):
        api.app.dependency_overrides.clear()

    def test_health_route_returns_runtime_contract(self):
        response = self.client.get("/api/v1/health")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["database"], "pursuitdesk_test")
        self.assertEqual(body["vector_store"], "pgvector")
        self.assertIn("checked_at", body)
        self.assertIn("auth_required", body)

    def test_active_opportunity_filter_validation_rejects_invalid_range(self):
        response = self.client.get("/api/v1/opportunities/active?min_value=10&max_value=1")

        self.assertEqual(response.status_code, 422)
        self.assertIn("min_value cannot exceed max_value", response.json()["detail"])

    @patch.object(auth, "AUTH_REQUIRED", True)
    def test_protected_directory_and_jobs_require_identity(self):
        self.assertEqual(self.client.get("/api/v1/customer-teams").status_code, 401)
        for method in ("GET", "POST"):
            result = writer.lambda_handler({"httpMethod": method, "headers": {"x-captureos-tenant": "demo-growth"}}, None)
            self.assertEqual(result["statusCode"], 401)

    @patch.object(auth, "JWT_JWKS_URL", "")
    @patch.object(auth, "AUTH_REQUIRED", False)
    def test_demo_does_not_accept_unverified_bearer(self):
        result = self.client.get("/api/v1/customer-teams", headers={"Authorization": "Bearer invalid"})
        self.assertEqual(result.status_code, 401)

    @patch.object(auth, "AUTH_REQUIRED", True)
    @patch.object(writer, "_load_job")
    def test_gateway_identity_scopes_proposal_access(self, load_job):
        claims = {auth.JWT_EMAIL_CLAIM: "advisor@example.com", auth.JWT_TENANT_CLAIM: "a"}
        event = {
            "httpMethod": "GET", "pathParameters": {"job_id": "123"},
            "headers": {"x-captureos-tenant": "b"},
            "requestContext": {"authorizer": {"jwt": {"claims": claims}}},
        }
        load_job.return_value = {"job_id": "123", "tenant_slug": "b", "draft": "private"}
        response = writer.lambda_handler(event, None)
        self.assertEqual(response["statusCode"], 404)
        self.assertNotIn("private", response["body"])
        load_job.return_value["tenant_slug"] = "a"
        self.assertEqual(writer.lambda_handler(event, None)["statusCode"], 200)
        load_job.return_value["expires_at"] = 1
        self.assertEqual(writer.lambda_handler(event, None)["statusCode"], 404)
        del claims[auth.JWT_EMAIL_CLAIM]
        self.assertEqual(writer.lambda_handler(event, None)["statusCode"], 403)

    def test_query_timeout_recovers_with_notice_and_saved_decision(self):
        conn = Mock()
        self.client.app.dependency_overrides[api.get_db_connection] = lambda: conn
        with (
            patch.object(api, "_load_request_context", return_value={"tenant_id": "a"}),
            patch.object(api, "_fetch_customer_profile", return_value={}),
            patch.object(api, "_query_timeout", return_value=nullcontext()),
            patch.object(api, "find_best_teaming_partners", side_effect=api.psycopg2.errors.QueryCanceled()),
            patch.object(api, "_fetch_opportunity_detail", return_value={"opportunity_id": "opp-123", "title": "Support"}),
            patch.object(api, "_fetch_workflow", return_value={"go_no_go": "no_go"}),
            patch.object(api, "_fetch_notes", return_value=[]),
            patch.object(api, "_fetch_past_performance", return_value=[]),
            patch.object(api, "_fetch_billing_account", return_value={}),
            patch.object(api, "_fetch_compliance_controls", return_value=[]),
            patch.object(api, "_fetch_data_freshness", return_value=[]),
        ):
            response = self.client.get("/api/v1/capture-analysis/opp-123")
        self.assertEqual(response.status_code, 200, response.text)
        conn.rollback.assert_called_once()
        data = response.json()
        self.assertEqual(data["metadata"]["analysis_mode"], "structural_only_timeout")
        self.assertEqual(data["workflow"]["go_no_go"], "no_go")
        self.assertLessEqual(data["competitive_baseline"]["p_win_range"]["high"], 0.24)


if __name__ == "__main__":
    unittest.main()
