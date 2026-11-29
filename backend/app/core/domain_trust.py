"""
SHARVAGYA.AI - Domain trust and anti-phishing checks.

Single source of truth for deciding whether a link is official, trusted media,
unverified or suspicious. Trust is decided ONLY by the real domain of the URL,
never by a display name, feed title or a "verified" flag inside a payload:
names are trivially spoofed ("UN News", "Reuters Official"), domains are not.

A link is marked suspicious when its domain imitates a known official or
trusted brand (e.g. reuters-news.co, cisa-gov.com, bbc.co.uk.example.net,
paypa1.com style digit swaps, punycode homographs).
"""

from __future__ import annotations

import ipaddress
import re
from functools import lru_cache
from typing import Optional
from urllib.parse import urlsplit

# ── Official government / intergovernmental domains ──
# Exact registrable domains (subdomains are included automatically).
OFFICIAL_DOMAINS: frozenset[str] = frozenset({
    # United Nations system & intergovernmental bodies
    "un.org", "news.un.org", "reliefweb.int", "who.int", "unicef.org", "unhcr.org",
    "wfp.org", "unocha.org", "ochaopt.org", "undp.org", "unesco.org", "ilo.org",
    "iaea.org", "imf.org", "worldbank.org", "wto.org", "nato.int", "osce.org",
    "icrc.org", "ifrc.org", "redcross.org", "europa.eu", "coe.int", "oecd.org",
    "interpol.int", "icc-cpi.int", "icj-cij.org", "au.int", "asean.org",
    "gdacs.org", "wmo.int",
    # Well-known government agencies whose domains are not under a gov suffix
    "cert-in.org.in", "ncsc.gov.uk", "enisa.europa.eu",
})

# Government-only DNS suffixes (only governments can register under these).
OFFICIAL_SUFFIXES: tuple[str, ...] = (
    ".gov", ".mil", ".gov.in", ".nic.in", ".gov.uk", ".mod.uk", ".gc.ca",
    ".gov.au", ".govt.nz", ".gouv.fr", ".bund.de", ".go.jp", ".gov.sg",
    ".gov.za", ".gov.br", ".gob.mx", ".gov.il", ".gov.ae", ".gov.sa",
    ".go.kr", ".gov.cn", ".gov.pk", ".gov.bd", ".gov.lk", ".gov.np",
    ".admin.ch", ".overheid.nl", ".government.se", ".regjeringen.no",
)

# ── Established news organisations ──
TRUSTED_MEDIA_DOMAINS: frozenset[str] = frozenset({
    "apnews.com", "reuters.com", "reutersagency.com", "bbc.com", "bbc.co.uk", "bbci.co.uk",
    "aljazeera.com", "bloomberg.com", "ft.com", "france24.com", "dw.com",
    "thehindu.com", "indianexpress.com", "hindustantimes.com", "ndtv.com",
    "theguardian.com", "washingtonpost.com", "wsj.com", "nytimes.com",
    "npr.org", "pbs.org", "abc.net.au", "cbc.ca", "nhk.or.jp", "afp.com",
    "economist.com", "sipri.org", "crisisgroup.org", "cfr.org", "cnn.com",
    "indiatimes.com", "ptinews.com", "aninews.in", "thewire.in", "scroll.in",
})

SEARCH_DOMAINS: frozenset[str] = frozenset({"google.com", "news.google.com", "bing.com", "duckduckgo.com"})
VIDEO_DOMAINS: frozenset[str] = frozenset({"youtube.com", "youtu.be", "vimeo.com"})
REFERENCE_DOMAINS: frozenset[str] = frozenset({"wikipedia.org"})

# Brand labels that phishers imitate, mapped to their real domains.
_PROTECTED_BRANDS: dict[str, tuple[str, ...]] = {}


def _register_brand(label: str, domain: str) -> None:
    _PROTECTED_BRANDS.setdefault(label, tuple())
    _PROTECTED_BRANDS[label] = tuple(sorted(set(_PROTECTED_BRANDS[label]) | {domain}))


