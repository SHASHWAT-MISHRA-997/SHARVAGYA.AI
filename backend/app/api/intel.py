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
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_org
from app.core.source_trust import classify_source
from app.db.database import get_db
from app.models.event import Event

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


async def compute_country_intel(db: AsyncSession, organization_id) -> IntelResponse:
    """Shared by the API and the AI assistant (single source of truth)."""
    now = datetime.now(timezone.utc)

    result = await db.execute(
        select(Event).where(
            Event.organization_id == organization_id,
            Event.is_duplicate == 0,
            Event.country.is_not(None),
        )
    )
    events = [
        event
        for event in result.scalars().all()
        if classify_source(event.source, event.source_url, event.raw_data)["source_status"] == "official"
    ]

    by_country: dict[str, list[tuple[Event, datetime]]] = defaultdict(list)
    for event in events:
        when = event.event_date or event.ingested_at
        if when is None:
            continue
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        if now - when > WINDOW or when > now + timedelta(hours=1):
            continue
        # GDACS lists every affected country in one field ("Togo, Benin,
        # Burkina Faso"); the event counts towards each of them.
        for country in (part.strip() for part in (event.country or "").split(",")):
            # USGS names areas like "Japan region"; count them under the country.
            if country.lower().endswith(" region"):
                country = country[: -len(" region")].strip()
            if not country or country.lower() in {"unknown", "not available"}:
                continue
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
