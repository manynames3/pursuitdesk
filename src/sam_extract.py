"""Bounded recovery for the scheduled SAM.gov active opportunity feed."""

import csv
import io
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

EXTRACT_URL = "https://s3.amazonaws.com/falextracts/Contract%20Opportunities/datagov/ContractOpportunitiesFullCSV.csv"
TYPES = {"solicitation": "o", "combined synopsis/solicitation": "k",
         "presolicitation": "p", "sources sought": "r"}
MAX_AGE_HOURS = 36


def read_extract(response, now, limit, types):
    stamp = parsedate_to_datetime(response.headers["Last-Modified"])
    if not timedelta(0) <= now - stamp <= timedelta(hours=MAX_AGE_HOURS):
        raise ValueError("SAM.gov daily file outside freshness window")
    # The latest publication may only include the previous business day's postings.
    cutoff = (stamp - timedelta(days=4)).date()
    reader = csv.DictReader(io.TextIOWrapper(response, encoding="utf-8-sig", errors="replace", newline=""))
    required = {"NoticeId", "Title", "PostedDate", "Active", "Type", "ResponseDeadLine", "Description"}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError("Unrecognized SAM.gov daily file")
    records = {}
    for index, row in enumerate(reader):
        if index >= 10000 or len(records) >= limit:
            break
        notice = row["NoticeId"].strip()
        if (row["Active"].lower() != "yes" or TYPES.get(row["Type"].lower()) not in types
                or not re.fullmatch(r"[0-9a-fA-F]{32}", notice) or not row["Title"].strip()):
            continue
        if not cutoff <= datetime.fromisoformat(row["PostedDate"]).date() <= stamp.date():
            continue
        deadline = row["ResponseDeadLine"]
        if deadline:
            due = datetime.fromisoformat(deadline)
            if (due if due.tzinfo else due.replace(tzinfo=timezone.utc)) < now:
                continue
        records.setdefault(notice, {
            "noticeId": notice, "title": row["Title"], "type": row["Type"], "active": "Yes",
            "solicitationNumber": row.get("Sol#"), "baseType": row.get("BaseType"),
            "postedDate": row["PostedDate"], "responseDeadLine": deadline,
            "archiveDate": row.get("ArchiveDate"), "naicsCode": row.get("NaicsCode"),
            "classificationCode": row.get("ClassificationCode"), "setAsideCode": row.get("SetASideCode"),
            "setAside": row.get("SetASide"), "department": row.get("Department/Ind.Agency"),
            "subTier": row.get("Sub-Tier"), "office": row.get("Office"), "fullParentPathCode": row.get("CGAC"),
            "placeOfPerformance": {"city": {"name": row.get("PopCity")}, "state": {"code": row.get("PopState")}},
            "uiLink": f"https://sam.gov/workspace/contract/opp/{notice}/view",
            "descriptionText": row["Description"][:10000], "extractPublishedAt": stamp.isoformat(),
        })
    if not records:
        raise ValueError("No eligible recent notices in SAM.gov daily file")
    return list(records.values()), stamp


def scheduled_extract(params, max_pages):
    limit = min(2000, int(params["limit"]) * int(max_pages or 1))
    with urllib.request.urlopen(EXTRACT_URL, timeout=12) as response:
        return read_extract(response, datetime.now(timezone.utc), limit, params["ptype"])
