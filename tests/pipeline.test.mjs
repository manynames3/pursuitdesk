import { test } from "node:test";
import assert from "node:assert/strict";
import { pipelineStatus, clientAlignment } from "../frontend/pipeline.mjs";

test("daily file coverage and stale warning use the opportunity watermark, not enrichment", () => {
  const row = { source_system: "SAM.gov", dataset_name: "Opportunities", source_mode: "daily_extract",
    last_successful_sync_at: "2026-12-12T04:30:00Z", freshness_state: "fresh", sync_status: "ready" };
  const now = Date.parse("2026-12-12T10:00:00Z");
  assert.match(pipelineStatus([row], now).text, /Limited coverage/);
  assert.equal(pipelineStatus([row], now + 36 * 3600000).warning, true);
  assert.equal(pipelineStatus([{ ...row, dataset_name: "Opportunity Document Enrichment" }], now).warning, true);
  assert.equal(pipelineStatus([{ ...row, sync_status: "failed" }], now).warning, true);
});

test("alignment separates client matches from gaps", () => {
  const text = clientAlignment({ naics_code: "1", psc_code: "2" },
    { target_naics_codes: ["1"], target_psc_codes: ["3"] });
  assert.equal(text, "Matches targets: NAICS. Outside targets: PSC");
});
