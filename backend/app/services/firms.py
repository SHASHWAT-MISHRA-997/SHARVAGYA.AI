"""
NASA FIRMS active-fire detections (official NASA data, free MAP_KEY).

Source: https://firms.modaps.eosdis.nasa.gov/api/area/ - VIIRS (NOAA-20)
near real-time detections over the last 24 hours. NASA no longer serves a
per-country endpoint, so detections are fetched for the country's bounding
box and then kept only when they fall inside the country's border
(Natural Earth 1:50m, public domain, pinned by SHA-256).

Results are cached per country for 3 hours to stay far below the free quota.
A detection is a satellite thermal anomaly, usually a vegetation fire; it is
shown as "fire detections", never as confirmed wildfires or damage.
"""

from __future__ import annotations

import asyncio
import csv
import hashlib
import io
import json
import time
from typing import Any, Optional

import httpx

from app.core.config import settings
from app.core.logging import get_logger
from app.core.rate_limit import _get_redis
from app.services import unhcr

logger = get_logger(__name__)

SOURCE = "VIIRS_NOAA20_NRT"
SOURCE_LABEL = "NASA FIRMS · VIIRS NOAA-20 (near real-time)"
CACHE_SECONDS = 3 * 3600
BORDERS_URLS = (
    "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_50m_admin_0_countries.geojson",
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson",
)
BORDERS_SHA256 = "3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb"

Ring = list[tuple[float, float]]
Polygon = list[Ring]  # outer ring first, then holes

_memory: dict[str, tuple[float, Any]] = {}
_borders: Optional[dict[str, list[Polygon]]] = None
_borders_lock = asyncio.Lock()


def configured() -> bool:
    return bool(settings.NASA_FIRMS_MAP_KEY)


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=httpx.Timeout(60.0, connect=8.0),
        headers={"User-Agent": "SHARVAGYA.AI/1.0"},
        follow_redirects=True,
    )


def parse_borders(raw: bytes) -> dict[str, list[Polygon]]:
    """ADM0_A3 code -> polygons, from the Natural Earth GeoJSON."""
    if hashlib.sha256(raw).hexdigest() != BORDERS_SHA256:
        raise RuntimeError("country borders file failed its integrity check")
    out: dict[str, list[Polygon]] = {}
    for feature in json.loads(raw)["features"]:
        props = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}
        codes = {str(props.get("ADM0_A3") or ""), str(props.get("ISO_A3") or "")} - {"", "-99"}
        if geometry.get("type") == "Polygon":
            polygons = [geometry["coordinates"]]
        elif geometry.get("type") == "MultiPolygon":
            polygons = geometry["coordinates"]
        else:
            continue
        shapes = [[[(float(x), float(y)) for x, y, *_ in ring] for ring in polygon] for polygon in polygons]
        for code in codes:
            out.setdefault(code, []).extend(shapes)
    return out


async def _load_borders() -> dict[str, list[Polygon]]:
    global _borders
    if _borders is not None:
        return _borders
    async with _borders_lock:
        if _borders is not None:
            return _borders
        last_error: Optional[Exception] = None
        async with _client() as client:
            for url in BORDERS_URLS:
                try:
                    response = await client.get(url)
                    response.raise_for_status()
                    _borders = parse_borders(response.content)
                    return _borders
                except Exception as exc:  # try the next mirror
                    last_error = exc
        raise RuntimeError(f"country borders unavailable: {type(last_error).__name__}")


