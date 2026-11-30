"""
SHARVAGYA.AI - Country intelligence.

Country Risk Index (0-100) and convergence signals, computed only from the
workspace's verified official events. The method is deliberately simple and
transparent so every number can be explained:

  event weight = severity (1-10) x confidence (0-1) x recency decay
  recency decay = exp(-age_hours / 72)           (half-weight after ~2 days)
  raw score     = sum of event weights for the country over the last 7 days
  index         = round(100 x (1 - exp(-raw / 25)))   (saturates, never > 100)

A convergence signal is raised when one country has two or more *different*
kinds of verified events (for example conflict + disaster + cyber) within the
last 48 hours. Every signal lists the events it is built from.
"""

from __future__ import annotations

import math
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel
from pydantic import Field as PydField
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.deps import get_current_org
from app.core.source_trust import classify_source
from app.db.database import get_db
from app.models.event import Event
from app.models.briefing import BriefingSubscription
from app.services import briefing as briefing_service
from app.services import factcheck, firms, unhcr

router = APIRouter(prefix="/intel", tags=["Intelligence"])

WINDOW = timedelta(days=7)
CONVERGENCE_WINDOW = timedelta(hours=48)
DECAY_HOURS = 72.0
SATURATION = 25.0


class CountryEvent(BaseModel):
    id: str
    title: str
    event_type: str
    severity: int
    event_date: Optional[datetime]
    source_url: Optional[str]


class CountryRisk(BaseModel):
    country: str
    index: int
    band: str
    event_count: int
    last_24h: int
    trend: str
    top_types: list[str]
    top_events: list[CountryEvent]


class ConvergenceSignal(BaseModel):
    country: str
    event_types: list[str]
    event_count: int
    max_severity: int
    events: list[CountryEvent]


class IntelResponse(BaseModel):
    generated_at: datetime
    method: str
    countries: list[CountryRisk]
    convergence: list[ConvergenceSignal]


def _band(index: int) -> str:
    if index >= 75:
        return "severe"
    if index >= 50:
        return "high"
    if index >= 25:
        return "elevated"
    return "low"


def _event_type(event: Event) -> str:
    value = getattr(event.event_type, "value", event.event_type)
    return str(value or "other")


def _as_card(event: Event) -> CountryEvent:
    return CountryEvent(
        id=str(event.id),
        title=(event.title or "")[:300],
        event_type=_event_type(event),
        severity=int(event.severity or 0),
        event_date=event.event_date or event.ingested_at,
        source_url=event.source_url,
    )


