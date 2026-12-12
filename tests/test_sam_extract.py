import io
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from src import gsa_api_ingest as ingest
from src.sam_extract import read_extract

NOW = datetime(2026, 12, 12, 10, tzinfo=timezone.utc)
EVENT = {"source": "aws.scheduler", "dataset": "sam_opportunities", "status": "active",
         "ptype": ["o", "k", "p", "r"], "api_key": "fixture", "upsert_chunk_size": 1,
         "posted_from": "2026-12-11", "posted_to": "2026-12-12"}


def daily():
    result = io.BytesIO((
        'NoticeId,Title,PostedDate,Active,Type,ResponseDeadLine,Description\n'
        + 'a'*32 + ',Test,2026-12-11,Yes,Solicitation,2027-01-01,"Scope, part one"\n'
        + 'a'*32 + ',Duplicate,2026-12-11,Yes,Solicitation,,Scope\n'
        + 'b'*32 + ',Old,2026-12-11,Yes,Solicitation,2026-12-11,Scope\n'
        + 'c'*32 + ',Award,2026-12-11,Yes,Award Notice,,Scope\n'
        + 'd'*32 + ',Archived,2026-12-11,No,Solicitation,,Scope\n'
    ).encode())
    result.headers = {"Last-Modified": "Sat, 12 Dec 2026 04:00:00 GMT"}
    return result


class SamExtractTests(unittest.TestCase):
    def test_public_rows(self):
        records, stamp = read_extract(daily(), NOW, 20, ["o"])
        self.assertEqual(len(records), 1)
        opp = ingest.normalize_opportunity(records[0], {}, stamp.isoformat())["opportunity"]
        self.assertEqual(opp["sow_text"], "Scope, part one")
        self.assertEqual(opp["active_status"], "active")
        self.assertIn("https://sam.gov/", opp["ui_link"])

    def test_stale_or_empty_file_fails_closed(self):
        with self.assertRaises(ValueError):
            read_extract(daily(), NOW.replace(day=15), 20, ["o"])
        with self.assertRaises(ValueError):
            read_extract(daily(), NOW, 20, ["r"])

    @patch.object(ingest, "request_json_with_retry", side_effect=ingest.HttpStatusError(401, {}, ""))
    @patch.object(ingest, "scheduled_extract", return_value=([{}, {}], NOW))
    @patch.object(ingest, "invoke_upsert_lambda", side_effect=[1, 1, 0])
    def test_complete_fallback_only(self, write, extract, request):
        result = ingest.ingest_direct_to_upsert_lambda({"body": EVENT}, "test")
        self.assertEqual(result["writtenRecords"], 2)
        self.assertTrue(write.call_args_list[0].kwargs["defer_freshness"])
        self.assertEqual(write.call_args.args[1:], ([], 2, {"extract_published_at": NOW.isoformat()}))
        with self.assertRaises(ingest.HttpStatusError):
            ingest.ingest_direct_to_upsert_lambda({"body": dict(EVENT, ncode="123")}, "test")
        extract.assert_called_once()

    @patch.object(ingest, "request_json_with_retry", return_value={"opportunitiesData": [{}, {}]})
    @patch.object(ingest, "invoke_upsert_lambda", side_effect=[1, 0])
    def test_short_write_never_publishes_freshness(self, write, request):
        with self.assertRaises(ingest.IngestError):
            ingest.ingest_direct_to_upsert_lambda({"body": EVENT}, "test")
        self.assertEqual(write.call_count, 2)
