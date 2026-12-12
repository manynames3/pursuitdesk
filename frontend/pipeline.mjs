export function pipelineStatus(rows = [], now = Date.now()) {
  const feed = rows.find(row => row.source_system === "SAM.gov" && row.dataset_name === "Opportunities");
  const time = Date.parse(feed?.last_successful_sync_at);
  if (!Number.isFinite(time) || time > now) {
    return { warning: true, text: "SAM.gov update unverified. Check notices before bidding." };
  }
  const date = new Date(time).toISOString().slice(0, 10);
  const daily = feed.source_mode === "daily_extract" ||
    (feed.source_mode === "manual_import" && feed.source_url?.startsWith("https://s3.amazonaws.com/falextracts/"));
  const limit = Number(feed.freshness_sla_hours) || (daily ? 36 : 8);
  if (feed.freshness_state !== "fresh" || !["ready", "syncing"].includes(feed.sync_status) ||
      now - time > limit * 3600000 || (!daily && feed.source_mode !== "live_api")) {
    return { warning: true, text: `SAM.gov data may be stale. Last update ${date} UTC. Verify deadlines.` };
  }
  return { warning: false, text: daily
    ? `SAM.gov daily file · ${date} UTC · Limited coverage`
    : `SAM.gov API · ${date} UTC` };
}

export function clientAlignment(opportunity, profile = {}) {
  const matches = [];
  const gaps = [];
  for (const [code, targets, label] of [
    [opportunity.naics_code, profile.target_naics_codes, "NAICS"],
    [opportunity.psc_code, profile.target_psc_codes, "PSC"],
    [opportunity.funding_agency_code, profile.target_agency_codes, "Agency"],
  ]) {
    if (!code || !targets?.length) continue;
    (targets.includes(code) ? matches : gaps).push(label);
  }
  return [
    matches.length ? "Matches targets: " + matches.join(", ") : "",
    gaps.length ? "Outside targets: " + gaps.join(", ") : "",
  ].filter(Boolean).join(". ") || "Confirm the client's target industries and agencies.";
}
