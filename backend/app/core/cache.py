"""Redis cache with graceful in-memory fallback.

If Redis is unreachable the API keeps working with a small process-local TTL cache.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any, Optional

from app.core.config import settings

log = logging.getLogger("finverse.cache")


class _MemoryBackend:
    def __init__(self) -> None:
        self._data: dict[str, tuple[float, str]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[str]:
        with self._lock:
            item = self._data.get(key)
            if not item:
                return None
            exp, val = item
            if exp < time.time():
                self._data.pop(key, None)
                return None
            return val

    def setex(self, key: str, ttl: int, value: str) -> None:
        with self._lock:
            self._data[key] = (time.time() + ttl, value)

    def delete_prefix(self, prefix: str) -> None:
        with self._lock:
            for k in [k for k in self._data if k.startswith(prefix)]:
                self._data.pop(k, None)


class Cache:
    def __init__(self) -> None:
        self.backend_name = "memory"
        self._redis = None
        self._mem = _MemoryBackend()
        if settings.REDIS_URL:
            try:
                import redis  # lazy

                client = redis.Redis.from_url(
                    settings.REDIS_URL, socket_connect_timeout=0.5, socket_timeout=0.5, decode_responses=True
                )
                client.ping()
                self._redis = client
                self.backend_name = "redis"
                log.info("Redis cache connected")
            except Exception as exc:  # pragma: no cover - depends on env
                log.warning("Redis unavailable (%s); using in-memory cache", exc)

    def get_json(self, key: str) -> Any:
        try:
            raw = self._redis.get(key) if self._redis else self._mem.get(key)
        except Exception:
            raw = self._mem.get(key)
        return json.loads(raw) if raw else None

    def set_json(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        raw = json.dumps(value, default=str)
        ttl = ttl or settings.CACHE_TTL_SECONDS
        try:
            if self._redis:
                self._redis.setex(key, ttl, raw)
                return
        except Exception:
            pass
        self._mem.setex(key, ttl, raw)

    def invalidate_user(self, user_id: int) -> None:
        prefix = f"user:{user_id}:"
        self._mem.delete_prefix(prefix)
        if self._redis:
            try:
                for k in self._redis.scan_iter(f"{prefix}*"):
                    self._redis.delete(k)
            except Exception:
                pass


cache = Cache()


def cached(user_id: int, name: str, builder, ttl: Optional[int] = None):
    """Return cached value for user/name or build + store it."""
    key = f"user:{user_id}:{name}"
    hit = cache.get_json(key)
    if hit is not None:
        return hit
    value = builder()
    cache.set_json(key, value, ttl)
    return value
