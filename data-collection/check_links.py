#!/usr/bin/env python3
"""
YojanaSathi Link & Deadline Checker
-----------------------------------
Checks all approved live schemes from GET /api/schemes:
1. Parses explicit calendar deadlines in eligibility.deadline and auto-expires past dates.
2. Verifies HTTP liveness (HEAD -> GET fallback) with .gov.in / WAF 403 awareness so
   Indian government firewalls are never falsely expired.
3. Stamps lastVerifiedAt on live schemes and expires hard 404/410 links or 3x unreachable URLs.

Usage:
  INGEST_KEY=... python data-collection/check_links.py --api-base https://yojanasathi-qid8.onrender.com
"""

import argparse
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import requests

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

EVERGREEN_WORDS = (
    "open", "rolling", "ongoing", "year-round", "year round", "varies",
    "always", "continuous", "check portal", "tba", "tbd", "active"
)

# Domains known to return HTTP 403 to automated bots while working fine in browsers
WAF_PROTECTED_SUFFIXES = (".gov.in", ".nic.in", ".ac.in", ".edu.in", ".org.in")

MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}


def parse_deadline(raw: Any) -> Optional[datetime]:
    """Extract an explicit calendar deadline if one is clearly stated; return None if evergreen/ambiguous."""
    if not raw or not isinstance(raw, str):
        return None
    text = raw.strip()
    low = text.lower()
    if any(w in low for w in EVERGREEN_WORDS):
        return None

    # YYYY-MM-DD
    m = re.search(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b", text)
    if m:
        try:
            return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), tzinfo=timezone.utc)
        except ValueError:
            pass

    # DD/MM/YYYY or DD-MM-YYYY
    m = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b", text)
    if m:
        try:
            return datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)), tzinfo=timezone.utc)
        except ValueError:
            pass

    # DD Mon YYYY (e.g., 31 Mar 2026)
    m = re.search(r"\b(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b", text)
    if m and m.group(2).lower() in MONTHS:
        try:
            return datetime(int(m.group(3)), MONTHS[m.group(2).lower()], int(m.group(1)), tzinfo=timezone.utc)
        except ValueError:
            pass

    # Mon DD, YYYY (e.g., March 31, 2026)
    m = re.search(r"\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b", text)
    if m and m.group(1).lower() in MONTHS:
        try:
            return datetime(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2)), tzinfo=timezone.utc)
        except ValueError:
            pass

    return None


def check_one_scheme(scheme: Dict[str, Any], now_utc: datetime) -> Dict[str, Any]:
    sid = scheme["id"]
    link = (scheme.get("link") or "").strip()
    elig = scheme.get("eligibility") or {}
    now_iso = now_utc.isoformat().replace("+00:00", "Z")

    # 1. Check explicit deadline first
    dl = parse_deadline(elig.get("deadline"))
    if dl and dl < (now_utc - timedelta(days=1)):
        return {
            "id": sid,
            "linkStatus": "expired",
            "verifiedAt": now_iso,
            "expireReason": f"Deadline passed ({elig.get('deadline')})",
        }

    # 2. Validate URL structure
    if not re.match(r"^https?://", link, re.IGNORECASE):
        return {
            "id": sid,
            "linkStatus": "dead",
            "verifiedAt": now_iso,
            "expireReason": "Invalid or missing URL",
        }

    host = (urlparse(link).hostname or "").lower()
    headers = {"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8"}

    # 3. Gentle HTTP check (HEAD -> GET fallback)
    try:
        r = requests.head(link, headers=headers, allow_redirects=True, timeout=10)
        code = r.status_code
        if code in (403, 405, 501, 400):
            r = requests.get(link, headers=headers, allow_redirects=True, timeout=12, stream=True)
            code = r.status_code
            r.close()

        if 200 <= code < 400:
            return {"id": sid, "linkStatus": "ok", "httpCode": code, "verifiedAt": now_iso}
        if code in (404, 410):
            return {
                "id": sid,
                "linkStatus": "dead",
                "httpCode": code,
                "verifiedAt": now_iso,
                "expireReason": f"HTTP {code} Not Found",
            }
        if code == 403 and host.endswith(WAF_PROTECTED_SUFFIXES):
            # Official govt/academic portal with bot WAF — keep alive and mark verified
            return {"id": sid, "linkStatus": "ok", "httpCode": code, "verifiedAt": now_iso}

        return {"id": sid, "linkStatus": "transient", "httpCode": code, "verifiedAt": now_iso}
    except requests.RequestException:
        return {"id": sid, "linkStatus": "transient", "verifiedAt": now_iso}


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify live scheme links and expire past deadlines.")
    parser.add_argument("--api-base", default=os.environ.get("API_BASE", "https://yojanasathi-qid8.onrender.com"))
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    api_base = args.api_base.rstrip("/")
    ingest_key = os.environ.get("INGEST_KEY", "")
    if not args.dry_run and not ingest_key:
        print("ERROR: INGEST_KEY environment variable is required.", file=sys.stderr)
        sys.exit(1)

    print(f"Fetching live schemes from {api_base}/api/schemes ...")
    resp = requests.get(f"{api_base}/api/schemes", timeout=60)
    resp.raise_for_status()
    schemes = resp.json()
    print(f"Checking {len(schemes)} live schemes with {args.workers} workers ...")

    now_utc = datetime.now(timezone.utc)
    updates: List[Dict[str, Any]] = []
    ok_cnt = dead_cnt = trans_cnt = 0

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = [pool.submit(check_one_scheme, s, now_utc) for s in schemes]
        for fut in as_completed(futs):
            res = fut.result()
            updates.append(res)
            if res.get("expireReason"):
                dead_cnt += 1
            elif res.get("linkStatus") == "ok":
                ok_cnt += 1
            else:
                trans_cnt += 1

    print(f"Summary -> Live OK: {ok_cnt} | Expired/Dead: {dead_cnt} | Transient: {trans_cnt}")
    if args.dry_run:
        return

    verify_url = f"{api_base}/api/verify-links"
    headers = {"x-ingest-key": ingest_key, "Content-Type": "application/json"}
    chunk_size = 50
    for i in range(0, len(updates), chunk_size):
        batch = updates[i : i + chunk_size]
        r = requests.post(verify_url, headers=headers, json={"updates": batch}, timeout=45)
        r.raise_for_status()
        print(f"  Batch {i // chunk_size + 1}: {r.json()}")

    print("Link & deadline verification complete.")


if __name__ == "__main__":
    main()