for _domain in sorted(OFFICIAL_DOMAINS | TRUSTED_MEDIA_DOMAINS):
    _label = _domain.split(".")[0]
    if _label in {"news", "www"}:
        _label = _domain.split(".")[1]
    if len(_label) >= 3:
        _register_brand(_label, _domain)
for _label, _domain in (
    ("cisa", "cisa.gov"), ("usgs", "usgs.gov"), ("fema", "fema.gov"), ("cdc", "cdc.gov"),
    ("fbi", "fbi.gov"), ("whitehouse", "whitehouse.gov"),
    ("google", "google.com"), ("youtube", "youtube.com"), ("wikipedia", "wikipedia.org"),
    ("unitednations", "un.org"), ("un", "un.org"), ("certin", "cert-in.org.in"), ("pib", "pib.gov.in"),
    ("mea", "mea.gov.in"), ("ndma", "ndma.gov.in"), ("imd", "mausam.imd.gov.in"),
):
    _register_brand(_label, _domain)

# Short labels are only matched exactly (as a whole token) to avoid noise.
_MIN_FUZZY_LEN = 6
# Brands of 4 letters or fewer ("who", "abc", "bbc") are common words, so they
# only count as impersonation together with a bait word or their real suffix.
_SHORT_BRAND_LEN = 4
_BAIT_WORDS = frozenset({
    "gov", "govt", "official", "news", "int", "org", "alert", "alerts", "verify",
    "secure", "login", "update", "support", "breaking", "live", "world", "help",
})