@router.get("/countries", response_model=IntelResponse)
async def country_intelligence(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    _, org, _ = org_context
    return await compute_country_intel(db, org.id)


async def verified_events(db: AsyncSession, organization_id) -> list[Event]:
    """All non-duplicate events of the workspace that come from official sources."""
    result = await db.execute(
        select(Event).where(
            Event.organization_id == organization_id,
            Event.is_duplicate == 0,
            Event.country.is_not(None),
        )
    )
    return [
        event
        for event in result.scalars().all()
        if classify_source(event.source, event.source_url, event.raw_data)["source_status"] == "official"
    ]


def event_time(event: Event) -> Optional[datetime]:
    when = event.event_date or event.ingested_at
    if when is not None and when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    return when


def event_countries(event: Event) -> list[str]:
    """Country names an event counts towards (one event can affect several)."""
    names = []
    # GDACS lists every affected country in one field ("Togo, Benin,
    # Burkina Faso"); the event counts towards each of them.
    for country in (part.strip() for part in (event.country or "").split(",")):
        # USGS names areas like "Japan region"; count them under the country.
        if country.lower().endswith(" region"):
            country = country[: -len(" region")].strip()
        if country and country.lower() not in {"unknown", "not available"}:
            names.append(country)
    return names


async def compute_country_intel(db: AsyncSession, organization_id) -> IntelResponse:
    """Shared by the API and the AI assistant (single source of truth)."""
    now = datetime.now(timezone.utc)
    events = await verified_events(db, organization_id)

    by_country: dict[str, list[tuple[Event, datetime]]] = defaultdict(list)
    for event in events:
        when = event_time(event)
        if when is None or now - when > WINDOW or when > now + timedelta(hours=1):
            continue
        for country in event_countries(event):
            by_country[country].append((event, when))

    countries: list[CountryRisk] = []
    convergence: list[ConvergenceSignal] = []

    for country, rows in by_country.items():
        raw = 0.0
        raw_recent = 0.0
        raw_previous = 0.0
        for event, when in rows:
            age_hours = max(0.0, (now - when).total_seconds() / 3600)
            weight = float(event.severity or 0) * float(event.confidence or 0.5) * math.exp(-age_hours / DECAY_HOURS)
            raw += weight
            if age_hours <= 24:
                raw_recent += float(event.severity or 0)
            elif age_hours <= 48:
                raw_previous += float(event.severity or 0)

        index = round(100 * (1 - math.exp(-raw / SATURATION)))
        trend = "rising" if raw_recent > raw_previous * 1.2 + 1 else "falling" if raw_previous > raw_recent * 1.2 + 1 else "steady"
        ordered = sorted(rows, key=lambda row: (int(row[0].severity or 0), row[1]), reverse=True)
        type_counts: dict[str, int] = defaultdict(int)
        for event, _ in rows:
            type_counts[_event_type(event)] += 1

        countries.append(
            CountryRisk(
                country=country,
                index=index,
                band=_band(index),
                event_count=len(rows),
                last_24h=sum(1 for _, when in rows if now - when <= timedelta(hours=24)),
                trend=trend,
                top_types=[name for name, _ in sorted(type_counts.items(), key=lambda kv: kv[1], reverse=True)][:3],
                top_events=[_as_card(event) for event, _ in ordered[:3]],
            )
        )

        recent = [(event, when) for event, when in rows if now - when <= CONVERGENCE_WINDOW]
        kinds = sorted({_event_type(event) for event, _ in recent} - {"other"})
        if len(kinds) >= 2:
            convergence.append(
                ConvergenceSignal(
                    country=country,
                    event_types=kinds,
                    event_count=len(recent),
                    max_severity=max(int(event.severity or 0) for event, _ in recent),
                    events=[_as_card(event) for event, _ in sorted(recent, key=lambda r: r[1], reverse=True)[:5]],
                )
            )

    countries.sort(key=lambda c: (c.index, c.event_count), reverse=True)
    convergence.sort(key=lambda s: (len(s.event_types), s.max_severity), reverse=True)

    return IntelResponse(
        generated_at=now,
        method=(
            "Index = 100 x (1 - e^(-S/25)), where S sums severity x confidence x e^(-hours/72) "
            "over verified official events in the last 7 days."
        ),
        countries=countries[:50],
        convergence=convergence[:20],
    )


# ── Country profile ─────────────────────────────────────────────────────────
PROFILE_WINDOW = timedelta(days=30)


class TimelineEvent(CountryEvent):
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class DailyCount(BaseModel):
    date: str
    count: int
    max_severity: int


class Displacement(BaseModel):
    year: int
    refugees: int
    asylum_seekers: int
    idps: int
    returned_refugees: int
    stateless: int
    source: str
    source_url: str
    api_url: str


class FireHotspot(BaseModel):
    lat: float
    lng: float
    frp: float
    confidence: str
    time: str


class Wildfires(BaseModel):
    iso3: str
    window_hours: int
    detections: int
    high_confidence: int
    max_frp: float
    latest: Optional[str]
    hotspots: list[FireHotspot]
    source: str
    source_url: str


class CountryProfile(BaseModel):
    country: str
    generated_at: datetime
    risk: Optional[CountryRisk]
    rank: Optional[int]
    ranked_countries: int
    days: list[DailyCount]
    types: dict[str, int]
    timeline: list[TimelineEvent]
    displacement: Optional[Displacement]
    wildfires: Optional[Wildfires] = None
    wildfires_available: bool = False
    method: str


@router.get("/countries/{country}", response_model=CountryProfile)
async def country_profile(
    country: str = Path(..., min_length=2, max_length=100),
    org_context: tuple = Depends(get_current_org),
    db: AsyncSession = Depends(get_db),
):
    """One country: risk index, 30-day verified timeline and UNHCR displacement."""
    _, org, _ = org_context
    wanted = " ".join(country.split()).lower()
    if not re.fullmatch(r"[\w .,'()&-]+", wanted, flags=re.UNICODE):
        raise HTTPException(status_code=400, detail="Invalid country name.")

    now = datetime.now(timezone.utc)
    intel = await compute_country_intel(db, org.id)
    risk = next((c for c in intel.countries if c.country.lower() == wanted), None)
    rank = next((i + 1 for i, c in enumerate(intel.countries) if c.country.lower() == wanted), None)

    rows: list[tuple[Event, datetime]] = []
    display_name = risk.country if risk else None
    for event in await verified_events(db, org.id):
        when = event_time(event)
        if when is None or now - when > PROFILE_WINDOW or when > now + timedelta(hours=1):
            continue
        for name in event_countries(event):
            if name.lower() == wanted:
                rows.append((event, when))
                display_name = display_name or name
                break

    if display_name is None and not rows:
        display_name = " ".join(country.split())

    day_counts: dict[str, list[int]] = defaultdict(list)
    types: dict[str, int] = defaultdict(int)
    for event, when in rows:
        day_counts[when.date().isoformat()].append(int(event.severity or 0))
        types[_event_type(event)] += 1
    days = []
    for offset in range(29, -1, -1):
        day = (now - timedelta(days=offset)).date().isoformat()
        severities = day_counts.get(day, [])
        days.append(DailyCount(date=day, count=len(severities), max_severity=max(severities or [0])))

    timeline = [
        TimelineEvent(
            **_as_card(event).model_dump(),
            location=", ".join(part for part in [event.city, event.region] if part) or None,
            latitude=event.latitude,
            longitude=event.longitude,
        )
        for event, _ in sorted(rows, key=lambda r: r[1], reverse=True)[:100]
    ]

    displacement = await unhcr.displacement_for(display_name)
    fires = await firms.fires_for(display_name)
    return CountryProfile(
        country=display_name,
        generated_at=now,
        risk=risk,
        rank=rank,
        ranked_countries=len(intel.countries),
        days=days,
        types=dict(sorted(types.items(), key=lambda kv: kv[1], reverse=True)),
        timeline=timeline,
        displacement=Displacement(**displacement) if displacement else None,
        wildfires=Wildfires(**fires) if fires else None,
        wildfires_available=firms.configured(),
        method=intel.method,
    )


# ── Daily briefing ──────────────────────────────────────────────────────────
class BriefingSource(BaseModel):
    title: str
    url: str
    event_id: str


class BriefingPoint(BaseModel):
    text: str
    sources: list[BriefingSource]


class BriefingCountry(BaseModel):
    country: str
    index: int
    band: str
    trend: str


class BriefingResponse(BaseModel):
    generated_at: datetime
    window_hours: int
    language: str
    provider: str
    event_count: int
    countries: list[BriefingCountry]
    points: list[BriefingPoint]


class BriefingSubscriptionState(BaseModel):
    enabled: bool
    language: str = "en"
    email_available: bool = True


class BriefingSubscriptionUpdate(BaseModel):
    enabled: bool
    language: str = PydField("en", pattern=r"^[a-z]{2}$")


@router.get("/briefing", response_model=BriefingResponse)
async def daily_briefing(
    language: str = Query("en", pattern=r"^[a-z]{2}$"),
    org_context: tuple = Depends(get_current_org),
    db: AsyncSession = Depends(get_db),
):
    """Last 24 hours in a few cited points, from verified official events only."""
    _, org, _ = org_context
    return await briefing_service.build_briefing(db, org.id, language)


@router.get("/briefing/subscription", response_model=BriefingSubscriptionState)
async def get_briefing_subscription(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    row = await db.get(BriefingSubscription, user.id)
    return BriefingSubscriptionState(
        enabled=bool(row and row.enabled),
        language=(row.language if row else "en"),
        email_available=bool(settings.SMTP_HOST and settings.SMTP_FROM),
    )


@router.put("/briefing/subscription", response_model=BriefingSubscriptionState)
async def set_briefing_subscription(
    body: BriefingSubscriptionUpdate,
    org_context: tuple = Depends(get_current_org),
    db: AsyncSession = Depends(get_db),
):
    user, _, _ = org_context
    row = await db.get(BriefingSubscription, user.id)
    if row is None:
        row = BriefingSubscription(user_id=user.id)
        db.add(row)
    row.enabled = body.enabled
    row.language = body.language
    await db.commit()
    return BriefingSubscriptionState(enabled=row.enabled, language=row.language,
                                     email_available=bool(settings.SMTP_HOST and settings.SMTP_FROM))


# ── Fact-check search ───────────────────────────────────────────────────────
class FactReview(BaseModel):
    publisher: str
    site: str
    url: str
    title: str
    rating: str
    date: str
    language: str
    domain_category: str


class FactClaim(BaseModel):
    text: str
    claimant: str
    date: str
    reviews: list[FactReview]


class FactCheckResponse(BaseModel):
    query: str
    configured: bool
    claims: list[FactClaim]
    error: Optional[str] = None


@router.get("/factcheck", response_model=FactCheckResponse)
async def fact_check(
    q: str = Query(..., min_length=3, max_length=300),
    language: Optional[str] = Query(None, pattern=r"^[a-z]{2}$"),
    org_context: tuple = Depends(get_current_org),
):
    """Published fact-checks about a claim (from Google Fact Check Tools)."""
    return await factcheck.search(q, language)
