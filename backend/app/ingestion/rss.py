"""
SHARVAGYA.AI — RSS Feed Ingestion
Fetches and parses RSS/Atom feeds from conflict and geopolitical news sources.
"""

import asyncio
import html
import json
import re

import feedparser
import httpx
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from email.utils import parsedate_to_datetime

from app.core.config import settings
from app.core.domain_trust import assess_url, is_official_url
from app.core.source_trust import OFFICIAL_FEEDS, normalize_host
from app.core.logging import get_logger

logger = get_logger(__name__)

# Curated list of feeds. Every URL is checked against app.core.domain_trust
# before fetching; in official-only mode only official-domain feeds run.
DEFAULT_FEEDS = [
    {"name": "UN News - Peace and Security", "url": "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml", "credibility": 0.9, "kind": "rss"},
    {"name": "GDACS Disaster Alerts", "url": "https://www.gdacs.org/xml/rss.xml", "credibility": 0.95, "kind": "rss", "all_relevant": True},
    {
        "name": "CISA Cyber Alerts",
        "url": "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
        "credibility": 1.0,
        "kind": "cisa_kev",
    },
    {"name": "Crisis Group", "url": "https://www.crisisgroup.org/rss.xml", "credibility": 0.88, "kind": "rss"},
    {"name": "Al Jazeera", "url": "https://www.aljazeera.com/xml/rss/all.xml", "credibility": 0.7, "kind": "rss"},
    {"name": "BBC World", "url": "https://feeds.bbci.co.uk/news/world/rss.xml", "credibility": 0.8, "kind": "rss"},
    {
        "name": "NASA EONET Natural Events",
        "url": "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=60",
        "credibility": 0.95,
        "kind": "eonet",
    },
    {
        "name": "USGS Significant Earthquakes",
        "url": "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_day.geojson",
        "credibility": 1.0,
        "kind": "geojson",
    },
    {
        "name": "USGS M4.5+ Earthquakes",
        "url": "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson",
        "credibility": 1.0,
        "kind": "geojson",
    },
]

CRAWLER_USER_AGENT = "SHARVAGYA.AI-crawler/2.0 (+https://github.com/SHASHWAT-MISHRA-997/SHARVAGYA.AI)"
MAX_FEED_BYTES = 5 * 1024 * 1024
FEED_CONCURRENCY = 4
FEED_TIMEOUT = httpx.Timeout(20.0, connect=8.0)
# Items older than this are never presented as live news (stale feeds exist).
MAX_ENTRY_AGE = timedelta(days=30)

# Keywords for relevance filtering
RELEVANCE_KEYWORDS = [
    "conflict", "war", "military", "attack", "bombing", "protest",
    "crisis", "sanctions", "terrorism", "insurgency", "ceasefire",
    "displacement", "refugees", "humanitarian", "violence", "troops",
    "coup", "uprising", "blockade", "missile", "drone", "airstrike",
    "explosion", "clash", "rebel", "militia", "peacekeeping",
    "nuclear", "chemical", "cyber attack", "embargo", "genocide",
    "cyber", "ransomware", "vulnerability", "cve", "hack", "exploit",
]


_TAG_RE = re.compile(r"<[^>]+>")


def _clean_text(value: str) -> str:
    """Strip HTML markup from feed text (feeds are untrusted input)."""
    text = _TAG_RE.sub(" ", str(value or ""))
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _is_relevant(title: str, summary: str = "") -> bool:
    """Check if an article is relevant to conflict/geopolitical monitoring."""
    text = f"{title} {summary}".lower()
    return any(keyword in text for keyword in RELEVANCE_KEYWORDS)


def _classify_from_text(title: str, summary: str = "") -> str:
    """Classify event type from article text."""
    text = f"{title} {summary}".lower()
    if any(w in text for w in ["terror", "bombing", "suicide", "isis", "al-qaeda", "explosive"]):
        return "terrorism"
    elif any(w in text for w in ["war", "military", "troops", "battle", "airstrike", "missile"]):
        return "conflict"
    elif any(w in text for w in ["protest", "demonstrat", "rally", "march", "uprising"]):
        return "protest"
    elif any(w in text for w in ["earthquake", "hurricane", "flood", "tsunami", "cyclone"]):
        return "natural_disaster"
    elif any(w in text for w in ["cyber", "hack", "data breach", "ransomware"]):
        return "cyber"
    elif any(w in text for w in ["sanction", "embargo", "trade", "economic"]):
        return "economic"
    elif any(w in text for w in ["election", "coup", "political", "government", "diplomacy"]):
        return "political"
    elif any(w in text for w in ["disrupt", "supply chain", "shortage", "blockade"]):
        return "disruption"
    return "other"


