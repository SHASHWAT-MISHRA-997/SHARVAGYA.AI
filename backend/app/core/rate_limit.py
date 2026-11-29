"""
SHARVAGYA.AI - Rate limiting.

Protects auth, AI and other abuse-prone endpoints. Counters live in Redis so
every worker process and container replica shares one limit; if Redis is
unreachable the limiter falls back to a per-process in-memory window so the
API keeps protecting itself instead of failing open.
"""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

_redis_client = None
_redis_failed_at = 0.0
_REDIS_RETRY_SECONDS = 30.0


def _get_redis():
    """Lazily create a shared async Redis client; back off after failures."""
    global _redis_client, _redis_failed_at
    if _redis_client is not None:
        return _redis_client
    if time.monotonic() - _redis_failed_at < _REDIS_RETRY_SECONDS:
        return None
    try:
        from redis import asyncio as redis_asyncio

        _redis_client = redis_asyncio.from_url(
            settings.REDIS_URL,
            socket_connect_timeout=0.5,
            socket_timeout=0.5,
        )
    except Exception as exc:  # pragma: no cover - import/config failure
        _redis_failed_at = time.monotonic()
        logger.warning("rate_limit_redis_unavailable", error=str(exc))
        return None
    return _redis_client


def _too_many(retry_after: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many requests. Please slow down and try again shortly.",
        headers={"Retry-After": str(max(1, retry_after))},
    )


class SlidingWindowLimiter:
    def __init__(self, name: str, max_requests: int, window_seconds: float):
        self.name = name
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque] = defaultdict(deque)

    def _check_memory(self, identifier: str) -> None:
        now = time.monotonic()
        bucket = self._hits[identifier]
        cutoff = now - self.window_seconds

        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            raise _too_many(int(bucket[0] + self.window_seconds - now) + 1)

        bucket.append(now)

        # Opportunistic cleanup so idle identifiers do not accumulate forever.
        if len(self._hits) > 10000:
            stale = [key for key, q in self._hits.items() if not q or q[-1] < cutoff]
            for key in stale:
                self._hits.pop(key, None)

    async def check(self, identifier: str) -> None:
        """Raise 429 if the identifier exceeded the allowed rate."""
        global _redis_client, _redis_failed_at
        client = _get_redis()
        if client is not None:
            window = int(self.window_seconds)
            bucket_key = f"rl:{self.name}:{identifier}:{int(time.time() // window)}"
            try:
                pipe = client.pipeline()
                pipe.incr(bucket_key)
                pipe.expire(bucket_key, window + 1)
                count, _ = await pipe.execute()
                if int(count) > self.max_requests:
                    raise _too_many(window - int(time.time() % window))
                return
            except HTTPException:
                raise
            except Exception as exc:
                logger.warning("rate_limit_redis_error", error=str(exc))
                _redis_client = None
                _redis_failed_at = time.monotonic()

        self._check_memory(identifier)


def client_ip(request: Request) -> str:
    """Resolve the caller IP.

    Forwarded headers are attacker-controlled unless a known reverse proxy
    overwrites them, so they are only honoured when TRUST_PROXY_HEADERS is set
    (the bundled nginx always overwrites X-Real-IP).
    """
    if settings.TRUST_PROXY_HEADERS:
        real_ip = request.headers.get("x-real-ip")
        if real_ip and real_ip.strip():
            return real_ip.strip()[:64]
        forwarded = request.headers.get("x-forwarded-for")
        parts = [p.strip() for p in (forwarded or "").split(",") if p.strip()]
        if parts:
            return parts[-1][:64]
    return request.client.host if request.client else "unknown"


def client_identifier(request: Request, scope: str) -> str:
    return f"{scope}:{client_ip(request)}"


# Shared limiters
auth_limiter = SlidingWindowLimiter("auth", max_requests=10, window_seconds=60)
password_reset_limiter = SlidingWindowLimiter("pwreset", max_requests=5, window_seconds=300)
chat_limiter = SlidingWindowLimiter("chat", max_requests=20, window_seconds=60)
api_limiter = SlidingWindowLimiter("api", max_requests=600, window_seconds=60)


async def enforce(limiter: SlidingWindowLimiter, request: Request, scope: str) -> None:
    await limiter.check(client_identifier(request, scope))
