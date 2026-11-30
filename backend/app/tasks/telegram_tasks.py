"""SHARVAGYA.AI - Send a new alert to linked Telegram chats."""

import asyncio
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.logging import get_logger
from app.core.rate_limit import _get_redis
from app.db.database import AsyncSessionLocal
from app.db.database import engine as async_engine
from app.models.alert import Alert
from app.models.event import Event
from app.models.organization import OrgMember
from app.models.telegram import TelegramLink
from app.models.user import User
from app.services import telegram
from app.tasks.celery_app import celery_app

logger = get_logger(__name__)


def _run_async(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        try:
            loop.run_until_complete(async_engine.dispose())
        finally:
            loop.close()


async def _within_cap(user_id) -> bool:
    redis = _get_redis()
    if redis is None:
        return True
    hour = datetime.now(timezone.utc).strftime("%Y%m%d%H")
    key = f"tg:rate:{user_id}:{hour}"
    try:
        count = await redis.incr(key)
        if count == 1:
            await redis.expire(key, 3700)
        return count <= telegram.HOURLY_CAP
    except Exception:
        return True


async def _deliver(alert_id: str) -> dict:
    sent = skipped = 0
    async with AsyncSessionLocal() as db:
        alert = await db.get(Alert, alert_id)
        if alert is None or alert.event_id is None:
            return {"sent": 0, "skipped": 0}
        event = await db.get(Event, alert.event_id)
        if event is None or event.is_verified != 1 or event.organization_id != alert.organization_id:
            return {"sent": 0, "skipped": 0}
        priority = alert.priority.value if hasattr(alert.priority, "value") else str(alert.priority)
        rows = (
            await db.execute(
                select(TelegramLink, User)
                .join(User, User.id == TelegramLink.user_id)
                .join(OrgMember, OrgMember.user_id == TelegramLink.user_id)
                .where(OrgMember.organization_id == alert.organization_id, TelegramLink.enabled.is_(True), User.is_active.is_(True))
            )
        ).all()
        country = getattr(event, "country", None)
        text = telegram.format_alert(alert.title, alert.message, priority, event.source_url, country)
        for link, user in rows:
            if not telegram.meets(priority, link.min_priority) or not await _within_cap(user.id):
                skipped += 1
                continue
            result = await telegram.send_text(link.chat_id, text)
            if result.get("ok"):
                sent += 1
            elif result.get("error_code") in (400, 403):
                # The user blocked the bot or the chat is gone: stop sending.
                link.enabled = False
                await db.commit()
                skipped += 1
            else:
                skipped += 1
    logger.info("telegram_alert_delivered", sent=sent, skipped=skipped)
    return {"sent": sent, "skipped": skipped}


@celery_app.task(name="app.tasks.telegram_tasks.deliver_alert", ignore_result=True)
def deliver_alert(alert_id: str):
    if not telegram.configured():
        return {"sent": 0, "skipped": 0}
    return _run_async(_deliver(alert_id))
