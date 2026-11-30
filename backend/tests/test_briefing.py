"""Briefing safety rules and UNHCR name matching."""

from app.services.briefing import _parse_points, _strip_speculation
from app.services.unhcr import _resolve_iso

FACTS = [
    {"id": "E1", "title": "M 7.4 - 295 km ESE of Attu Station, Alaska", "country": "United States", "type": "natural disaster",
     "severity": 9, "date": "2026-11-30T10:00:00+00:00", "url": "https://earthquake.usgs.gov/x", "event_id": "1"},
    {"id": "E2", "title": "M 6.8 - 8 km WNW of Nuevo Mexico, Mexico", "country": "Mexico", "type": "natural disaster",
     "severity": 8, "date": "2026-11-30T09:00:00+00:00", "url": "https://earthquake.usgs.gov/y", "event_id": "2"},
]
LEADERS = [{"country": "United States", "index": 85, "band": "severe", "trend": "rising"}]


def test_points_need_a_valid_citation():
    text = "- A magnitude 7.4 quake hit near Attu Station, Alaska [E1]\n- Something with no source\n- Bad id [E9]"
    points = _parse_points(text, FACTS, LEADERS)
    assert len(points) == 1
    assert points[0]["refs"] == ["E1"]


def test_points_with_invented_numbers_are_dropped():
    text = "- A 7.4 quake hit Alaska and killed 300 people [E1]\n- Mexico had a 6.8 quake [E2]"
    points = _parse_points(text, FACTS, LEADERS)
    assert [p["refs"] for p in points] == [["E2"]]


def test_index_numbers_from_the_risk_lines_are_allowed():
    points = _parse_points("- United States index is 85/100 after a 7.4 quake [E1]", FACTS, LEADERS)
    assert len(points) == 1


def test_speculation_is_removed():
    assert _strip_speculation("A 6.8 quake struck Mexico, raising concern for the region.") == "A 6.8 quake struck Mexico."
    assert _strip_speculation("Index is rising, indicating potential for future activity.") == "Index is rising."
    assert _strip_speculation("A quake hit Vanuatu.") == "A quake hit Vanuatu."


def test_unhcr_names_resolve():
    table = {
        "IRN": {"name": "Iran (Islamic Rep. of)"}, "USA": {"name": "United States of America"},
        "SYR": {"name": "Syrian Arab Rep."}, "SDN": {"name": "Sudan"}, "CIV": {"name": "Côte d'Ivoire"},
    }
    assert _resolve_iso("Iran", table) == "IRN"
    assert _resolve_iso("United States", table) == "USA"
    assert _resolve_iso("Syria", table) == "SYR"
    assert _resolve_iso("sudan", table) == "SDN"
    assert _resolve_iso("Cote d'Ivoire", table) == "CIV"
    assert _resolve_iso("Atlantis", table) is None
