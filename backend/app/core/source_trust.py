"""
Source trust classification helpers.

These helpers are intentionally conservative:
- "official" means the record's link is on a verified government or
  intergovernmental domain (see app.core.domain_trust).
- Trust is decided by the real domain only. Feed titles, source labels and
  "verified" flags inside payloads are never trusted: they are easy to spoof.
- In official-only mode, every non-official record is treated as unverified
  and hidden from user-facing views.
"""

from __future__ import annotations

from typing import Any, Optional

from app.core.domain_trust import OFFICIAL_DOMAINS, assess_url, parse_host

# Kept for backwards compatibility with older imports.
OFFICIAL_HOSTS = set(OFFICIAL_DOMAINS)

# Feeds the crawler is allowed to ingest in official-only mode. The crawler
# additionally checks that each feed URL and every entry link really are on an
# official domain, so these names only select feeds - they never grant trust.
OFFICIAL_FEEDS = {
    "cisa cyber alerts",
    "un news - peace and security",
    "reliefweb updates",
    "usgs significant earthquakes",
    "usgs m4.5+ earthquakes",
    "gdacs disaster alerts",
    "nasa eonet natural events",
    "who disease outbreak news",
}


def normalize_host(url: Optional[str]) -> str:
    host, _ = parse_host(url)
    return host


def _record_url(source_url: Optional[str], raw_data: Any) -> Optional[str]:
    if source_url:
        return source_url
    raw = raw_data if isinstance(raw_data, dict) else {}
    return raw.get("entry_link") or None


def classify_source(source: Any, source_url: Optional[str], raw_data: Any = None) -> dict[str, str]:
    """Return a conservative trust classification for a stored event source."""
    url = _record_url(source_url, raw_data)
    verdict = assess_url(url)
    host = verdict["host"] or ""
    category = verdict["category"]

    if category == "official":
        return {
            "source_domain": host,
            "source_status": "official",
            "source_status_reason": verdict["reason"],
        }
    if category == "suspicious":
        return {
            "source_domain": host,
            "source_status": "suspicious",
            "source_status_reason": verdict["reason"],
        }

    source_name = str(getattr(source, "value", source) or "").strip().lower()
    if source_name in {"manual", "agent"}:
        reason = "Manually entered or automation-generated record requires review"
    else:
        reason = verdict["reason"]
    return {
        "source_domain": host,
        "source_status": "unverified",
        "source_status_reason": reason,
    }


def is_verified_source(source: Any, source_url: Optional[str], raw_data: Any = None, credibility_score: float = 0.0) -> bool:
    """Decide whether a record is verified enough to mark as verified in the UI."""
    return classify_source(source, source_url, raw_data)["source_status"] == "official"
