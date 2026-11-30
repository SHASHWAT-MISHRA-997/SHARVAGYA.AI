"""SHARVAGYA.AI - Daily briefing email (only for users who turned it on)."""

import asyncio
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.config import settings
from app.core.logging import get_logger
from app.db.database import AsyncSessionLocal
from app.db.database import engine as async_engine
from app.models.briefing import BriefingSubscription
from app.models.organization import OrgMember
from app.models.user import User
from app.services.briefing import build_briefing, render_email
from app.services.mailer import send_email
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


async def _send_all() -> dict:
    today = datetime.now(timezone.utc).date()
    sent = skipped = failed = 0
    async with AsyncSessionLocal() as db:
        rows = (await db.execute(select(BriefingSubscription).where(BriefingSubscription.enabled.is_(True)))).scalars().all()
        for sub in rows:
            if sub.last_sent_on == today:
                skipped += 1
                continue
            user = await db.get(User, sub.user_id)
            if user is None or not user.is_active or not user.email:
                skipped += 1
                continue
            member = (await db.execute(select(OrgMember).where(OrgMember.user_id == user.id).limit(1))).scalars().first()
            if member is None:
                skipped += 1
                continue
            briefing = await build_briefing(db, member.organization_id, sub.language or "en")
            subject, text, html = render_email(briefing, settings.FRONTEND_URL.rstrip("/"))
            if await send_email(user.email, subject, text, html):
                sub.last_sent_on = today
                await db.commit()
                sent += 1
            else:
                failed += 1
    logger.info("daily_briefing_emails", sent=sent, skipped=skipped, failed=failed)
    return {"sent": sent, "skipped": skipped, "failed": failed}


@celery_app.task(name="app.tasks.briefing_tasks.send_daily_briefings")
def send_daily_briefings():
    return _run_async(_send_all())
