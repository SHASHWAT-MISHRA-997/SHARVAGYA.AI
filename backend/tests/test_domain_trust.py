"""Anti-phishing / source verification regression tests.

Run: python -m pytest backend/tests -q
"""

import pytest

from app.core.domain_trust import assess_url
from app.core.event_evidence import classify_reference_link
from app.core.source_trust import classify_source


@pytest.mark.parametrize(
    "url,expected",
    [
        # Real official / intergovernmental domains
        ("https://www.cisa.gov/news-events/alerts", "official"),
        ("https://news.un.org/en/story/1", "official"),
        ("https://pib.gov.in/release", "official"),
        ("https://mausam.imd.gov.in/", "official"),
        ("https://who.int/x", "official"),
        ("https://www.gdacs.org/report.aspx?eventid=1", "official"),
        # Real established news domains
        ("https://www.bbc.co.uk/news/world", "trusted_media"),
        ("https://www.reuters.com/world/", "trusted_media"),
        ("https://timesofindia.indiatimes.com/x", "trusted_media"),
        # Look-alike / phishing domains
        ("https://reuters-news.co/breaking", "suspicious"),
        ("https://cisa-gov.com/alert", "suspicious"),
        ("https://bbc.co.uk.evil-site.net/a", "suspicious"),
        ("https://www.reuetrs.com/x", "suspicious"),
        ("https://re1iefweb.org/x", "suspicious"),
        ("https://xn--bbc-xyz.com/", "suspicious"),
        ("https://news.un.org@evil.com/x", "suspicious"),
        ("http://192.168.1.1/login", "suspicious"),
        ("https://who-int.org/covid", "suspicious"),
        ("https://fbi-alert.com", "suspicious"),
        ("https://bbc-news.live/x", "suspicious"),
        # Ordinary sites are unverified, not falsely flagged
        ("https://doctor-who.com/", "unverified"),
        ("https://abc-shop.com", "unverified"),
        ("https://statefarm.com", "unverified"),
        ("https://bbcgoodfood.com", "unverified"),
        ("https://example-blog.com/post", "unverified"),
        # Real domain over plain http is shown but never certified
        ("http://www.cisa.gov/x", "unverified"),
        ("javascript:alert(1)", "unverified"),
        ("", "unverified"),
    ],
)
def test_assess_url(url, expected):
    assert assess_url(url)["category"] == expected


def test_official_name_on_fake_domain_is_not_verified():
    """A spoofed display name must never make a link official."""
    link = classify_reference_link(
        "https://un-news-official.com/story",
        title="UN News",
        source="UN News - Peace and Security",
        raw={"feed": "UN News - Peace and Security", "verified": True},
    )
    assert link["verified"] is False
    assert link["category"] == "suspicious"


def test_spoofed_feed_name_does_not_make_event_official():
    trust = classify_source("rss", "https://random-site.example/post", {"feed": "CISA Cyber Alerts"})
    assert trust["source_status"] == "unverified"


def test_official_event_is_official():
    trust = classify_source("rss", "https://www.cisa.gov/news-events/alerts/x", {"feed": "CISA Cyber Alerts"})
    assert trust["source_status"] == "official"


def test_youtube_only_trusted_via_real_feed_domain():
    spoofed = classify_reference_link(
        "https://www.youtube.com/watch?v=1", source="BBC World", raw={"feed": "BBC World"}
    )
    assert spoofed["verified"] is False
    genuine = classify_reference_link(
        "https://www.youtube.com/watch?v=1",
        source="BBC World",
        raw={"feed": "BBC World", "feed_url": "https://feeds.bbci.co.uk/news/world/rss.xml"},
    )
    assert genuine["verified"] is True
