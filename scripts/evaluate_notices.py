"""Read public solicitations only. No client data, submission or Bedrock calls."""
import json
from datetime import datetime, timezone
import urllib.request

from src import api_v1_endpoints as api
from src.sam_extract import EXTRACT_URL, read_extract


def main():
    with urllib.request.urlopen(EXTRACT_URL, timeout=20) as source:
        notices, stamp = read_extract(source, datetime.now(timezone.utc), 50, ["o", "k"])
    count = 0
    for record in notices:
        if len(record["descriptionText"]) < 200:
            continue
        notice = record["noticeId"]
        opportunity = {"notice_id": notice, "ui_link": record["uiLink"], "source_payload": record}
        payload = api.ProposalWriterRequest(opportunity_id=notice, opportunity_title=record["title"],
            target_section="Technical Approach", rfp_requirements={"opportunity": opportunity})
        context = json.loads(api._proposal_context_json(payload, 10000))
        draft = api._render_proposal_writer_markdown(payload, {})
        excerpt = context["source_documents"]["sow_pws_excerpt"]
        if (not excerpt or excerpt[:80] not in draft or record["uiLink"] not in draft
                or f"[Source: SAM.gov {notice}]" not in draft or "Notice excerpt" not in draft):
            raise RuntimeError(f"Source mapping failed for {notice}")
        print(stamp.date(), notice, "notice, URL and excerpt matched")
        count += 1
        if count == 5:
            return
    raise RuntimeError("Insufficient current solicitation text for evaluation")


if __name__ == "__main__":
    main()
