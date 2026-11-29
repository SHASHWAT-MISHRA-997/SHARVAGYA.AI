"""
SHARVAGYA.AI - Chat API Routes
"""

from typing import Any, Optional, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_org
from app.core.logging import get_logger
from app.core.rate_limit import chat_limiter, enforce
from app.db.database import get_db
from app.models.chat import ChatMemory
from app.services.chat_memory import (
    append_messages,
    apply_memory_command,
    build_memory_prompt,
    clear_messages,
    list_memories,
    load_recent_messages,
    parse_memory_command,
)
from app.services.chat_service import generate_chat_response

logger = get_logger(__name__)

router = APIRouter(prefix="/chat", tags=["Chat"])

SECTION_BREAK = chr(10) * 2

LANGUAGE_NAMES = {
    "en": "English", "hi": "Hindi (Devanagari script)", "bn": "Bengali", "mr": "Marathi", "te": "Telugu",
    "ta": "Tamil", "gu": "Gujarati", "ur": "Urdu", "kn": "Kannada", "ml": "Malayalam", "or": "Odia",
    "pa": "Punjabi (Gurmukhi script)", "as": "Assamese", "ne": "Nepali", "sa": "Sanskrit", "es": "Spanish",
    "fr": "French", "de": "German", "pt": "Portuguese", "it": "Italian", "ru": "Russian", "ar": "Arabic",
    "tr": "Turkish", "id": "Indonesian", "zh": "Simplified Chinese", "ja": "Japanese", "ko": "Korean",
}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    client_now_iso: Optional[str] = Field(None, max_length=64)
    client_tz_offset_minutes: Optional[int] = Field(None, ge=-900, le=900)
    language: str = Field("en", pattern=r"^[a-z]{2}$")


class ChatResponse(BaseModel):
    response: str
    provider: str
    model: str
    sources: list[dict[str, Any]] = Field(default_factory=list)


class ChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class MemoryItem(BaseModel):
    id: UUID
    kind: str
    content: str


@router.post("", response_model=ChatResponse)
async def ask_assistant(
    payload: ChatRequest,
    request: Request,
    org_context: tuple = Depends(get_current_org),
    db: AsyncSession = Depends(get_db),
):
    """Answer with the user's saved conversation and long-term memory as context."""
    await enforce(chat_limiter, request, "chat")
    user, org, _ = org_context
    message = payload.message.strip()

    try:
        command = parse_memory_command(message)
        if command:
            reply = await apply_memory_command(db, user.id, command)
            await append_messages(db, user.id, [("user", message), ("assistant", reply)])
            return ChatResponse(response=reply, provider="memory", model="deterministic")

        history = await load_recent_messages(db, user.id)
        memories = await list_memories(db, user.id)
        result = await generate_chat_response(
            message=message,
            history=history,
            client_now_iso=payload.client_now_iso,
            client_tz_offset_minutes=payload.client_tz_offset_minutes,
            organization_id=org.id,
            db=db,
            memory_prompt=SECTION_BREAK.join(
                part
                for part in [
                    build_memory_prompt(memories),
                    f"The user's app language is {LANGUAGE_NAMES[payload.language]}: reply in clear, natural "
                    f"{LANGUAGE_NAMES[payload.language]} unless they write in another language."
                    if payload.language in LANGUAGE_NAMES and payload.language != "en"
                    else None,
                ]
                if part
            )
            or None,
        )
        await append_messages(db, user.id, [("user", message), ("assistant", result["response"])])
        return ChatResponse(**result)
    except HTTPException:
        raise
    except Exception as exc:
        await db.rollback()
        logger.error("chat_generation_failed", error=str(exc)[:300], org_id=str(org.id))
        raise HTTPException(status_code=502, detail="Assistant is temporarily unavailable. Please try again.")


@router.get("/history", response_model=list[ChatHistoryItem])
async def get_history(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    """The signed-in user's recent conversation (restored on every device)."""
    user, _, _ = org_context
    return await load_recent_messages(db, user.id, limit=100)


@router.delete("/history", status_code=204)
async def delete_history(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    await clear_messages(db, user.id)


@router.get("/memory", response_model=list[MemoryItem])
async def get_memory(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    return [MemoryItem(id=m.id, kind=m.kind, content=m.content) for m in await list_memories(db, user.id)]


@router.delete("/memory/{memory_id}", status_code=204)
async def delete_memory(memory_id: UUID, org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    # user_id in the filter: nobody can delete another user's memory by id.
    await db.execute(delete(ChatMemory).where(ChatMemory.id == memory_id, ChatMemory.user_id == user.id))
    await db.commit()


@router.delete("/memory", status_code=204)
async def delete_all_memory(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    await db.execute(delete(ChatMemory).where(ChatMemory.user_id == user.id))
    await db.commit()
