"""
SHARVAGYA.AI - Daily briefing email opt-in.

One row per user who chose to receive the daily briefing by email. Off by
default: a row exists only after the user turns it on in Manage. Deleted with
the user (ON DELETE CASCADE).
"""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, String, Uuid

from app.db.database import Base


def _now():
    return datetime.now(timezone.utc)


class BriefingSubscription(Base):
    __tablename__ = "briefing_subscriptions"

    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    enabled = Column(Boolean, default=False, nullable=False)
    language = Column(String(8), default="en", nullable=False)
    last_sent_on = Column(Date, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now, nullable=False)
