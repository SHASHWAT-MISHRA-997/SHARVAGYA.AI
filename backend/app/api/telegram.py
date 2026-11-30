"""SHARVAGYA.AI - Telegram alert linking API and bot webhook."""

from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.deps import get_current_org
from app.core.logging import get_logger
from app.core.rate_limit import _get_redis
from app.db.database import get_db
from app.models.telegram import TelegramLink
from app.models.user import User
from app.services import telegram

logger = get_logger(__name__)
router = APIRouter(prefix="/telegram", tags=["Telegram"])

LINK_KEY = "tg:link:"


class TelegramState(BaseModel):
    available: bool
    linked: bool = False
    enabled: bool = False
    min_priority: str = "high"
    bot_username: Optional[str] = None


class TelegramLinkStart(BaseModel):
    url: str
    command: str
    bot_url: str
    expires_in: int


class TelegramUpdate(BaseModel):
    enabled: bool
    min_priority: str = Field("high", pattern=r"^(low|medium|high|critical)$")


def _state(row: Optional[TelegramLink]) -> TelegramState:
    return TelegramState(
        available=telegram.configured(),
        linked=row is not None,
        enabled=bool(row and row.enabled),
        min_priority=(row.min_priority if row else "high"),
        bot_username=settings.TELEGRAM_BOT_USERNAME if telegram.configured() else None,
    )


@router.get("/link", response_model=TelegramState)
async def get_link(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    return _state(await db.get(TelegramLink, user.id))


@router.post("/link", response_model=TelegramLinkStart)
async def start_link(org_context: tuple = Depends(get_current_org)):
    if not telegram.configured():
        raise HTTPException(status_code=503, detail="Telegram alerts are not available")
    redis = _get_redis()
    if redis is None:
        raise HTTPException(status_code=503, detail="Please try again in a minute")
    user, _, _ = org_context
    code = telegram.new_link_code()
    await redis.set(LINK_KEY + code, str(user.id), ex=telegram.LINK_TTL_SECONDS)
    return TelegramLinkStart(
        url=telegram.deep_link(code),
        command=f"/start {code}",
        bot_url=f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}",
        expires_in=telegram.LINK_TTL_SECONDS,
    )


@router.put("/link", response_model=TelegramState)
async def update_link(body: TelegramUpdate, org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    row = await db.get(TelegramLink, user.id)
    if row is None:
        raise HTTPException(status_code=404, detail="Telegram is not connected")
    row.enabled = body.enabled
    row.min_priority = body.min_priority
    await db.commit()
    return _state(row)


@router.delete("/link", response_model=TelegramState)
async def remove_link(org_context: tuple = Depends(get_current_org), db: AsyncSession = Depends(get_db)):
    user, _, _ = org_context
    row = await db.get(TelegramLink, user.id)
    if row is not None:
        chat_id = row.chat_id
        await db.delete(row)
        await db.commit()
        try:
            await telegram.send_text(chat_id, "SHARVAGYA.AI alerts are disconnected. You will not get more messages.")
        except Exception:
            pass
    return _state(None)


HELP = (
    "SHARVAGYA.AI alerts\n\n"
    "To connect: open SHARVAGYA.AI → Manage → Connect Telegram.\n"
    "If this chat opens without connecting, copy the message shown in Manage "
    "(it starts with /start) and send it here.\n\n"
    "/status - show connection\n/stop - stop alerts and disconnect"
)


async def _consume_code(code: str) -> Optional[str]:
    redis = _get_redis()
    if redis is None or not code or len(code) > 64:
        return None
    key = LINK_KEY + code
    try:
        value = await redis.getdel(key)
    except Exception:
        value = await redis.get(key)
        await redis.delete(key)
    if isinstance(value, bytes):
        value = value.decode()
    return value or None


@router.post("/webhook", include_in_schema=False)
async def webhook(
    request: Request,
    x_telegram_bot_api_secret_token: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    if not telegram.configured() or not telegram.secret_matches(x_telegram_bot_api_secret_token):
        raise HTTPException(status_code=403, detail="Forbidden")
    try:
        update = await request.json()
    except ValueError:
        return {"ok": True}
    message = update.get("message") or {}
    chat = message.get("chat") or {}
    text = str(message.get("text") or "").strip()
    if chat.get("type") != "private" or not isinstance(chat.get("id"), int) or not text:
        return {"ok": True}
    chat_id = chat["id"]
    command, _, arg = text.partition(" ")
    command = command.split("@", 1)[0].lower()
    # Log the kind of message only - never the text or the code.
    logger.info("telegram_update", command=command if command.startswith("/") else "text", has_arg=bool(arg.strip()))

    if command == "/start" and arg.strip():
        user_id = await _consume_code(arg.strip())
        user = await db.get(User, user_id) if user_id else None
        if user is None or not user.is_active:
            await telegram.send_text(chat_id, "This link has expired. Open Manage → Connect Telegram again.")
            return {"ok": True}
        await db.execute(delete(TelegramLink).where(TelegramLink.chat_id == chat_id, TelegramLink.user_id != user.id))
        row = await db.get(TelegramLink, user.id)
        if row is None:
            row = TelegramLink(user_id=user.id, chat_id=chat_id)
            db.add(row)
        row.chat_id = chat_id
        row.enabled = True
        await db.commit()
        logger.info("telegram_linked", user_id=str(user.id))
        await telegram.send_text(
            chat_id,
            f"✅ Connected to SHARVAGYA.AI.\n\nYou will get {row.min_priority} and higher alerts on verified events. "
            "Change this in Manage. Send /stop any time to disconnect.",
        )
    elif command == "/stop":
        rows = (await db.execute(select(TelegramLink).where(TelegramLink.chat_id == chat_id))).scalars().all()
        for row in rows:
            await db.delete(row)
        await db.commit()
        await telegram.send_text(chat_id, "Stopped. SHARVAGYA.AI will not message you again unless you reconnect from Manage.")
    elif command == "/status":
        row = (await db.execute(select(TelegramLink).where(TelegramLink.chat_id == chat_id))).scalars().first()
        if row is None:
            await telegram.send_text(chat_id, "Not connected. " + HELP)
        else:
            state = "on" if row.enabled else "paused"
            await telegram.send_text(chat_id, f"Connected. Alerts are {state}; minimum priority: {row.min_priority}.")
    else:
        await telegram.send_text(chat_id, HELP)
    return {"ok": True}
