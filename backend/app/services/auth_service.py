"""
SHARVAGYA.AI — Auth Service
Handles user registration, login, and organization management.
"""

import asyncio
import hashlib
import re
import uuid
from datetime import timedelta
from email.message import EmailMessage
import aiosmtplib
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
from fastapi import HTTPException, status
import httpx

from app.models.user import User
from app.models.organization import Organization, OrgMember, OrgRole
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)
from app.schemas.auth import (
    UserRegister,
    UserLogin,
    TokenResponse,
    UserResponse,
    OrgResponse,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    MessageResponse,
    GoogleSignInRequest,
)
from app.core.config import settings

GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}

# Used when the email is unknown so a missing account costs the same bcrypt
# time as a wrong password (prevents account enumeration by timing).
_DUMMY_PASSWORD_HASH = hash_password("sharvagya-timing-equaliser")


async def _verify_password_async(password: str, hashed: str | None) -> bool:
    return await asyncio.to_thread(verify_password, password, hashed or _DUMMY_PASSWORD_HASH)


async def _hash_password_async(password: str) -> str:
    return await asyncio.to_thread(hash_password, password)
from app.core.logging import get_logger

logger = get_logger(__name__)
SMTP_USER_PLACEHOLDERS = {"your-email@gmail.com", "example@example.com"}
SMTP_PASSWORD_PLACEHOLDERS = {"your-app-password", "changeme"}


def _slugify(name: str) -> str:
    """Convert organization name to URL-safe slug."""
    slug = re.sub(r'[^\w\s-]', '', name.lower())
    slug = re.sub(r'[\s_]+', '-', slug)
    return slug.strip('-')


def _normalize_email(value: str) -> str:
    return str(value or "").strip().lower()


def _normalize_username(value: str) -> str:
    return str(value or "").strip()


def _normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = str(value).strip()
    return stripped or None


async def _create_default_org_for_user(
    user: User,
    db: AsyncSession,
    org_name: str | None = None,
) -> Organization:
    """Create a default admin org for users missing organization membership."""
    name_seed = _normalize_optional_text(org_name) or user.full_name or user.username or user.email
    org_name_value = f"{name_seed}'s SHARVAGYA.AI Workspace"
    slug = _slugify(org_name_value)
    existing_org = await db.execute(select(Organization).where(Organization.slug == slug))
    if existing_org.scalar_one_or_none():
        slug = f"{slug}-{str(user.id)[:8]}"

    org = Organization(name=org_name_value, slug=slug)
    db.add(org)
    await db.flush()

    membership = OrgMember(user_id=user.id, organization_id=org.id, role=OrgRole.ADMIN)
    db.add(membership)
    await db.commit()
    await db.refresh(org)
    return org


def _is_smtp_configured() -> bool:
    if not settings.SMTP_HOST or not settings.SMTP_FROM:
        return False

    has_any_auth_value = bool(settings.SMTP_USER or settings.SMTP_PASSWORD)
    if has_any_auth_value and not (settings.SMTP_USER and settings.SMTP_PASSWORD):
        return False

    if settings.SMTP_USER in SMTP_USER_PLACEHOLDERS:
        return False
    if settings.SMTP_PASSWORD in SMTP_PASSWORD_PLACEHOLDERS:
        return False

    return True