def _ring_contains(ring: Ring, lng: float, lat: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _bbox(polygon: Polygon) -> tuple[float, float, float, float]:
    xs = [x for x, _ in polygon[0]]
    ys = [y for _, y in polygon[0]]
    return min(xs), min(ys), max(xs), max(ys)


def inside_country(polygons: list[Polygon], lng: float, lat: float) -> bool:
    for polygon in polygons:
        west, south, east, north = _bbox(polygon)
        if not (west <= lng <= east and south <= lat <= north):
            continue
        if _ring_contains(polygon[0], lng, lat) and not any(_ring_contains(hole, lng, lat) for hole in polygon[1:]):
            return True
    return False


def query_boxes(polygons: list[Polygon]) -> list[tuple[float, float, float, float]]:
    """One box per hemisphere side, so countries crossing 180° stay small."""
    sides: dict[bool, list[tuple[float, float, float, float]]] = {}
    for polygon in polygons:
        box = _bbox(polygon)
        sides.setdefault((box[0] + box[2]) / 2 >= 0, []).append(box)
    boxes = []
    for group in sides.values():
        west = max(-180.0, min(b[0] for b in group) - 0.05)
        south = max(-90.0, min(b[1] for b in group) - 0.05)
        east = min(180.0, max(b[2] for b in group) + 0.05)
        north = min(90.0, max(b[3] for b in group) + 0.05)
        boxes.append((round(west, 3), round(south, 3), round(east, 3), round(north, 3)))
    return boxes


async def _download(box: tuple[float, float, float, float]) -> list[dict[str, str]]:
    area = ",".join(f"{v:g}" for v in box)
    url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{settings.NASA_FIRMS_MAP_KEY}/{SOURCE}/{area}/1"
    async with _client() as client:
        response = await client.get(url)
        response.raise_for_status()
        text = response.text
    if not text.lstrip().lower().startswith("latitude"):
        raise RuntimeError("FIRMS returned an unexpected response")
    return list(csv.DictReader(io.StringIO(text)))


def summarise(iso3: str, rows: list[dict[str, str]], polygons: list[Polygon]) -> dict[str, Any]:
    points = []
    seen: set[tuple[str, str, str, str]] = set()
    for row in rows:
        try:
            lat, lng = float(row["latitude"]), float(row["longitude"])
        except (KeyError, ValueError):
            continue
        ident = (row.get("latitude", ""), row.get("longitude", ""), row.get("acq_date", ""), row.get("acq_time", ""))
        if ident in seen or not inside_country(polygons, lng, lat):
            continue
        seen.add(ident)
        hhmm = str(row.get("acq_time", "")).zfill(4)
        try:
            frp = float(row.get("frp") or 0)
        except ValueError:
            frp = 0.0
        points.append({
            "lat": lat,
            "lng": lng,
            "frp": frp,
            "confidence": (row.get("confidence") or "").lower()[:1],
            "time": f"{row.get('acq_date', '')}T{hhmm[:2]}:{hhmm[2:]}:00Z",
        })
    top = sorted(points, key=lambda p: p["frp"], reverse=True)[:60]
    centre = top[0] if top else None
    return {
        "iso3": iso3,
        "window_hours": 24,
        "detections": len(points),
        "high_confidence": sum(1 for p in points if p["confidence"] == "h"),
        "max_frp": round(max((p["frp"] for p in points), default=0.0), 1),
        "latest": max((p["time"] for p in points), default=None),
        "hotspots": top,
        "source": SOURCE_LABEL,
        "source_url": (
            f"https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@{centre['lng']:.2f},{centre['lat']:.2f},6.0z"
            if centre else "https://firms.modaps.eosdis.nasa.gov/map/"
        ),
    }


async def _iso3(country: str) -> Optional[str]:
    table = await unhcr.get_table()
    countries = table["countries"] if table else {}
    return unhcr._resolve_iso(country, countries)


async def fires_for(country: str) -> Optional[dict[str, Any]]:
    """Last-24h fire detections inside a country's border, or None when unavailable."""
    if not configured():
        return None
    iso3 = await _iso3(country)
    if not iso3:
        return None
    key = f"firms:v2:{iso3}"
    now = time.time()
    cached = _memory.get(key)
    if cached and now - cached[0] < CACHE_SECONDS:
        return cached[1]
    redis = _get_redis()
    if redis is not None:
        try:
            raw = await redis.get(key)
            if raw:
                data = json.loads(raw)
                _memory[key] = (now, data)
                return data
        except Exception:
            pass
    try:
        polygons = (await _load_borders()).get(iso3)
        if not polygons:
            return None
        parts = await asyncio.gather(*(_download(box) for box in query_boxes(polygons)))
        rows = [row for part in parts for row in part]
        data = summarise(iso3, rows, polygons)
    except Exception as exc:
        logger.warning("firms_fetch_failed", iso3=iso3, error=type(exc).__name__)
        return None
    _memory[key] = (now, data)
    if redis is not None:
        try:
            await redis.set(key, json.dumps(data), ex=CACHE_SECONDS)
        except Exception:
            pass
    return data