def _estimate_severity(title: str, summary: str = "") -> int:
    """Estimate event severity from text (1-10)."""
    text = f"{title} {summary}".lower()
    severity = 3
    high_severity = ["killed", "dead", "massacre", "genocide", "nuclear", "war"]
    mid_severity = ["attack", "bombing", "explosion", "clash", "troops", "missile"]
    low_severity = ["protest", "sanctions", "diplomatic", "talks", "ceasefire"]
    if any(w in text for w in high_severity):
        severity = max(severity, 8)
    elif any(w in text for w in mid_severity):
        severity = max(severity, 6)
    elif any(w in text for w in low_severity):
        severity = max(severity, 4)
    return min(10, severity)


def _parse_date(entry) -> Optional[datetime]:
    """Parse date from feed entry."""
    date_str = entry.get("published") or entry.get("updated")
    if not date_str:
        return None
    try:
        dt = parsedate_to_datetime(date_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _safe_float(value: Any) -> Optional[float]:
    if value in (None, ""):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _parse_entry_coordinates(entry: Any) -> tuple[Optional[float], Optional[float]]:
    lat = _safe_float(entry.get("geo_lat") or entry.get("lat") or entry.get("latitude"))
    lon = _safe_float(
        entry.get("geo_long")
        or entry.get("geo_lon")
        or entry.get("long")
        or entry.get("lon")
        or entry.get("longitude")
    )
    if lat is not None and lon is not None:
        return lat, lon

    georss_point = entry.get("georss_point") or entry.get("point")
    if isinstance(georss_point, str):
        parts = [part.strip() for part in georss_point.replace(",", " ").split() if part.strip()]
        if len(parts) >= 2:
            parsed_lat = _safe_float(parts[0])
            parsed_lon = _safe_float(parts[1])
            if parsed_lat is not None and parsed_lon is not None:
                return parsed_lat, parsed_lon

    where = entry.get("where")
    if isinstance(where, dict):
        parsed_lat = _safe_float(where.get("lat"))
        parsed_lon = _safe_float(where.get("lon") or where.get("lng") or where.get("long"))
        if parsed_lat is not None and parsed_lon is not None:
            return parsed_lat, parsed_lon

    return None, None


US_STATES = {
    "AL": "Alabama",
    "AK": "Alaska",
    "AZ": "Arizona",
    "AR": "Arkansas",
    "CA": "California",
    "CO": "Colorado",
    "CT": "Connecticut",
    "DE": "Delaware",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "ID": "Idaho",
    "IL": "Illinois",
    "IN": "Indiana",
    "IA": "Iowa",
    "KS": "Kansas",
    "KY": "Kentucky",
    "LA": "Louisiana",
    "ME": "Maine",
    "MD": "Maryland",
    "MA": "Massachusetts",
    "MI": "Michigan",
    "MN": "Minnesota",
    "MS": "Mississippi",
    "MO": "Missouri",
    "MT": "Montana",
    "NE": "Nebraska",
    "NV": "Nevada",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NM": "New Mexico",
    "NY": "New York",
    "NC": "North Carolina",
    "ND": "North Dakota",
    "OH": "Ohio",
    "OK": "Oklahoma",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "SD": "South Dakota",
    "TN": "Tennessee",
    "TX": "Texas",
    "UT": "Utah",
    "VT": "Vermont",
    "VA": "Virginia",
    "WA": "Washington",
    "WV": "West Virginia",
    "WI": "Wisconsin",
    "WY": "Wyoming",
    "PR": "Puerto Rico",
}
US_STATE_NAMES = {name.lower() for name in US_STATES.values()}


def _extract_place_segments(place: str) -> tuple[Optional[str], Optional[str], Optional[str]]:
    text = (place or "").strip()
    if not text:
        return None, None, None

    location_text = text.split(" of ", 1)[-1].strip()
    segments = [segment.strip() for segment in location_text.split(",") if segment.strip()]
    if not segments:
        return text, None, None

    if len(segments) == 1:
        return segments[0], None, None

    city = segments[0]
    country = segments[-1]
    region = ", ".join(segments[1:-1]) or None
    # USGS writes US places as "Town, CA" / "Town, Alaska". A two-letter state
    # code is NOT a country code ("CA" is California, not Canada).
    state = US_STATES.get(country.upper()) or (country if country.lower() in US_STATE_NAMES else None)
    if state:
        return city, state, "United States"
    return city, region, country


def _magnitude_to_severity(magnitude: float) -> int:
    if magnitude >= 8.0:
        return 10
    if magnitude >= 7.0:
        return 9
    if magnitude >= 6.0:
        return 8
    if magnitude >= 5.0:
        return 7
    if magnitude >= 4.0:
        return 6
    if magnitude >= 3.0:
        return 5
    return 4


async def _fetch_geojson_feed(client: httpx.AsyncClient, feed_config: Dict, max_per_feed: int) -> List[Dict]:
    body = await _safe_fetch(
        client,
        feed_config["url"],
        accept="application/geo+json, application/json;q=0.9, */*;q=0.8",
    )
    payload = json.loads(body)

    features = payload.get("features", [])[:max_per_feed]
    events: List[Dict] = []

    for feature in features:
        properties = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}
        coordinates = geometry.get("coordinates") or []
        magnitude = _safe_float(properties.get("mag")) or 0.0
        place = str(properties.get("place") or "").strip()
        city, region, country = _extract_place_segments(place)

        event_time_ms = properties.get("time")
        updated_time_ms = properties.get("updated")
        event_date = None
        updated_at = None
        if isinstance(event_time_ms, (int, float)):
            event_date = datetime.fromtimestamp(event_time_ms / 1000.0, tz=timezone.utc)
        if isinstance(updated_time_ms, (int, float)):
            updated_at = datetime.fromtimestamp(updated_time_ms / 1000.0, tz=timezone.utc)

        detail_url = properties.get("url") or properties.get("detail") or feed_config["url"]
        if not is_official_url(detail_url):
            continue

        longitude = _safe_float(coordinates[0]) if len(coordinates) > 0 else None
        latitude = _safe_float(coordinates[1]) if len(coordinates) > 1 else None
        if latitude is None or longitude is None:
            continue

        severity = _magnitude_to_severity(magnitude)
        title = str(properties.get("title") or f"USGS Earthquake: {place or 'Unknown location'}").strip()

        events.append({
            "title": title[:512],
            "description": properties.get("title") or place or "USGS earthquake event",
            "event_type": "natural_disaster",
            "source": "rss",
            "source_url": detail_url,
            "source_id": f"usgs-{feature.get('id') or properties.get('code') or title[:120]}",
            "country": country,
            "region": region,
            "city": city,
            "latitude": latitude,
            "longitude": longitude,
            "severity": severity,
            "confidence": 0.95,
            "credibility_score": feed_config.get("credibility", 1.0),
            "event_date": event_date,
            "tags": [value for value in [
                "earthquake",
                feed_config["name"],
                f"magnitude_{magnitude:.1f}" if magnitude else None,
                "tsunami" if properties.get("tsunami") else None,
            ] if value][:10],
            "raw_data": {
                "source": "rss",
                "feed": feed_config["name"],
                "feed_url": feed_config["url"],
                "published_at": event_date.isoformat() if event_date else None,
                "updated_at": updated_at.isoformat() if updated_at else None,
                "entry_link": properties.get("url") or None,
                "place": place or None,
                "magnitude": magnitude,
                "felt_reports": properties.get("felt"),
                "tsunami": properties.get("tsunami"),
                "source_time_kind": "observed",
                "coordinates": coordinates[:3],
            },
        })

    logger.info("geojson_feed_parsed", feed=feed_config["name"], entries_found=len(events))
    return events


