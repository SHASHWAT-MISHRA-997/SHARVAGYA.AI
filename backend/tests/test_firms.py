from app.services import firms

SQUARE = [[(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0), (0.0, 0.0)]]
WITH_HOLE = [SQUARE[0], [(4.0, 4.0), (6.0, 4.0), (6.0, 6.0), (4.0, 6.0), (4.0, 4.0)]]


def _row(lat, lng, frp="5", conf="h", date="2026-11-29", t="703"):
    return {"latitude": str(lat), "longitude": str(lng), "frp": frp, "confidence": conf, "acq_date": date, "acq_time": t}


def test_inside_country_respects_border_and_holes():
    assert firms.inside_country([SQUARE], 5, 5)
    assert not firms.inside_country([SQUARE], 11, 5)
    assert not firms.inside_country([WITH_HOLE], 5, 5)
    assert firms.inside_country([WITH_HOLE], 2, 2)


def test_summarise_drops_neighbouring_and_duplicate_points():
    rows = [_row(5, 5, "12.5"), _row(5, 5, "12.5"), _row(2, 2, "3", "n", t="1405"), _row(20, 20, "99"), {"latitude": "x"}]
    out = firms.summarise("TST", rows, [SQUARE])
    assert out["detections"] == 2
    assert out["high_confidence"] == 1
    assert out["max_frp"] == 12.5
    assert out["latest"] == "2026-11-29T14:05:00Z"
    assert out["hotspots"][0]["frp"] == 12.5


def test_query_boxes_split_across_antimeridian():
    east = [[(170.0, 50.0), (180.0, 50.0), (180.0, 60.0), (170.0, 60.0), (170.0, 50.0)]]
    west = [[(-180.0, 60.0), (-170.0, 60.0), (-170.0, 65.0), (-180.0, 65.0), (-180.0, 60.0)]]
    boxes = firms.query_boxes([east, west])
    assert len(boxes) == 2
    assert all(b[2] - b[0] < 20 for b in boxes)


def test_borders_integrity_check_rejects_tampered_file():
    try:
        firms.parse_borders(b'{"features": []}')
    except RuntimeError as exc:
        assert "integrity" in str(exc)
    else:
        raise AssertionError("tampered borders file was accepted")
