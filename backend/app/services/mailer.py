"""SHARVAGYA.AI - Shared email sender (uses the configured SMTP server)."""

from __future__ import annotations

from email.message import EmailMessage

import aiosmtplib

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


async def send_email(to_email: str, subject: str, text: str, html: str | None = None) -> bool:
    """Send one email. Returns False (and logs only the error type) on failure."""
    if not settings.SMTP_HOST or not settings.SMTP_FROM:
        logger.warning("smtp_not_configured")
        return False
    message = EmailMessage()
    message["From"] = settings.SMTP_FROM
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(text)
    if html:
        message.add_alternative(html, subtype="html")

    kwargs: dict = {"hostname": settings.SMTP_HOST, "port": settings.SMTP_PORT, "timeout": 20}
    if settings.SMTP_USER and settings.SMTP_PASSWORD:
        kwargs.update(username=settings.SMTP_USER, password=settings.SMTP_PASSWORD)
    if settings.SMTP_USE_TLS:
        kwargs["use_tls"] = True
    elif settings.SMTP_STARTTLS:
        kwargs["start_tls"] = True
    try:
        await aiosmtplib.send(message, **kwargs)
        return True
    except Exception as exc:
        logger.error("email_send_failed", error=type(exc).__name__)
        return False