async def _fetch_cisa_kev(client: httpx.AsyncClient, feed_config: Dict, max_per_feed: int) -> List[Dict]:
    """CISA Known Exploited Vulnerabilities catalog (official cisa.gov JSON).

    Each entry is a vulnerability CISA has confirmed is being exploited in the
    wild. Only entries added within MAX_ENTRY_AGE are used, newest first.
    """
    body = await _safe_fetch(client, feed_config["url"], accept="application/json")
    payload = json.loads(body)
    cutoff = datetime.now(timezone.utc) - MAX_ENTRY_AGE
    items = []
    for vuln in payload.get("vulnerabilities") or []:
        cve = str(vuln.get("cveID") or "").strip()
        if not re.fullmatch(r"CVE-\d{4}-\d{4,7}", cve):
            continue
        try:
            added = datetime.strptime(str(vuln.get("dateAdded")), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if added < cutoff:
            continue
        items.append((added, cve, vuln))
    items.sort(key=lambda item: item[0], reverse=True)

    events: List[Dict] = []
    for added, cve, vuln in items[:max_per_feed]:
        vendor = _clean_text(vuln.get("vendorProject", ""))
        product = _clean_text(vuln.get("product", ""))
        name = _clean_text(vuln.get("vulnerabilityName", "")) or f"{vendor} {product} vulnerability"
        description = _clean_text(vuln.get("shortDescription", ""))
        action = _clean_text(vuln.get("requiredAction", ""))
        ransomware = str(vuln.get("knownRansomwareCampaignUse") or "").lower() == "known"
        events.append({
            "title": f"{cve}: {name}"[:512],
            "description": (f"{description} Required action: {action}" if action else description)[:2000] or None,
            "event_type": "cyber",
            "source": "rss",
            "source_url": f"https://nvd.nist.gov/vuln/detail/{cve}",
            "source_id": f"cisa-kev-{cve}",
            "country": None,
            "latitude": None,
            "longitude": None,
            "severity": 9 if ransomware else 8,
            "confidence": 0.95,
            "credibility_score": feed_config.get("credibility", 1.0),
            "event_date": added,
            "tags": [tag for tag in ["cisa-kev", "actively-exploited", vendor[:64], product[:64], "ransomware" if ransomware else None] if tag][:10],
            "raw_data": {
                "source": "rss",
                "feed": feed_config["name"],
                "feed_url": feed_config["url"],
                "published_at": added.isoformat(),
                "entry_link": f"https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext={cve}",
                "cve": cve,
                "due_date": vuln.get("dueDate"),
                "known_ransomware_use": ransomware,
                "source_time_kind": "published",
            },
        })
    logger.info("cisa_kev_parsed", entries_found=len(items), accepted=len(events))
    return events


EONET_CATEGORY_LABEL = {
    "wildfires": "Wildfire",
    "severeStorms": "Severe storm",
    "volcanoes": "Volcano",
    "floods": "Flood",
    "earthquakes": "Earthquake",
    "landslides": "Landslide",
    "seaLakeIce": "Sea and lake ice",
    "drought": "Drought",
    "dustHaze": "Dust and haze",
    "snow": "Snow",
    "tempExtremes": "Temperature extreme",
    "manmade": "Man-made event",
    "waterColor": "Water colour",
}
EONET_SEVERITY = {"volcanoes": 7, "severeStorms": 7, "floods": 7, "wildfires": 6, "landslides": 6, "earthquakes": 6, "drought": 5, "tempExtremes": 5}


async def _fetch_eonet(client: httpx.AsyncClient, feed_config: Dict, max_per_feed: int) -> List[Dict]:
    """NASA Earth Observatory Natural Event Tracker (official, free, no key)."""
    body = await _safe_fetch(client, feed_config["url"], accept="application/json")
    payload = json.loads(body)
    cutoff = datetime.now(timezone.utc) - MAX_ENTRY_AGE
    events: List[Dict] = []

    for item in payload.get("events") or []:
        geometry = [g for g in (item.get("geometry") or []) if g.get("type") == "Point"]
        if not geometry:
            continue
        latest = geometry[-1]
        try:
            observed = datetime.fromisoformat(str(latest.get("date")).replace("Z", "+00:00"))
        except ValueError:
            continue
        if observed < cutoff:
            continue
        coordinates = latest.get("coordinates") or []
        longitude = _safe_float(coordinates[0]) if len(coordinates) > 0 else None
        latitude = _safe_float(coordinates[1]) if len(coordinates) > 1 else None
        if latitude is None or longitude is None:
            continue

        category = ((item.get("categories") or [{}])[0] or {}).get("id") or "other"
        if category in {"seaLakeIce", "waterColor", "snow"}:
            continue  # not a risk signal for people or operations
        title = _clean_text(item.get("title", ""))
        eonet_link = str(item.get("link") or "").strip()
        # Prefer the originating agency's page when it is an official domain.
        source_link = next(
            (str(src.get("url")) for src in item.get("sources") or [] if is_official_url(src.get("url"))),
            eonet_link,
        )
        if not title or not is_official_url(source_link):
            continue

        label = EONET_CATEGORY_LABEL.get(category, "Natural event")
        events.append({
            "title": title[:512],
            "description": f"{label} tracked by NASA EONET. Last observed {observed:%d %b %Y %H:%M} UTC.",
            "event_type": "natural_disaster",
            "source": "rss",
            "source_url": source_link,
            "source_id": f"eonet-{item.get('id')}",
            "country": None,
            "latitude": latitude,
            "longitude": longitude,
            "severity": EONET_SEVERITY.get(category, 5),
            "confidence": 0.9,
            "credibility_score": feed_config.get("credibility", 0.95),
            "event_date": observed,
            "tags": ["nasa-eonet", category, label.lower()],
            "raw_data": {
                "source": "rss",
                "feed": feed_config["name"],
                "feed_url": feed_config["url"],
                "published_at": observed.isoformat(),
                "entry_link": eonet_link,
                "category": category,
                "source_time_kind": "observed",
                "coordinates": coordinates[:2],
            },
        })
        if len(events) >= max_per_feed:
            break

    logger.info("eonet_parsed", entries_found=len(payload.get("events") or []), accepted=len(events))
    return events


class FeedRejected(Exception):
    """Raised when a feed response fails a safety check."""


async def _safe_fetch(client: httpx.AsyncClient, url: str, *, accept: str) -> bytes:
    """GET a feed with a size cap, and refuse redirects that leave the
    trusted domain tier of the original feed (e.g. to a hijacked host)."""
    expected = assess_url(url)["category"]
    async with client.stream("GET", url, headers={"Accept": accept}) as response:
        final_url = str(response.url)
        if final_url != url and assess_url(final_url)["category"] != expected:
            raise FeedRejected(f"redirected off trusted domain to {normalize_host(final_url)}")
        if response.status_code != 200:
            raise FeedRejected(f"HTTP {response.status_code}")
        declared = response.headers.get("content-length")
        if declared and declared.isdigit() and int(declared) > MAX_FEED_BYTES:
            raise FeedRejected("feed too large")
        chunks: list[bytes] = []
        size = 0
        async for chunk in response.aiter_bytes():
            size += len(chunk)
            if size > MAX_FEED_BYTES:
                raise FeedRejected("feed too large")
            chunks.append(chunk)
    return b"".join(chunks)


def _parse_rss_entries(feed_config: Dict, content: bytes, max_per_feed: int) -> List[Dict]:
    parsed = feedparser.parse(content)
    entries = parsed.entries[:max_per_feed]
    feed_category = assess_url(feed_config["url"])["category"]
    events: List[Dict] = []

    for entry in entries:
        title = _clean_text(entry.get("title", ""))
        summary = _clean_text(entry.get("summary", ""))
        link = (entry.get("link") or "").strip() or None
        if link and link.startswith("http://") and assess_url("https://" + link[7:])["verified"]:
            # Same verified host, upgraded to an encrypted connection.
            link = "https://" + link[7:]

        published = _parse_date(entry)
        if published is None or published < datetime.now(timezone.utc) - MAX_ENTRY_AGE:
            continue

        if not title:
            continue
        if not feed_config.get("all_relevant") and not _is_relevant(title, summary):
            continue

        # The entry must live on the same trust tier as the feed itself; a
        # feed entry pointing to an unrelated or look-alike site is dropped.
        link_verdict = assess_url(link)
        if link_verdict["category"] == "suspicious":
            logger.warning("rss_entry_blocked", feed=feed_config["name"], host=link_verdict["host"])
            continue
        if feed_category == "official" and link_verdict["category"] != "official":
            continue

        event_type = _classify_from_text(title, summary)
        severity = _estimate_severity(title, summary)
        latitude, longitude = _parse_entry_coordinates(entry)
        # GDACS publishes the affected country in its own <gdacs:country> field;
        # it is trusted only when the feed also gives an ISO-3 code (sea areas
        # such as "Off E. Coast Of N. Island" have none and stay unset).
        country = None
        if str(entry.get("gdacs_iso3") or "").strip():
            country = _clean_text(entry.get("gdacs_country") or "")[:100] or None

        events.append({
            "title": title[:512],
            "description": summary[:2000] if summary else None,
            "event_type": event_type,
            "source": "rss",
            "source_url": link,
            "source_id": f"rss-{feed_config['name']}-{(entry.get('id') or link or title)[:160]}",
            "country": country,
            "latitude": latitude,
            "longitude": longitude,
            "severity": severity,
            "confidence": 0.5,
            "credibility_score": feed_config.get("credibility", 0.6),
            "event_date": published,
            "tags": [str(tag.get("term", ""))[:64] for tag in entry.get("tags", [])][:10],
            "raw_data": {
                "source": "rss",
                "feed": feed_config["name"],
                "feed_url": feed_config["url"],
                "author": entry.get("author"),
                "published_at": entry.get("published"),
                "updated_at": entry.get("updated"),
                "entry_link": link,
                "georss_point": entry.get("georss_point"),
                "geo_lat": latitude,
                "geo_lon": longitude,
            },
        })

    logger.info("rss_feed_parsed", feed=feed_config["name"], entries_found=len(entries), accepted=len(events))
    return events


async def _fetch_one_feed(client: httpx.AsyncClient, feed_config: Dict, max_per_feed: int, gate: asyncio.Semaphore) -> List[Dict]:
    async with gate:
        try:
            if assess_url(feed_config["url"])["category"] not in {"official", "trusted_media"}:
                raise FeedRejected("feed URL is not on a verified domain")
            kind = str(feed_config.get("kind", "rss")).lower()
            if kind == "geojson":
                return await _fetch_geojson_feed(client, feed_config, max_per_feed)
            if kind == "cisa_kev":
                return await _fetch_cisa_kev(client, feed_config, max_per_feed)
            if kind == "eonet":
                return await _fetch_eonet(client, feed_config, max_per_feed)
            content = await _safe_fetch(
                client,
                feed_config["url"],
                accept="application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
            )
            # feedparser is CPU-bound; keep the event loop responsive.
            return await asyncio.to_thread(_parse_rss_entries, feed_config, content, max_per_feed)
        except Exception as e:
            logger.warning("rss_feed_error", feed=feed_config["name"], error=str(e)[:300])
            return []


async def fetch_rss_events(
    feeds: List[Dict] = None,
    max_per_feed: int = 10,
) -> List[Dict]:
    """Fetch and parse events from all feeds concurrently (bounded)."""
    feeds = feeds or DEFAULT_FEEDS
    if settings.OFFICIAL_ONLY_MODE:
        feeds = [
            feed for feed in feeds
            if str(feed.get("name", "")).strip().lower() in OFFICIAL_FEEDS
            and is_official_url(feed.get("url"))
        ]
        if not feeds:
            logger.info("rss_official_only_no_feeds")
            return []

    gate = asyncio.Semaphore(FEED_CONCURRENCY)
    async with httpx.AsyncClient(
        timeout=FEED_TIMEOUT,
        follow_redirects=True,
        max_redirects=3,
        headers={"User-Agent": CRAWLER_USER_AGENT},
        limits=httpx.Limits(max_connections=FEED_CONCURRENCY * 2),
    ) as client:
        results = await asyncio.gather(*(_fetch_one_feed(client, feed, max_per_feed, gate) for feed in feeds))

    all_events = [event for batch in results for event in batch]
    logger.info("rss_total_fetched", count=len(all_events), feeds=len(feeds))
    return all_events