_CONFUSABLES = str.maketrans({"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "|": "l"})

CATEGORY_RANK = {
    "official": 0,
    "trusted_media": 1,
    "reference": 2,
    "unverified": 3,
    "search": 4,
    "suspicious": 9,
}


def _domain_match(host: str, domain: str) -> bool:
    return host == domain or host.endswith("." + domain)


def _normalise_label(label: str) -> str:
    text = label.lower().translate(_CONFUSABLES)
    text = text.replace("rn", "m").replace("vv", "w")
    return re.sub(r"[^a-z]", "", text)


def _edit_distance_at_most_one(a: str, b: str) -> bool:
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        diffs = [i for i in range(len(a)) if a[i] != b[i]]
        if len(diffs) == 1:
            return True
        # adjacent transposition (e.g. "reuetrs")
        return len(diffs) == 2 and diffs[1] == diffs[0] + 1 and a[diffs[0]] == b[diffs[1]] and a[diffs[1]] == b[diffs[0]]
    shorter, longer = (a, b) if len(a) < len(b) else (b, a)
    for i in range(len(longer)):
        if longer[:i] + longer[i + 1:] == shorter:
            return True
    return False


def parse_host(url: Optional[str]) -> tuple[str, Optional[str]]:
    """Return (host, problem). host is lower-case without a leading 'www.'.

    problem is a human-readable reason when the URL itself is unsafe
    (credentials in URL, raw IP address, odd port, non-web scheme ...).
    """
    text = str(url or "").strip()
    if not text:
        return "", "Missing URL"
    if len(text) > 2048 or any(ord(ch) < 32 for ch in text):
        return "", "Malformed URL"
    try:
        parts = urlsplit(text)
    except ValueError:
        return "", "Malformed URL"

    scheme = (parts.scheme or "").lower()
    if scheme not in {"http", "https"}:
        return "", f"Unsupported link type: {scheme or 'none'}"

    try:
        host = (parts.hostname or "").strip().lower().rstrip(".")
        port = parts.port
    except ValueError:
        return "", "Malformed URL"
    if not host:
        return "", "Missing host"
    if host.startswith("www."):
        host = host[4:]

    if parts.username or parts.password or "@" in (parts.netloc or ""):
        return host, "URL hides its real destination with an '@' (classic phishing trick)"
    try:
        ipaddress.ip_address(host)
        return host, "Link points to a raw IP address instead of a named website"
    except ValueError:
        pass
    if port not in (None, 80, 443):
        return host, f"Unusual port {port}"
    if scheme != "https":
        return host, "Not using a secure HTTPS connection"
    return host, None


@lru_cache(maxsize=4096)
def _lookalike_of(host: str) -> Optional[str]:
    """Return the real domain a host imitates, or None."""
    if any(label.startswith("xn--") for label in host.split(".")):
        return "an international (punycode) look-alike domain"

    raw_tokens = [tok for tok in re.split(r"[.\-_]", host) if tok]
    tokens = {_normalise_label(tok) for tok in raw_tokens}
    joined = _normalise_label(host.rsplit(".", 1)[0])

    for brand, domains in _PROTECTED_BRANDS.items():
        if any(_domain_match(host, d) for d in domains):
            continue
        brand_norm = _normalise_label(brand)
        if not brand_norm:
            continue
        hit = brand_norm in tokens
        if hit and len(brand_norm) <= _SHORT_BRAND_LEN:
            real_labels = {_normalise_label(part) for d in domains for part in d.split(".")[1:]}
            other_tokens = tokens - {brand_norm}
            hit = bool(other_tokens & (_BAIT_WORDS | real_labels))
        if not hit and len(brand_norm) >= _MIN_FUZZY_LEN:
            hit = brand_norm in joined or any(
                len(tok) >= _MIN_FUZZY_LEN - 1 and _edit_distance_at_most_one(tok, brand_norm) for tok in tokens
            )
        if hit:
            return domains[0]
    return None


def _is_official_host(host: str) -> bool:
    return any(_domain_match(host, d) for d in OFFICIAL_DOMAINS) or any(
        host.endswith(suffix) for suffix in OFFICIAL_SUFFIXES
    )


@lru_cache(maxsize=8192)
def assess_url(url: Optional[str]) -> dict:
    """Classify a URL by its real domain.

    Returns {host, category, verified, reason, imitates}. category is one of
    official, trusted_media, reference, search, video, unverified, suspicious.
    """
    host, problem = parse_host(url)
    result = {"host": host or None, "imitates": None}

    if not host:
        return {**result, "category": "unverified", "verified": False, "reason": problem or "Missing URL"}

    if problem and ("phishing" in problem or "IP address" in problem):
        return {**result, "category": "suspicious", "verified": False, "reason": problem}

    official = _is_official_host(host)
    trusted = any(_domain_match(host, d) for d in TRUSTED_MEDIA_DOMAINS)

    if official or trusted:
        if problem:
            # Real domain but insecure transport: show it, do not certify it.
            return {**result, "category": "unverified", "verified": False, "reason": f"{host}: {problem}"}
        if official:
            return {**result, "category": "official", "verified": True, "reason": f"Official domain verified: {host}"}
        return {**result, "category": "trusted_media", "verified": True, "reason": f"Established news domain verified: {host}"}

    imitates = _lookalike_of(host)
    if imitates and imitates.startswith("an "):
        return {
            **result,
            "category": "suspicious",
            "verified": False,
            "reason": f"Suspicious: '{host}' uses international look-alike characters (homograph attack)",
        }
    if imitates:
        return {
            **result,
            "category": "suspicious",
            "verified": False,
            "imitates": imitates,
            "reason": f"Suspicious: '{host}' imitates {imitates} but is NOT the official site",
        }

    if any(_domain_match(host, d) for d in SEARCH_DOMAINS):
        return {**result, "category": "search", "verified": False, "reason": "Search tool link, not evidence"}
    if any(_domain_match(host, d) for d in VIDEO_DOMAINS):
        return {**result, "category": "video", "verified": False, "reason": "Video platform: uploader identity not verified"}
    if any(_domain_match(host, d) for d in REFERENCE_DOMAINS):
        return {**result, "category": "reference", "verified": False, "reason": "Encyclopedia reference (community edited)"}

    return {
        **result,
        "category": "unverified",
        "verified": False,
        "reason": problem or f"{host} is not on the verified official or news list",
    }


def is_official_url(url: Optional[str]) -> bool:
    return assess_url(url)["category"] == "official"


def is_suspicious_url(url: Optional[str]) -> bool:
    return assess_url(url)["category"] == "suspicious"


def trust_rank(url: Optional[str]) -> int:
    category = assess_url(url)["category"]
    return CATEGORY_RANK.get(category, 5)
