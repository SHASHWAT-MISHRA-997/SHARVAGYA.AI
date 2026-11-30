"""
SHARVAGYA.AI - Daily briefing.

A short summary of the last 24 hours, built only from the workspace's verified
official events and the Country Risk Index:

* The AI (Groq, then the offline model) may only rephrase the numbered facts
  it is given. Every point must cite fact ids like [E2]; a point without a
  valid citation, or with a number that does not appear in its cited facts, is
  dropped. Each kept point carries the official links of the facts it cites.
* If no AI provider answers, the same facts are listed directly.
* Results are cached per workspace for 3 hours.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.core.rate_limit import _get_redis

logger = get_logger(__name__)

WINDOW = timedelta(hours=24)
CACHE_SECONDS = 3 * 3600
MAX_FACTS = 10
LANGUAGE_NAMES = {
    "en": "English", "hi": "Hindi", "bn": "Bengali", "te": "Telugu", "mr": "Marathi", "ta": "Tamil",
    "ur": "Urdu", "gu": "Gujarati", "kn": "Kannada", "ml": "Malayalam", "or": "Odia", "pa": "Punjabi",
    "as": "Assamese", "ne": "Nepali", "es": "Spanish", "fr": "French", "de": "German", "pt": "Portuguese",
    "it": "Italian", "ru": "Russian", "ar": "Arabic", "tr": "Turkish", "id": "Indonesian", "zh": "Chinese",
    "ja": "Japanese", "ko": "Korean",
}


def _cache_key(organization_id: Any, language: str) -> str:
    bucket = datetime.now(timezone.utc).strftime("%Y%m%d") + str(datetime.now(timezone.utc).hour // 3)
    return f"briefing:v1:{organization_id}:{language}:{bucket}"


def _fact_line(fact: dict[str, Any]) -> str:
    when = fact["date"][:16].replace("T", " ") + " UTC" if fact.get("date") else "time not given"
    return f"[{fact['id']}] {fact['title']} | country: {fact['country']} | type: {fact['type']} | severity {fact['severity']}/10 | {when}"


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:\.\d+)?", text))


# English speculative tails the model sometimes appends ("..., raising concern
# for the region"). They are cut off so a point states facts only.
_SPECULATION = re.compile(
    r",?\s*(?:which\s+)?(?:raising|indicating|suggesting|signalling|signaling|showing|highlighting|pointing to|"
    r"underscoring|hinting|potentially|possibly|likely|may|might|could)\b[^.;]*",
    re.IGNORECASE,
)


def _strip_speculation(text: str) -> str:
    cleaned = _SPECULATION.sub("", text).strip()
    if cleaned and cleaned[-1] not in ".!?।":
        cleaned += "."
    return cleaned


def _deterministic(facts: list[dict[str, Any]], leaders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    points = []
    for leader in leaders[:2]:
        refs = [f for f in facts if leader["country"] in f["country"]][:2]
        points.append({
            "text": f"{leader['country']}: Country Risk Index {leader['index']}/100 ({leader['band']}, {leader['trend']}).",
            "refs": [f["id"] for f in refs],
        })
    for fact in facts[:5]:
        points.append({"text": f"{fact['title']} ({fact['country']}, severity {fact['severity']}/10).", "refs": [fact["id"]]})
    return points


async def _ai_points(facts: list[dict[str, Any]], leaders: list[dict[str, Any]], language: str) -> tuple[list[dict[str, Any]], str]:
    from app.services.chat_service import _call_ollama, _call_openai_compatible_provider, _provider_order

    lang_name = LANGUAGE_NAMES.get(language, "English")
    leader_lines = "\n".join(f"- {c['country']}: index {c['index']}/100, {c['band']}, {c['trend']}" for c in leaders[:5])
    fact_lines = "\n".join(_fact_line(f) for f in facts)
    messages = [
        {
            "role": "system",
            "content": (
                "You write the SHARVAGYA.AI daily risk briefing. Use ONLY the numbered facts and the risk index lines given. "
                "Write 3 to 5 short bullet points, each on its own line starting with '- ', ordered by importance. "
                "End every bullet with the ids of the facts it is based on, like [E1] or [E2][E5]. "
                "Never add a place, date, number, cause or casualty figure that is not written in the cited facts. "
                "State only what happened and the index values. Do not speculate, predict or interpret: never write "
                "phrases like 'raising concern', 'indicating potential', 'showing ongoing', 'may', 'could' or 'likely'. "
                "Plain, calm, factual language. Write the bullets in "
                f"{lang_name}; keep the [E#] ids, proper names and numbers exactly as given."
            ),
        },
        {"role": "user", "content": f"Country Risk Index (last 7 days):\n{leader_lines or '- none'}\n\nVerified events in the last 24 hours:\n{fact_lines}"},
    ]
    for provider in _provider_order():
        try:
            if provider == "groq" and settings.GROQ_API_KEY:
                result = await _call_openai_compatible_provider(
                    provider_name="groq", base_url=settings.GROQ_BASE_URL, api_key=settings.GROQ_API_KEY,
                    model=settings.GROQ_MODEL, messages=messages,
                    # gpt-oss models reason before answering; keep that short and
                    # leave room for the bullets themselves.
                    extra_payload={"max_tokens": 1600, "reasoning_effort": "low", "temperature": 0.1},
                )
            elif provider == "ollama":
                result = await _call_ollama(messages)
            else:
                continue
            text = result.get("response") or ""
            points = _parse_points(text, facts, leaders)
            if points:
                return points, f"{provider}"
        except Exception as exc:
            logger.warning("briefing_provider_failed", provider=provider, error=f"{type(exc).__name__}: {str(exc)[:160]}")
    return [], ""


def _parse_points(text: str, facts: list[dict[str, Any]], leaders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_id = {f["id"]: f for f in facts}
    leader_text = " ".join(f"{c['country']} {c['index']} 100 7" for c in leaders)
    points = []
    for line in text.splitlines():
        line = line.strip().lstrip("-•* ").strip()
        refs = [r for r in re.findall(r"\[(E\d+)\]", line) if r in by_id]
        if not line or not refs:
            continue
        body = _strip_speculation(re.sub(r"\s*\[E\d+\]", "", line).strip())
        allowed = _numbers(" ".join(_fact_line(by_id[r]) for r in refs) + " " + leader_text + " 24")
        if not _numbers(body) <= allowed:
            logger.info("briefing_point_dropped_unverified_number")
            continue
        points.append({"text": body, "refs": list(dict.fromkeys(refs))})
    return points[:5]


async def build_briefing(db: AsyncSession, organization_id: Any, language: str = "en", use_cache: bool = True) -> dict[str, Any]:
    from app.api.intel import compute_country_intel, event_countries, event_time, verified_events

    language = language if language in LANGUAGE_NAMES else "en"
    redis = _get_redis() if use_cache else None
    key = _cache_key(organization_id, language)
    if redis is not None:
        try:
            cached = await redis.get(key)
            if cached:
                return json.loads(cached)
        except Exception:
            pass

    now = datetime.now(timezone.utc)
    recent = []
    for event in await verified_events(db, organization_id):
        when = event_time(event)
        if when and timedelta(0) <= now - when <= WINDOW:
            recent.append((event, when))
    recent.sort(key=lambda r: (int(r[0].severity or 0), r[1]), reverse=True)

    facts = []
    for index, (event, when) in enumerate(recent[:MAX_FACTS], start=1):
        facts.append({
            "id": f"E{index}",
            "title": (event.title or "").strip()[:200],
            "country": ", ".join(event_countries(event)) or "not stated",
            "type": str(getattr(event.event_type, "value", event.event_type) or "other").replace("_", " "),
            "severity": int(event.severity or 0),
            "date": when.isoformat(),
            "url": event.source_url,
            "event_id": str(event.id),
        })

    intel = await compute_country_intel(db, organization_id)
    leaders = [{"country": c.country, "index": c.index, "band": c.band, "trend": c.trend} for c in intel.countries[:5]]

    provider = "none"
    points: list[dict[str, Any]] = []
    if facts:
        points, provider = await _ai_points(facts, leaders, language)
        if not points:
            points, provider = _deterministic(facts, leaders), "verified_records"

    by_id = {f["id"]: f for f in facts}
    briefing = {
        "generated_at": now.isoformat(),
        "window_hours": 24,
        "language": language,
        "provider": provider,
        "event_count": len(recent),
        "countries": leaders,
        "points": [
            {
                "text": p["text"],
                "sources": [
                    {"title": by_id[r]["title"], "url": by_id[r]["url"], "event_id": by_id[r]["event_id"]}
                    for r in p["refs"] if r in by_id and by_id[r]["url"]
                ],
            }
            for p in points
        ],
    }
    if redis is not None:
        try:
            await redis.set(key, json.dumps(briefing), ex=CACHE_SECONDS)
        except Exception:
            pass
    return briefing


def render_email(briefing: dict[str, Any], app_url: str) -> tuple[str, str, str]:
    """Return (subject, plain text, HTML) for the daily briefing email."""
    from html import escape

    date = briefing["generated_at"][:10]
    subject = f"SHARVAGYA.AI daily briefing - {date}"
    if not briefing["points"]:
        lines = ["No new verified official events in the last 24 hours."]
    else:
        lines = []
        for point in briefing["points"]:
            lines.append("- " + point["text"])
            for source in point["sources"][:2]:
                lines.append("    Source: " + source["url"])
    text = "\n".join(
        [f"SHARVAGYA.AI daily briefing ({date}, last 24 hours, verified official sources only)", ""]
        + lines
        + ["", f"Open the dashboard: {app_url}/dashboard", "Turn this email off anytime in Manage: " + f"{app_url}/dashboard/manage"]
    )
    items = "".join(
        "<li style='margin:0 0 12px'>" + escape(p["text"])
        + "".join(
            f"<br><a href='{escape(s['url'])}' style='color:#0e7490;font-size:13px'>Official source: {escape(s['title'][:90])}</a>"
            for s in p["sources"][:2]
        )
        + "</li>"
        for p in briefing["points"]
    ) or "<li>No new verified official events in the last 24 hours.</li>"
    html = (
        "<div style='font-family:Segoe UI,Arial,sans-serif;max-width:620px;margin:auto;color:#111827'>"
        f"<h2 style='margin:0 0 4px'>SHARVAGYA.AI daily briefing</h2><p style='color:#6b7280;margin:0 0 16px'>{escape(date)} · last 24 hours · verified official sources only</p>"
        f"<ul style='padding-left:18px'>{items}</ul>"
        f"<p><a href='{escape(app_url)}/dashboard' style='color:#0e7490'>Open the dashboard</a></p>"
        f"<p style='color:#9ca3af;font-size:12px'>You receive this because you turned on the daily briefing. Turn it off anytime in "
        f"<a href='{escape(app_url)}/dashboard/manage' style='color:#9ca3af'>Manage</a>.</p></div>"
    )
    return subject, text, html

