"""
SHARVAGYA.AI - Telegram alert link.

One row per user who connected the Telegram bot from Manage. Only the private
chat id is stored (no phone number, name or messages). Deleted with the user
(ON DELETE CASCADE) or when the user disconnects or sends /stop.
"""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, Column, DateTime, ForeignKey, String, Uuid

from app.db.database import Base


def _now():
    return datetime.now(timezone.utc)


class TelegramLink(Base):
    __tablename__ = "telegram_links"

    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    chat_id = Column(BigInteger, unique=True, nullable=False, index=True)
    enabled = Column(Boolean, default=True, nullable=False)
    min_priority = Column(String(16), default="high", nullable=False)
    linked_at = Column(DateTime(timezone=True), default=_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now, nullable=False)