async def register_user(data: UserRegister, db: AsyncSession) -> TokenResponse:
    """Register a new user and create their organization."""
    email = _normalize_email(data.email)
    username = _normalize_username(data.username)
    full_name = _normalize_optional_text(data.full_name)
    org_name = str(data.org_name).strip()

    # Check if email already exists
    existing = await db.execute(select(User).where(func.lower(User.email) == email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    # Check if username exists
    existing = await db.execute(select(User).where(func.lower(User.username) == username.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username already taken",
        )

    # Create user
    user = User(
        email=email,
        username=username,
        hashed_password=await _hash_password_async(data.password),
        full_name=full_name,
    )
    db.add(user)
    await db.flush()

    # Create organization
    slug = _slugify(org_name)
    # Ensure slug uniqueness
    existing_org = await db.execute(select(Organization).where(Organization.slug == slug))
    if existing_org.scalar_one_or_none():
        slug = f"{slug}-{str(user.id)[:8]}"

    org = Organization(
        name=org_name,
        slug=slug,
    )
    db.add(org)
    await db.flush()

    # Create membership (admin)
    membership = OrgMember(
        user_id=user.id,
        organization_id=org.id,
        role=OrgRole.ADMIN,
    )
    db.add(membership)
    await db.commit()
    await db.refresh(user)
    await db.refresh(org)

    logger.info("user_registered", user_id=str(user.id), org_id=str(org.id))

    # Generate JWT
    token = create_access_token(data={"sub": str(user.id), "org": str(org.id)})

    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
        organization=OrgResponse.model_validate(org),
    )


async def _get_user_org(user_id, db: AsyncSession):
    result = await db.execute(
        select(OrgMember, Organization)
        .join(Organization, OrgMember.organization_id == Organization.id)
        .where(OrgMember.user_id == user_id)
        .limit(1)
    )
    return result.first()


async def login_user(data: UserLogin, db: AsyncSession) -> TokenResponse:
    """Authenticate user and return JWT token."""
    email = _normalize_email(data.email)

    result = await db.execute(select(User).where(func.lower(User.email) == email))
    user = result.scalar_one_or_none()

    password_ok = await _verify_password_async(data.password, user.hashed_password if user else None)
    if not user or not password_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled",
        )

    # Get user's org
    row = await _get_user_org(user.id, db)
    if not row:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No organization found for user",
        )

    membership, org = row

    logger.info("user_logged_in", user_id=str(user.id))

    token = create_access_token(data={"sub": str(user.id), "org": str(org.id)})

    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
        organization=OrgResponse.model_validate(org),
    )


