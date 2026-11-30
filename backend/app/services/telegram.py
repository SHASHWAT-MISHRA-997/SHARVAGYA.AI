"""
SHARVAGYA.AI - Telegram alerts (free Telegram Bot API).

Linking: Manage -> "Connect Telegram" creates a one-time code (Redis, 10 min)
and opens t.me/<bot>?start=<code>. Telegram then calls our webhook with
"/start <code>"; the webhook checks Telegram's secret header, consumes the code
and stores only the private chat id.

Delivery: every new alert on a verified event is queued to Celery and sent as
plain text (no HTML/Markdown parsing, so event text cannot inject formatting)
to linked users of that organisation whose minimum priority it meets, with a
per-user hourly cap.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Any, Optional
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

API = "https://api.telegram.org"
LINK_TTL_SECONDS = 600
HOURLY_CAP = 30
PRIORITY_ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}
PRIORITY_MARK = {"critical": "🔴", "high": "🟠", "medium": "🟡", "low": "🟢"}


def configured() -> bool:
    return bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_BOT_USERNAME)


def webhook_secret() -> str:
    """Stable secret Telegram echoes back in X-Telegram-Bot-Api-Secret-Token."""
    material = f"telegram-webhook:{settings.TELEGRAM_BOT_TOKEN}".encode()
    return hmac.new(settings.JWT_SECRET_KEY.encode(), material, hashlib.sha256).hexdigest()[:64]


def secret_matches(header: Optional[str]) -> bool:
    return bool(header) and hmac.compare_digest(header, webhook_secret())


def webhook_url() -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}{settings.API_V1_PREFIX}/telegram/webhook"


def new_link_code() -> str:
    return secrets.token_urlsafe(24)[:32]


def deep_link(code: str) -> str:
    return f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}?start={code}"


def meets(priority: str, minimum: str) -> bool:
    return PRIORITY_ORDER.get((priority or "").lower(), 0) >= PRIORITY_ORDER.get((minimum or "high").lower(), 2)


def _safe_link(url: Optional[str]) -> Optional[str]:
    try:
        parsed = urlparse(url or "")
    except ValueError:
        return None
    if parsed.scheme != "https" or not parsed.netloc or len(url or "") > 500:
        return None
    return url


def format_alert(title: str, message: str, priority: str, source_url: Optional[str], country: Optional[str] = None) -> str:
    level = (priority or "").lower()
    lines = [f"{PRIORITY_MARK.get(level, '•')} {level.upper()} alert · SHARVAGYA.AI", "", (title or "").strip()[:300]]
    if country:
        lines.append(f"📍 {country[:80]}")
    body = " ".join((message or "").split())
    if body:
        lines += ["", body[:700] + ("…" if len(body) > 700 else "")]
    link = _safe_link(source_url)
    if link:
        lines += ["", f"Source: {link}"]
    lines += ["", f"Open: {settings.FRONTEND_URL.rstrip('/')}/dashboard/alerts", "Send /stop to turn these off."]
    return "\n".join(lines)


async def call(method: str, payload: dict[str, Any]) -> dict[str, Any]:
    """POST to the Bot API. Never logs the token or the URL."""
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=8.0)) as client:
            response = await client.post(f"{API}/bot{settings.TELEGRAM_BOT_TOKEN}/{method}", json=payload)
    except httpx.HTTPError as exc:
        # Exception text can include the request URL (and so the token): log the type only.
        logger.warning("telegram_unreachable", method=method, error=type(exc).__name__)
        return {"ok": False, "error_code": None}
    try:
        data = response.json()
    except ValueError:
        data = {"ok": False, "error_code": response.status_code}
    if not data.get("ok"):
        logger.warning("telegram_call_failed", method=method, code=data.get("error_code"))
    return data


async def send_text(chat_id: int, text: str) -> dict[str, Any]:
    return await call("sendMessage", {"chat_id": chat_id, "text": text[:4000], "disable_web_page_preview": True})


async def register_webhook() -> bool:
    if not configured():
        return False
    data = await call("setWebhook", {
        "url": webhook_url(),
        "secret_token": webhook_secret(),
        "allowed_updates": ["message"],
        "max_connections": 10,
    })
    if data.get("ok"):
        logger.info("telegram_webhook_registered")
    return bool(data.get("ok"))


def queue_alert(alert_id: Any) -> None:
    """Hand a new alert to Celery; never raises into the caller."""
    if not configured():
        return
    try:
        from app.tasks.celery_app import celery_app

        celery_app.send_task("app.tasks.telegram_tasks.deliver_alert", args=[str(alert_id)])
    except Exception as exc:
        logger.warning("telegram_queue_failed", error=type(exc).__name__)
