"""
SHARVAGYA.AI - Assistant memory models.

ChatMessage  = short-term memory: the running conversation, kept per user so it
               survives page reloads, sign-out/sign-in and other devices.
ChatMemory   = long-term memory: durable facts and preferences the user asked
               the assistant to keep (name, language, interests, "remember ...").

Both are private to one user and deleted with that user (ON DELETE CASCADE).
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Index, String, Text, Uuid

from app.db.database import Base


def _now():
    return datetime.now(timezone.utc)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role = Column(String(16), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)

    __table_args__ = (Index("ix_chat_messages_user_created", "user_id", "created_at"),)


class ChatMemory(Base):
    __tablename__ = "chat_memories"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    # Stable slot for single-valued facts ("name", "language"); free facts use "note".
    kind = Column(String(32), nullable=False, default="note")
    content = Column(String(500), nullable=False)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now, nullable=False)