async def google_sign_in(data: GoogleSignInRequest, db: AsyncSession) -> TokenResponse:
    """Authenticate user with Google ID token and issue app JWT."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google sign-in is not configured",
        )

    try:
        try:
            from google.oauth2 import id_token
            from google.auth.transport.requests import Request

            # google-auth is synchronous; run it off the event loop so one
            # sign-in cannot stall every other request on this worker.
            google_payload = await asyncio.to_thread(
                id_token.verify_oauth2_token,
                data.credential,
                Request(),
                settings.GOOGLE_CLIENT_ID,
            )
        except ImportError:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.get(
                    "https://oauth2.googleapis.com/tokeninfo",
                    params={"id_token": data.credential},
                )
                if res.status_code != 200:
                    raise ValueError("Invalid Google token response")
                token_data = res.json()
                if token_data.get("aud") != settings.GOOGLE_CLIENT_ID:
                    raise ValueError("Google token audience mismatch")
                google_payload = token_data

        if google_payload.get("iss") not in GOOGLE_ISSUERS:
            raise ValueError("Google token issuer mismatch")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google credential",
        )

    email = _normalize_email(google_payload.get("email"))
    # tokeninfo returns email_verified as the string "true"/"false"; a plain
    # truthiness check would accept "false".
    email_verified = google_payload.get("email_verified")
    if isinstance(email_verified, str):
        email_verified = email_verified.strip().lower() == "true"
    if not email or email_verified is not True:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account email is not verified",
        )

    result = await db.execute(select(User).where(func.lower(User.email) == email))
    user = result.scalar_one_or_none()

    if not user:
        full_name = google_payload.get("name")
        username_seed = email.split("@")[0]
        username = re.sub(r"[^a-zA-Z0-9._-]", "-", username_seed).strip("-") or "user"
        org_name = f"{full_name or username_seed}'s SHARVAGYA.AI Workspace"

        existing_username = await db.execute(
            select(User).where(func.lower(User.username) == username.lower())
        )
        if existing_username.scalar_one_or_none():
            username = f"{username}-{uuid.uuid4().hex[:6]}"

        user = User(
            email=email,
            username=username,
            hashed_password=hash_password(uuid.uuid4().hex),
            full_name=full_name,
        )
        db.add(user)
        await db.flush()

        slug = _slugify(org_name)
        existing_org = await db.execute(select(Organization).where(Organization.slug == slug))
        if existing_org.scalar_one_or_none():
            slug = f"{slug}-{str(user.id)[:8]}"

        org = Organization(name=org_name, slug=slug)
        db.add(org)
        await db.flush()

        membership = OrgMember(
            user_id=user.id,
            organization_id=org.id,
            role=OrgRole.ADMIN,
        )
        db.add(membership)
        await db.commit()
        await db.refresh(user)
        await db.refresh(org)
    else:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is disabled",
            )

        row = await _get_user_org(user.id, db)
        if not row:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No organization found for user",
            )
        _, org = row

    token = create_access_token(data={"sub": str(user.id), "org": str(org.id)})
    logger.info("user_logged_in_google", user_id=str(user.id))

    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
        organization=OrgResponse.model_validate(org),
    )


async def _send_password_reset_email(to_email: str, reset_link: str) -> tuple[bool, str | None]:
    """Send password reset email when SMTP is configured."""
    if not _is_smtp_configured():
        logger.warning("smtp_not_configured_password_reset")
        return False, "Password reset email service is not configured on this server."

    message = EmailMessage()
    message["From"] = settings.SMTP_FROM
    message["To"] = to_email
    message["Subject"] = "Reset your SHARVAGYA.AI password"
    message.set_content(
        f"Use this link to reset your password:\n\n{reset_link}\n\n"
        "If you did not request this, you can ignore this email."
    )

    try:
        send_kwargs = {
            "hostname": settings.SMTP_HOST,
            "port": settings.SMTP_PORT,
            "timeout": 10,
        }

        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            send_kwargs["username"] = settings.SMTP_USER
            send_kwargs["password"] = settings.SMTP_PASSWORD

        if settings.SMTP_USE_TLS:
            send_kwargs["use_tls"] = True
        elif settings.SMTP_STARTTLS:
            send_kwargs["start_tls"] = True

        await aiosmtplib.send(message, **send_kwargs)
        return True, None
    except Exception as exc:
        logger.error("password_reset_email_failed", error=str(exc)[:200])
        return False, "Password reset email service is temporarily unavailable. Please try again later."


def _password_fingerprint(hashed_password: str | None) -> str:
    """Short digest of the current password hash. Embedding it in a reset
    token makes the token single-use: once the password changes, every
    previously issued reset link stops working."""
    return hashlib.sha256((hashed_password or "").encode("utf-8")).hexdigest()[:24]


def _issue_reset_token(user: User) -> str:
    return create_access_token(
        data={
            "sub": str(user.id),
            "type": "password_reset",
            "pwf": _password_fingerprint(user.hashed_password),
        },
        expires_delta=timedelta(minutes=30),
    )


GENERIC_RESET_MESSAGE = "If an account exists for that email, password reset instructions have been sent."


async def request_password_reset(data: ForgotPasswordRequest, db: AsyncSession) -> MessageResponse:
    """Issue a reset token and email it if the account exists.

    The response is identical whether or not the account exists (no account
    enumeration) and NEVER contains the reset link: returning it to the
    requester would let anyone take over any account by email address.
    """
    email = _normalize_email(data.email)
    result = await db.execute(select(User).where(func.lower(User.email) == email))
    user = result.scalar_one_or_none()
    inbox_url = settings.SMTP_INBOX_URL if settings.APP_ENV == "development" else None

    if not _is_smtp_configured():
        logger.error("password_reset_smtp_not_configured")
        return MessageResponse(
            message="Password reset by email is not available on this server yet. Please contact support.",
        )

    if user and user.is_active:
        reset_link = f"{settings.FRONTEND_URL}/reset-password?token={_issue_reset_token(user)}"
        sent, _ = await _send_password_reset_email(user.email, reset_link)
        if sent:
            logger.info("password_reset_requested", user_id=str(user.id))
        else:
            logger.error("password_reset_email_not_sent", user_id=str(user.id))

    return MessageResponse(message=GENERIC_RESET_MESSAGE, inbox_url=inbox_url)


async def reset_password(data: ResetPasswordRequest, db: AsyncSession) -> MessageResponse:
    """Validate reset token and update user's password."""
    payload = decode_access_token(data.token)
    if payload.get("type") != "password_reset":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid password reset token",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid password reset token",
        )

    try:
        parsed_user_id = uuid.UUID(user_id)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid password reset token",
        )

    result = await db.execute(select(User).where(User.id == parsed_user_id))
    user = result.scalar_one_or_none()
    if not user or not user.is_active or payload.get("pwf") != _password_fingerprint(user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This reset link is invalid, expired or already used. Please request a new one.",
        )

    user.hashed_password = await _hash_password_async(data.new_password)
    await db.commit()
    logger.info("password_reset_completed", user_id=str(user.id))

    return MessageResponse(message="Password reset successful. You can now log in.")
